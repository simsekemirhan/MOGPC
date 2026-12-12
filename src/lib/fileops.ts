import { ClipboardPaste, Copy, FilePlus, FolderOpen, FolderPlus, Monitor, Pencil, RefreshCw, Scissors, Settings, SortAsc, Trash2, LayoutGrid, Paintbrush, ExternalLink, FileText, type LucideIcon } from "lucide-react";
import type { MenuItem } from "../components/Menu";
import { bridge } from "./bridge";
import { addHistory, getSettings, patchSettings, pushNotice } from "./store";
import type { Classified } from "./types";
import { go, ui } from "./ui";

export const clip: { paths: string[]; cut: boolean } = { paths: [], cut: false };
const leaf = (p: string) => p.slice(p.lastIndexOf("\\") + 1);

function fail(title: string, error?: string) {
  pushNotice({ level: "error", title, body: error });
  addHistory({ title: `${title}: ${error ?? ""}`.slice(0, 110), kind: "error" });
}

export const fileOps = {
  copy(paths: string[]) {
    clip.paths = paths;
    clip.cut = false;
  },
  cut(paths: string[]) {
    clip.paths = paths;
    clip.cut = true;
  },
  async paste(dir: string) {
    if (!clip.paths.length) return;
    const paths = [...clip.paths];
    if (clip.cut) {
      const r = await bridge.fs.move(paths, dir);
      if (!r.ok) return fail("Taşıma başarısız", r.error);
      addHistory({ title: `${paths.length} öğe taşındı: ${leaf(dir)}`, kind: "move", undo: { type: "move", moves: (r.paths ?? []).map((to, i) => ({ from: paths[i], to })) } });
      clip.paths = [];
    } else {
      const r = await bridge.fs.copy(paths, dir);
      if (!r.ok) return fail("Kopyalama başarısız", r.error);
      addHistory({ title: `${paths.length} öğe kopyalandı: ${leaf(dir)}`, kind: "ok" });
    }
  },
  async newFolder(dir: string): Promise<string | undefined> {
    const r = await bridge.fs.mkdir(dir);
    if (!r.ok) return void fail("Klasör oluşturulamadı", r.error);
    addHistory({ title: `Klasör oluşturuldu: ${leaf(r.path!)}`, kind: "folder", undo: { type: "mkdir", path: r.path! } });
    return r.path;
  },
  async newFile(dir: string, name?: string): Promise<string | undefined> {
    const r = await bridge.fs.newFile(dir, name);
    if (!r.ok) return void fail("Dosya oluşturulamadı", r.error);
    addHistory({ title: `Dosya oluşturuldu: ${leaf(r.path!)}`, kind: "ok" });
    return r.path;
  },
  async rename(path: string, name: string) {
    if (!name || name === leaf(path)) return;
    const r = await bridge.fs.rename(path, name);
    if (!r.ok) return fail("Yeniden adlandırılamadı", r.error);
    addHistory({ title: `“${leaf(path)}” yeniden adlandırıldı: ${name}`, kind: "rename", undo: { type: "rename", from: r.path!, to: path } });
  },
  async trash(paths: string[]) {
    const r = await bridge.fs.trash(paths);
    if (!r.ok) return fail("Silinemedi", r.error);
    addHistory({ title: `${paths.length} öğe Geri Dönüşüm Kutusu'na gönderildi`, kind: "delete", undo: paths.length === 1 && !bridge.native ? { type: "untrash", path: paths[0] } : null });
  },
  async move(paths: string[], dest: string) {
    const r = await bridge.fs.move(paths, dest);
    if (!r.ok) return fail("Taşıma başarısız", r.error);
    if ((r.paths ?? []).length) addHistory({ title: `${r.paths!.length} öğe taşındı: ${leaf(dest)}`, kind: "move", undo: { type: "move", moves: r.paths!.map((to, i) => ({ from: paths[i], to })) } });
  },
  async open(e: Classified) {
    const r = await bridge.fs.open(e.path);
    if (!r.ok) pushNotice({ level: "warn", title: `${e.name} açılamadı`, body: r.error });
  },
};

export interface MenuHooks {
  dir: string;
  refresh: () => void;
  startRename?: (path: string) => void;
  select?: (paths: string[]) => void;
  showDesktopOps?: boolean;
}

type SortKey = "name" | "size" | "kind" | "date";

export function backgroundMenu(h: MenuHooks): MenuItem[] {
  const s = getSettings();
  const I = (label: string, icon: LucideIcon | undefined, onClick: () => void, extra: Partial<MenuItem> = {}): MenuItem => ({ label, icon, onClick, ...extra });
  const sortItem = (k: SortKey, l: string) => I(l, undefined, () => patchSettings({ desktopSort: k }), { checked: s.desktopSort === k });
  const sizeItem = (k: "small" | "medium" | "large", l: string) => I(l, undefined, () => patchSettings({ desktopIconScale: k }), { checked: s.desktopIconScale === k });
  return [
    { label: "Görünüm", icon: LayoutGrid, sub: [sizeItem("large", "Büyük simgeler"), sizeItem("medium", "Orta simgeler"), sizeItem("small", "Küçük simgeler"), { divider: true }, I("Masaüstü simgelerini göster", undefined, () => patchSettings({ showDesktopIcons: !s.showDesktopIcons }), { checked: s.showDesktopIcons })] },
    { label: "Sıralama ölçütü", icon: SortAsc, sub: [sortItem("name", "Ad"), sortItem("size", "Boyut"), sortItem("kind", "Öğe türü"), sortItem("date", "Değiştirilme tarihi")] },
    I("Yenile", RefreshCw, h.refresh),
    ...(clip.paths.length ? [{ divider: true } as MenuItem, I("Yapıştır", ClipboardPaste, async () => { await fileOps.paste(h.dir); h.refresh(); })] : []),
    { divider: true },
    {
      label: "Yeni", icon: FilePlus, sub: [
        I("Klasör", FolderPlus, async () => { const p = await fileOps.newFolder(h.dir); h.refresh(); if (p) h.startRename?.(p); }),
        I("Metin Belgesi", FileText, async () => { const p = await fileOps.newFile(h.dir); h.refresh(); if (p) h.startRename?.(p); }),
        I("Markdown Belgesi", FilePlus, async () => { const p = await fileOps.newFile(h.dir, "Yeni Belge.md"); h.refresh(); if (p) h.startRename?.(p); }),
      ],
    },
    { divider: true },
    I("MOG ayarları", Settings, () => ui.settings(true, "sistem")),
    I("Kişiselleştir", Paintbrush, () => ui.settings(true, "gorunum")),
    ...(h.showDesktopOps ? [I("Masaüstüne dön", Monitor, async () => { const list = (await bridge.windows()).filter((w) => !w.minimized); await Promise.all(list.map((w) => bridge.windowAction(w.id, "minimize"))); go("desktop"); })] : []),
  ];
}

export function itemMenu(sel: Classified[], h: MenuHooks): MenuItem[] {
  const one = sel.length === 1 ? sel[0] : null;
  const paths = sel.map((s) => s.path);
  return [
    ...(one ? [{ label: "Aç", icon: ExternalLink, onClick: () => fileOps.open(one) } as MenuItem, { label: "Dosya konumunu göster", icon: FolderOpen, onClick: () => bridge.fs.reveal(one.path) } as MenuItem, { divider: true } as MenuItem] : []),
    { label: "Kes", icon: Scissors, onClick: () => fileOps.cut(paths) },
    { label: "Kopyala", icon: Copy, onClick: () => fileOps.copy(paths) },
    ...(one?.isDir && clip.paths.length ? [{ label: "Klasöre yapıştır", icon: ClipboardPaste, onClick: async () => { await fileOps.paste(one.path); h.refresh(); } } as MenuItem] : []),
    ...(one && h.startRename ? [{ label: "Yeniden adlandır", icon: Pencil, hint: "F2", onClick: () => h.startRename!(one.path) } as MenuItem] : []),
    { divider: true },
    { label: "Sil", icon: Trash2, danger: true, hint: "Del", onClick: async () => { await fileOps.trash(paths); h.refresh(); } },
  ];
}
