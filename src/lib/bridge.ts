/**
 * MOG köprüsü: Electron (preload → ipcMain) varsa gerçek Windows API'lerini kullanır.
 * Tarayıcıda açıldığında (önizleme) aynı arayüzü sanal bir çalışma alanıyla karşılar.
 */
import type {
  AppItem, FileEntry, GameItem, LaunchSpec, MediaState, MonitorInfo, SysStats, SysStatus, WinInfo,
} from "./types";
import { SAMPLE_APPS, SAMPLE_GAMES, SAMPLE_WINDOWS, VPATHS, seedVfs } from "./sample";

declare global {
  interface Window {
    mogNative?: {
      invoke: (channel: string, ...args: unknown[]) => Promise<any>;
      on: (channel: string, cb: (payload: any) => void) => () => void;
      version: string;
      platform: string;
    };
  }
}

export interface R {
  ok: boolean;
  error?: string;
  path?: string;
  paths?: string[];
}

export interface GeminiResponse {
  status: number;
  json: any;
  networkError?: string;
}

const N = typeof window !== "undefined" ? window.mogNative : undefined;
export const isNative = !!N;
export const APP_VERSION = N?.version ?? "1.0.0";

const call = <T>(ch: string, ...a: unknown[]): Promise<T> => N!.invoke(ch, ...a) as Promise<T>;

/* ---------- Sanal dosya sistemi (önizleme) ---------- */
type Vfs = Record<string, FileEntry>;
let vfs: Vfs | null = null;
let trash: { entry: FileEntry; children: FileEntry[]; deletedAt: number }[] = [];
const fsSubs = new Set<() => void>();

function loadVfs(): Vfs {
  if (vfs) return vfs;
  try {
    const raw = localStorage.getItem("mog.vfs.v2");
    vfs = raw ? JSON.parse(raw) : seedVfs();
    const t = localStorage.getItem("mog.vfs.trash.v2");
    trash = t ? JSON.parse(t) : [];
  } catch {
    vfs = seedVfs();
  }
  return vfs!;
}
function persistVfs() {
  try {
    localStorage.setItem("mog.vfs.v2", JSON.stringify(vfs));
    localStorage.setItem("mog.vfs.trash.v2", JSON.stringify(trash));
  } catch { /* kota dolu */ }
  fsSubs.forEach((f) => f());
}
const parentOf = (p: string) => p.slice(0, p.lastIndexOf("\\"));
const baseOf = (p: string) => p.slice(p.lastIndexOf("\\") + 1);
const extOf = (n: string) => (n.includes(".") ? n.split(".").pop()!.toLowerCase() : "");
function childrenOf(dir: string): FileEntry[] {
  const v = loadVfs();
  return Object.values(v).filter((e) => parentOf(e.path) === dir);
}
function withChildren(e: FileEntry): FileEntry {
  return e.isDir ? { ...e, children: childrenOf(e.path).map((c) => c.name).slice(0, 60) } : e;
}
function uniqueName(dir: string, name: string): string {
  const v = loadVfs();
  if (!v[`${dir}\\${name}`]) return name;
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 2; i < 999; i++) {
    const c = `${stem} (${i})${ext}`;
    if (!v[`${dir}\\${c}`]) return c;
  }
  return `${stem}-${Date.now()}${ext}`;
}
function subtree(path: string): FileEntry[] {
  return Object.values(loadVfs()).filter((e) => e.path === path || e.path.startsWith(path + "\\"));
}
function relocate(path: string, destDir: string, name: string, keep: boolean): string {
  const v = loadVfs();
  const newPath = `${destDir}\\${name}`;
  for (const e of subtree(path)) {
    const np = newPath + e.path.slice(path.length);
    v[np] = { ...e, path: np, name: e.path === path ? name : e.name, mtime: Date.now() };
    if (!keep) delete v[e.path];
  }
  return newPath;
}

const webFs = {
  roots: async () => [
    { name: "Masaüstü", path: VPATHS.desktop },
    { name: "İndirilenler", path: VPATHS.downloads },
    { name: "Belgeler", path: VPATHS.docs },
    { name: "Projeler", path: VPATHS.projects },
    { name: "Resimler", path: VPATHS.pictures },
    { name: "Videolar", path: VPATHS.videos },
    { name: "Müzik", path: VPATHS.music },
  ],
  list: async (dir: string): Promise<FileEntry[]> => {
    loadVfs();
    return childrenOf(dir).map(withChildren);
  },
  recent: async (limit = 40): Promise<FileEntry[]> => {
    loadVfs();
    const roots = [VPATHS.desktop, VPATHS.downloads, VPATHS.docs, VPATHS.pictures, VPATHS.videos, VPATHS.music];
    return roots
      .flatMap(childrenOf)
      .filter((e) => !roots.includes(e.path))
      .map(withChildren)
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, limit);
  },
  mkdir: async (dir: string, name = "Yeni klasör"): Promise<R> => {
    const v = loadVfs();
    const n = uniqueName(dir, name);
    const path = `${dir}\\${n}`;
    v[path] = { name: n, path, isDir: true, size: 0, mtime: Date.now(), ext: "" };
    persistVfs();
    return { ok: true, path };
  },
  newFile: async (dir: string, name = "Yeni Metin Belgesi.txt"): Promise<R> => {
    const v = loadVfs();
    const n = uniqueName(dir, name);
    const path = `${dir}\\${n}`;
    v[path] = { name: n, path, isDir: false, size: 0, mtime: Date.now(), ext: extOf(n) };
    persistVfs();
    return { ok: true, path };
  },
  rename: async (path: string, newName: string): Promise<R> => {
    const v = loadVfs();
    if (!newName || /[\\/:*?"<>|]/.test(newName)) return { ok: false, error: "Geçersiz dosya adı." };
    const dir = parentOf(path);
    if (v[`${dir}\\${newName}`] && newName !== baseOf(path)) return { ok: false, error: "Bu adda bir öğe zaten var." };
    const np = relocate(path, dir, newName, false);
    const e = v[np];
    if (e && !e.isDir) e.ext = extOf(newName);
    persistVfs();
    return { ok: true, path: np };
  },
  trash: async (paths: string[]): Promise<R> => {
    const v = loadVfs();
    for (const p of paths) {
      const items = subtree(p);
      if (!items.length) continue;
      trash.push({ entry: v[p], children: items.filter((i) => i.path !== p), deletedAt: Date.now() });
      items.forEach((i) => delete v[i.path]);
    }
    persistVfs();
    return { ok: true };
  },
  trashList: async () => {
    loadVfs();
    return trash.map((t) => t.entry);
  },
  restore: async (path: string): Promise<R> => {
    const v = loadVfs();
    const i = trash.findIndex((t) => t.entry.path === path);
    if (i < 0) return { ok: false, error: "Öğe geri dönüşüm kutusunda bulunamadı." };
    const t = trash[i];
    const dir = parentOf(path);
    const name = uniqueName(dir, t.entry.name);
    const np = `${dir}\\${name}`;
    v[np] = { ...t.entry, path: np, name };
    t.children.forEach((c) => (v[np + c.path.slice(path.length)] = { ...c, path: np + c.path.slice(path.length) }));
    trash.splice(i, 1);
    persistVfs();
    return { ok: true, path: np };
  },
  emptyTrash: async (): Promise<R> => {
    trash = [];
    persistVfs();
    return { ok: true };
  },
  copy: async (paths: string[], dest: string): Promise<R> => {
    const out: string[] = [];
    for (const p of paths) {
      const n = uniqueName(dest, baseOf(p));
      out.push(relocate(p, dest, n, true));
    }
    persistVfs();
    return { ok: true, paths: out };
  },
  move: async (paths: string[], dest: string): Promise<R> => {
    const out: string[] = [];
    for (const p of paths) {
      if (dest === p || dest.startsWith(p + "\\")) return { ok: false, error: "Klasör kendi içine taşınamaz." };
      if (parentOf(p) === dest) continue;
      const n = uniqueName(dest, baseOf(p));
      out.push(relocate(p, dest, n, false));
    }
    persistVfs();
    return { ok: true, paths: out };
  },
  readText: async (_p: string): Promise<{ ok: boolean; text?: string; error?: string }> => ({
    ok: false,
    error: "Önizleme modunda dosya içeriği yoktur; Windows sürümünde gerçek içerik okunur.",
  }),
  open: async (_p: string): Promise<R> => ({ ok: false, error: "Önizleme modunda dosyalar açılamaz. Windows sürümünde varsayılan uygulamayla açılır." }),
  reveal: async (_p: string): Promise<R> => ({ ok: false, error: "Önizleme modunda Dosya Gezgini açılamaz." }),
  onChange: (cb: () => void) => {
    fsSubs.add(cb);
    return () => { fsSubs.delete(cb); };
  },
};

const nativeFs = {
  roots: () => call<{ name: string; path: string }[]>("fs:roots"),
  list: (d: string) => call<FileEntry[]>("fs:list", d),
  recent: (l?: number) => call<FileEntry[]>("fs:recent", l),
  mkdir: (d: string, n?: string) => call<R>("fs:mkdir", d, n),
  newFile: (d: string, n?: string) => call<R>("fs:newFile", d, n),
  rename: (p: string, n: string) => call<R>("fs:rename", p, n),
  trash: (p: string[]) => call<R>("fs:trash", p),
  trashList: async (): Promise<FileEntry[]> => [],
  restore: async (): Promise<R> => ({ ok: false, error: "Geri yükleme için Windows Geri Dönüşüm Kutusu'nu kullanın." }),
  emptyTrash: () => call<R>("shell:openRecycleBin"),
  copy: (p: string[], d: string) => call<R>("fs:copy", p, d),
  move: (p: string[], d: string) => call<R>("fs:move", p, d),
  readText: (p: string) => call<{ ok: boolean; text?: string; error?: string }>("fs:readText", p),
  open: (p: string) => call<R>("fs:open", p),
  reveal: (p: string) => call<R>("fs:reveal", p),
  onChange: (cb: () => void) => N!.on("fs:changed", cb),
};

/* ---------- Önizleme durumları ---------- */
let wins: WinInfo[] = SAMPLE_WINDOWS.map((w) => ({ ...w }));
const winSubs = new Set<() => void>();
let media: MediaState = { title: "Önizleme — medya oynatılmıyor", playing: false };
let vol = Number(localStorage.getItem("mog.vol") ?? 60);
let muted = localStorage.getItem("mog.muted") === "1";
let dnd = false;

const webBridge = {
  native: false,
  async monitors(): Promise<MonitorInfo[]> {
    return [{
      id: "primary", index: 1, label: "Monitör 1", width: screen.width, height: screen.height,
      scale: window.devicePixelRatio || 1, primary: true, x: 0, y: 0,
    }];
  },
  async stats(): Promise<SysStats> {
    const mem = (performance as any).memory?.usedJSHeapSize as number | undefined;
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    void est;
    return {
      cpu: 32, ramUsed: 17.4 * 1024 ** 3, ramTotal: 31.7 * 1024 ** 3,
      diskUsed: 869 * 1024 ** 3, diskTotal: 999 * 1024 ** 3, diskLabel: "C:",
      mogMemMB: mem ? Math.round(mem / 1048576) : 0, mogCpu: 0,
    };
  },
  async status(): Promise<SysStatus> {
    let battery: SysStatus["battery"] = null;
    try {
      const b = await (navigator as any).getBattery?.();
      if (b) battery = { level: Math.round(b.level * 100), charging: b.charging };
    } catch { /* desteklenmiyor */ }
    return {
      wifi: { on: navigator.onLine, ssid: navigator.onLine ? "Önizleme ağı" : undefined, signal: 4 },
      bluetooth: { on: false },
      volume: vol, muted,
      outputDevice: "Varsayılan hoparlör",
      outputDevices: ["Varsayılan hoparlör"],
      battery: battery ?? { level: 97, charging: false },
      dnd,
    };
  },
  async setVolume(v: number): Promise<R> { vol = v; localStorage.setItem("mog.vol", String(v)); return { ok: true }; },
  async setMuted(m: boolean): Promise<R> { muted = m; localStorage.setItem("mog.muted", m ? "1" : "0"); return { ok: true }; },
  async setOutputDevice(_n: string): Promise<R> { return { ok: false, error: "Çıkış cihazı değiştirme yalnızca Windows sürümünde çalışır." }; },
  async openSettings(_uri: string): Promise<R> { return { ok: false, error: "Windows ayarları yalnızca Windows sürümünde açılabilir." }; },
  async toggleRadio(_k: "wifi" | "bluetooth"): Promise<R> { return { ok: false, error: "Radyo denetimi yalnızca Windows sürümünde mevcut." }; },
  async setDnd(v: boolean): Promise<R> { dnd = v; return { ok: true }; },
  async apps(): Promise<AppItem[]> { return SAMPLE_APPS; },
  async games(): Promise<GameItem[]> { return SAMPLE_GAMES; },
  async launch(_spec: LaunchSpec, _opts?: { monitor?: number }): Promise<R> {
    return { ok: false, error: "Önizleme modunda program başlatılamaz. Windows sürümünde ilgili platformun yöntemiyle başlatılır." };
  },
  async windows(): Promise<WinInfo[]> { return wins; },
  async windowAction(id: string, action: "focus" | "close" | "minimize" | "maximize" | "restore"): Promise<R> {
    wins = wins.flatMap((w) => {
      if (w.id !== id) return [{ ...w, focused: action === "focus" ? false : w.focused }];
      if (action === "close") return [];
      if (action === "minimize") return [{ ...w, minimized: true, focused: false }];
      return [{ ...w, minimized: false, focused: true }];
    });
    winSubs.forEach((f) => f());
    return { ok: true };
  },
  async thumbs(): Promise<void> { /* önizlemede gerçek pencere görüntüsü yok */ },
  onWindows(cb: () => void) { winSubs.add(cb); return () => { winSubs.delete(cb); }; },
  async mediaState(): Promise<MediaState> { return media; },
  async mediaCommand(cmd: "playpause" | "next" | "prev"): Promise<R> {
    if (cmd === "playpause") media = { ...media, playing: !media.playing };
    return { ok: true };
  },
  fs: webFs,
  async moveWindowToMonitor(_id: string, _m: number): Promise<R> { return { ok: false, error: "Önizlemede tek monitör vardır." }; },
  async restoreClassic(): Promise<R> { return { ok: false, error: "Klasik masaüstüne dönüş yalnızca Windows sürümünde çalışır." }; },
  async keyStatus(): Promise<{ hasKey: boolean; preview: string }> {
    const k = localStorage.getItem("mog.gk");
    return { hasKey: !!k, preview: k ? `${k.slice(0, 4)}••••${k.slice(-3)}` : "" };
  },
  async keyGet(): Promise<string> { return localStorage.getItem("mog.gk") ?? ""; },
  async keySet(k: string): Promise<R> { localStorage.setItem("mog.gk", k.trim()); return { ok: true }; },
  async keyDelete(): Promise<R> { localStorage.removeItem("mog.gk"); return { ok: true }; },
  async gemini(path: string, method: "GET" | "POST", body?: unknown, keyOverride?: string): Promise<GeminiResponse> {
    const key = keyOverride || localStorage.getItem("mog.gk") || "";
    if (!key) return { status: 0, json: null, networkError: "API anahtarı kayıtlı değil." };
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/${path}`, {
        method,
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, json };
    } catch (e) {
      return { status: 0, json: null, networkError: (e as Error).message };
    }
  },
  async autostart(_v?: boolean): Promise<boolean> { return false; },
  async setGameMode(_v: boolean): Promise<void> { /* yok */ },
  async pickImage(): Promise<string | null> {
    return new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/*";
      inp.onchange = () => {
        const f = inp.files?.[0];
        if (!f) return resolve(null);
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.readAsDataURL(f);
      };
      inp.click();
    });
  },
  async logs(): Promise<string> { return "Önizleme modunda dosya günlüğü yoktur."; },
  async openLogs(): Promise<R> { return { ok: false, error: "Günlük klasörü yalnızca Windows sürümünde açılabilir." }; },
  async checkUpdate(): Promise<{ ok: boolean; message: string }> {
    return { ok: false, message: "Otomatik güncelleme yalnızca kurulu Windows sürümünde çalışır." };
  },
  async safeMode(): Promise<R> { return { ok: false, error: "Güvenli mod yalnızca Windows sürümünde mevcut." }; },
  onEvent(_ch: string, _cb: (p: any) => void) { return () => {}; },
};

type Bridge = typeof webBridge;

const nativeBridge: Bridge = {
  native: true,
  monitors: () => call("sys:monitors"),
  stats: () => call("sys:stats"),
  status: () => call("sys:status"),
  setVolume: (v) => call("audio:setVolume", v),
  setMuted: (m) => call("audio:setMuted", m),
  setOutputDevice: (n) => call("audio:setDevice", n),
  openSettings: (u) => call("shell:openSettings", u),
  toggleRadio: (k) => call("sys:toggleRadio", k),
  setDnd: (v) => call("sys:setDnd", v),
  apps: () => call("apps:list"),
  games: () => call("games:list"),
  launch: (s, o) => call("launch", s, o),
  windows: () => call("win:list"),
  windowAction: (id, a) => call("win:action", id, a),
  onWindows: (cb) => N!.on("win:changed", cb),
  thumbs: async () => { await call("win:thumbs"); },
  mediaState: () => call("media:state"),
  mediaCommand: (c) => call("media:command", c),
  fs: nativeFs,
  moveWindowToMonitor: (id, m) => call("win:moveToMonitor", id, m),
  restoreClassic: () => call("desktop:restoreClassic"),
  keyStatus: () => call("key:status"),
  keyGet: async () => "",
  keySet: (k) => call("key:set", k),
  keyDelete: () => call("key:delete"),
  gemini: (p, m, b, k) => call("gemini:request", p, m, b, k),
  autostart: (v) => call("sys:autostart", v),
  setGameMode: (v) => call("sys:gameMode", v),
  pickImage: () => call("dialog:pickImage"),
  logs: () => call("log:read"),
  openLogs: () => call("log:open"),
  checkUpdate: () => call("update:check"),
  safeMode: () => call("desktop:safeMode"),
  onEvent: (ch, cb) => N!.on(ch, cb),
};

export const bridge: Bridge = N ? nativeBridge : webBridge;
