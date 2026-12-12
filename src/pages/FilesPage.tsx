import { Archive, ArrowLeft, ArrowUp, Box, Clock, Code2, Copy, FileText, FolderPlus, Folder, HardDrive, Image as ImageIcon, Layers, PackageOpen, RefreshCw, Scissors, ClipboardPaste, Search, Sparkles, Trash2, Undo2, Tag, FolderOpen, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FileGlyph } from "../components/FileIcon";
import { FileGrid } from "../components/FileGrid";
import { askText } from "../components/Dialog";
import { Chip, Empty, Panel } from "../components/ui";
import { send } from "../lib/agent";
import { bridge } from "../lib/bridge";
import { KIND_LABEL, buildProjects, classify, fmtSize, relTime } from "../lib/classify";
import { clip, fileOps } from "../lib/fileops";
import { patchSettings, pushNotice, useSettings } from "../lib/store";
import type { Classified, FileKind } from "../lib/types";
import { go } from "../lib/ui";
import { sortEntries, useDir, useRoots } from "../lib/useDir";
import { cn } from "../utils/cn";

const SMART: { id: string; label: string; Icon: LucideIcon; kinds: FileKind[] }[] = [
  { id: "new", label: "Yeni Gelenler", Icon: Clock, kinds: [] },
  { id: "installer", label: "Kurulum Dosyaları", Icon: PackageOpen, kinds: ["installer"] },
  { id: "app", label: "Uygulama Dosyaları", Icon: Box, kinds: ["app"] },
  { id: "archive", label: "Arşivler", Icon: Archive, kinds: ["archive"] },
  { id: "source", label: "Kaynak Kodlar", Icon: Code2, kinds: ["source"] },
  { id: "project", label: "Proje Klasörleri", Icon: Layers, kinds: ["project"] },
  { id: "document", label: "Belgeler", Icon: FileText, kinds: ["document"] },
  { id: "media", label: "Medya", Icon: ImageIcon, kinds: ["image", "video", "audio"] },
];

type View = { t: "dir"; path: string } | { t: "smart"; id: string } | { t: "virtual"; name: string } | { t: "trash" };

export function FilesPage() {
  const s = useSettings();
  const roots = useRoots();
  const [view, setView] = useState<View | null>(null);
  const [hist, setHist] = useState<View[]>([]);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<FileKind | "all">("all");
  const [all, setAll] = useState<Classified[]>([]);
  const [sel, setSel] = useState<Classified[]>([]);
  const [trash, setTrash] = useState<Classified[]>([]);
  const [, bump] = useState(0);

  useEffect(() => {
    if (!view && roots.length) {
      const open = sessionStorage.getItem("mog.files.open");
      sessionStorage.removeItem("mog.files.open");
      setView(open === "trash" ? { t: "trash" } : { t: "dir", path: roots[1]?.path ?? roots[0].path });
    }
  }, [roots, view]);
  const nav = (v: View) => { setHist((h) => (view ? [...h, view] : h)); setView(v); setSel([]); setKind("all"); setQ(""); };

  const dirPath = view?.t === "dir" ? view.path : undefined;
  const { entries, reload } = useDir(dirPath);

  const loadAll = async () => setAll((await bridge.fs.recent(400)).map(classify));
  useEffect(() => { loadAll(); const off = bridge.fs.onChange(loadAll); return () => { off(); }; }, []);
  useEffect(() => { if (view?.t === "trash") bridge.fs.trashList().then((l) => setTrash(l.map(classify))); }, [view, all]);

  const items: Classified[] = useMemo(() => {
    if (!view) return [];
    let l: Classified[] = [];
    if (view.t === "dir") l = sortEntries(entries, s.desktopSort);
    else if (view.t === "smart") {
      const sm = SMART.find((x) => x.id === view.id)!;
      l = sm.kinds.length ? all.filter((a) => sm.kinds.includes(a.kind)) : all;
    } else if (view.t === "virtual") {
      const set = new Set(s.virtualGroups[view.name] ?? []);
      l = all.filter((a) => set.has(a.path));
    } else l = trash;
    if (kind !== "all") l = l.filter((a) => a.kind === kind);
    if (q.trim()) l = l.filter((a) => a.name.toLowerCase().includes(q.toLowerCase()));
    return l;
  }, [view, entries, all, kind, q, s.virtualGroups, s.desktopSort, trash]);

  const refresh = () => { reload(); loadAll(); bump((x) => x + 1); };
  const open = (e: Classified) => (e.isDir ? nav({ t: "dir", path: e.path }) : fileOps.open(e));
  const cur = view?.t === "dir" ? view.path : roots[0]?.path ?? "";
  const title = !view ? "" : view.t === "dir" ? view.path.split("\\").pop() : view.t === "smart" ? SMART.find((x) => x.id === view.id)!.label : view.t === "virtual" ? view.name : "Geri Dönüşüm Kutusu";
  const kinds = [...new Set(all.map((a) => a.kind))];
  const one = sel.length === 1 ? sel[0] : null;
  const related = useMemo(() => {
    if (!one?.projectKey) return [];
    return buildProjects(all).find((g) => g.key === one.projectKey)?.members.filter((m) => m.path !== one.path) ?? [];
  }, [one, all]);

  const side = (active: boolean) => cn("flex h-[2.15rem] w-full items-center gap-3 rounded-[0.6rem] border px-3 text-left text-[0.82rem]", active ? "border-[rgb(var(--accent-rgb)/.6)] bg-[rgb(var(--accent-rgb)/.2)]" : "border-transparent hover:bg-white/[.06]");

  return (
    <div className="absolute inset-0 flex gap-[0.9rem] px-[0.9rem] pt-[5.9rem] pb-[9.5rem]">
      <Panel className="flex w-[16.2rem] shrink-0 flex-col overflow-y-auto px-[0.8rem] py-[1rem]">
        <div className="mb-1.5 px-2 text-[0.68rem] uppercase tracking-wider text-[var(--ink-mute)]">Konumlar</div>
        {roots.map((r) => <button key={r.path} className={side(view?.t === "dir" && view.path === r.path)} onClick={() => nav({ t: "dir", path: r.path })}><Folder size={16} className="text-amber-300" />{r.name}</button>)}
        <div className="mb-1.5 mt-4 px-2 text-[0.68rem] uppercase tracking-wider text-[var(--ink-mute)]">Akıllı Gruplar</div>
        {SMART.map(({ id, label, Icon }) => <button key={id} className={side(view?.t === "smart" && view.id === id)} onClick={() => nav({ t: "smart", id })}><Icon size={16} className="text-[var(--ink-dim)]" />{label}<span className="ml-auto text-[0.72rem] text-[var(--ink-mute)]">{id === "new" ? all.length : all.filter((a) => SMART.find((x) => x.id === id)!.kinds.includes(a.kind)).length}</span></button>)}
        <div className="mb-1.5 mt-4 flex items-center px-2 text-[0.68rem] uppercase tracking-wider text-[var(--ink-mute)]">Sanal Gruplar<button className="ml-auto text-[var(--ink-dim)] hover:text-white" title="Yeni sanal grup" onClick={async () => { const n = await askText("Yeni sanal grup", "Grup adı"); if (n) patchSettings({ virtualGroups: { ...s.virtualGroups, [n]: [] } }); }}><FolderPlus size={14} /></button></div>
        {Object.keys(s.virtualGroups).length === 0 && <div className="px-2 text-[0.7rem] leading-snug text-[var(--ink-mute)]">Dosyaları taşımadan gruplamak için seçip sağ panelden gruba ekle.</div>}
        {Object.entries(s.virtualGroups).map(([n, p]) => <button key={n} className={side(view?.t === "virtual" && view.name === n)} onClick={() => nav({ t: "virtual", name: n })}><Tag size={15} className="text-[var(--ink-dim)]" />{n}<span className="ml-auto text-[0.72rem] text-[var(--ink-mute)]">{p.length}</span></button>)}
        <div className="mt-auto pt-3"><button className={side(view?.t === "trash")} onClick={() => bridge.native ? bridge.openSettings("shell:RecycleBinFolder") : nav({ t: "trash" })}><Trash2 size={16} className="text-[var(--ink-dim)]" />Geri Dönüşüm Kutusu</button></div>
      </Panel>

      <Panel className="flex min-w-0 flex-1 flex-col px-[1rem] py-[0.85rem]">
        <div className="flex items-center gap-2">
          <button className="btn !h-[2rem] !w-[2rem] !px-0" disabled={!hist.length} onClick={() => { const h = [...hist]; const p = h.pop()!; setHist(h); setView(p); setSel([]); }}><ArrowLeft size={15} /></button>
          <button className="btn !h-[2rem] !w-[2rem] !px-0" disabled={view?.t !== "dir"} onClick={() => { if (view?.t === "dir") { const up = view.path.slice(0, view.path.lastIndexOf("\\")); if (up.length > 2) nav({ t: "dir", path: up }); } }}><ArrowUp size={15} /></button>
          <div className="min-w-0 flex-1"><div className="truncate text-[1.05rem] font-semibold leading-none">{title}</div><div className="mt-1 truncate text-[0.68rem] text-[var(--ink-mute)]">{view?.t === "dir" ? view.path : `${items.length} öğe`}</div></div>
          <div className="field flex h-[2rem] w-[14rem] items-center gap-2 px-2.5"><Search size={14} className="text-[var(--ink-dim)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Bu görünümde ara" className="min-w-0 flex-1 bg-transparent text-[0.78rem] outline-none placeholder:text-[var(--ink-mute)]" /></div>
          <button className="btn !h-[2rem]" disabled={view?.t !== "dir"} onClick={async () => { const p = await fileOps.newFolder(cur); refresh(); if (p) pushNotice({ level: "info", title: "Klasör oluşturuldu" }); }}><FolderPlus size={14} />Yeni klasör</button>
          <button className="btn !h-[2rem]" disabled={!clip.paths.length || view?.t !== "dir"} onClick={async () => { await fileOps.paste(cur); refresh(); }}><ClipboardPaste size={14} />Yapıştır</button>
          <button className="btn !h-[2rem] !w-[2rem] !px-0" onClick={refresh}><RefreshCw size={14} /></button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Chip active={kind === "all"} onClick={() => setKind("all")}>Tümü</Chip>
          {kinds.map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]}</Chip>)}
        </div>
        <div className="mt-3 min-h-0 flex-1">
          {view?.t === "trash" ? (
            <div className="h-full overflow-y-auto">
              <div className="mb-2 flex items-center gap-2"><span className="text-[0.76rem] text-[var(--ink-dim)]">{trash.length} öğe</span><button className="btn !h-[1.8rem] ml-auto" disabled={!trash.length} onClick={async () => { await bridge.fs.emptyTrash(); setTrash([]); loadAll(); }}>Geri dönüşüm kutusunu boşalt</button></div>
              {trash.length === 0 && <Empty icon={Trash2} text="Geri dönüşüm kutusu boş" />}
              {trash.map((t) => <div key={t.path} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/5"><FileGlyph e={t} size={28} /><div className="min-w-0 flex-1"><div className="truncate text-[0.8rem]">{t.name}</div><div className="truncate text-[0.66rem] text-[var(--ink-mute)]">{t.path}</div></div><button className="btn !h-[1.8rem]" onClick={async () => { const r = await bridge.fs.restore(t.path); if (!r.ok) pushNotice({ level: "error", title: "Geri yüklenemedi", body: r.error }); else { setTrash((l) => l.filter((x) => x.path !== t.path)); loadAll(); } }}><Undo2 size={13} />Geri yükle</button></div>)}
            </div>
          ) : (
            <FileGrid entries={items} dir={cur} scale="large" layout="wrap" reload={refresh} onOpen={open} onSelect={setSel}
              empty={<div className="w-full"><Empty icon={Folder} text="Bu görünümde öğe yok" sub={view?.t === "virtual" ? "Sanal gruplar dosyaları taşımaz; yalnızca seçili öğelere bağlantı tutar." : undefined} /></div>} />
          )}
        </div>
      </Panel>

      <Panel className="flex w-[19rem] shrink-0 flex-col overflow-y-auto px-[1rem] py-[1rem]">
        {sel.length === 0 ? <Empty icon={FileText} text="Bir öğe seç" sub="Ayrıntılar, ilişkili sürümler ve hızlı işlemler burada görünür." /> : (
          <>
            {one ? (
              <div className="flex flex-col items-center text-center">
                <FileGlyph e={one} size={64} />
                <div className="mt-2 break-all text-[0.92rem] font-semibold">{one.name}</div>
                <div className="text-[0.74rem] text-[var(--ink-dim)]">{one.label}{one.projectType ? ` • ${one.projectType}` : ""}</div>
                <dl className="mt-3 w-full space-y-1.5 text-left text-[0.74rem]">
                  <div className="flex justify-between"><dt className="text-[var(--ink-mute)]">Boyut</dt><dd>{one.isDir ? "—" : fmtSize(one.size)}</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--ink-mute)]">Değiştirilme</dt><dd>{relTime(one.mtime)}</dd></div>
                  <div><dt className="text-[var(--ink-mute)]">Konum</dt><dd className="break-all">{one.path}</dd></div>
                </dl>
              </div>
            ) : <div className="text-center text-[0.9rem] font-semibold">{sel.length} öğe seçili<div className="text-[0.72rem] font-normal text-[var(--ink-dim)]">{fmtSize(sel.reduce((a, b) => a + b.size, 0))}</div></div>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="btn" onClick={() => fileOps.copy(sel.map((x) => x.path))}><Copy size={13} />Kopyala</button>
              <button className="btn" onClick={() => fileOps.cut(sel.map((x) => x.path))}><Scissors size={13} />Kes</button>
              <button className="btn" onClick={async () => { await fileOps.trash(sel.map((x) => x.path)); setSel([]); refresh(); }}><Trash2 size={13} />Sil</button>
              <button className="btn" disabled={!one} onClick={() => one && bridge.fs.reveal(one.path)}><FolderOpen size={13} />Konum</button>
            </div>
            <button className="btn mt-2 w-full" onClick={async () => {
              const names = Object.keys(s.virtualGroups);
              const n = await askText("Sanal gruba ekle", names.length ? `Mevcut: ${names.join(", ")}` : "Grup adı");
              if (n) patchSettings({ virtualGroups: { ...s.virtualGroups, [n]: [...new Set([...(s.virtualGroups[n] ?? []), ...sel.map((x) => x.path)])] } });
            }}><Tag size={13} />Sanal gruba ekle</button>
            {one && !one.isDir && <button className="btn btn-primary mt-2 w-full" onClick={() => { send(`Şu dosyayı analiz et ve özetle: ${one.path}`); go("ai"); }}><Sparkles size={13} />Gemini ile analiz et</button>}
            {related.length > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-[0.72rem] text-[var(--ink-dim)]"><HardDrive size={13} />İlişkili öğeler / sürümler</div>
                {related.map((r) => <div key={r.path} className="flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-white/5"><FileGlyph e={r} size={24} /><div className="min-w-0 flex-1"><div className="truncate text-[0.74rem]">{r.name}</div><div className="text-[0.62rem] text-[var(--ink-mute)]">{r.label} • {relTime(r.mtime)}</div></div></div>)}
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
