import { useSyncExternalStore } from "react";
import wallpaperMog from "../assets/wallpaper-mog.jpg";
import type { HistoryEntry, Notice } from "./types";

/* ---------- Basit kalıcı store (pencereler arası localStorage 'storage' olayıyla senkron) ---------- */
function createStore<T>(key: string, initial: T) {
  let state: T = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw) state = { ...(initial as object), ...JSON.parse(raw) } as T;
  } catch {
    /* bozuk kayıt: varsayılana dön */
  }
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((s) => s());
  let saveTimer: number | undefined;
  const save = () => {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch (e) {
        console.warn("MOG: ayar kaydedilemedi", e);
      }
    }, 120);
  };
  window.addEventListener("storage", (e) => {
    if (e.key === key && e.newValue) {
      try {
        state = { ...(initial as object), ...JSON.parse(e.newValue) } as T;
        emit();
      } catch {
        /* yoksay */
      }
    }
  });
  return {
    get: () => state,
    set(next: T | ((s: T) => T)) {
      state = typeof next === "function" ? (next as (s: T) => T)(state) : next;
      emit();
      save();
    },
    subscribe(fn: () => void) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

/* ---------- Ayarlar ---------- */
export interface MonitorPrefs {
  wallpaper?: string;
  customWallpaper?: string;
  appIds?: string[]; // undefined => tüm uygulamalar
  gameIds?: string[];
  hiddenPanels?: string[];
  taskbarPinned?: string[];
}

export interface Settings {
  accent: string;
  theme: "navy" | "graphite" | "violet";
  wallpaper: string;
  customWallpaper?: string;
  panelOpacity: number;
  blur: number;
  iconSize: number;
  uiScale: number;
  radius: number;
  topbarAutoHide: boolean;
  taskbarPosition: "bottom" | "top";
  taskbarSize: number;
  taskbarAutoHide: boolean;
  showMedia: boolean;
  customAltTab: boolean;
  gameMode: boolean;
  startup: boolean;
  pinned: string[]; // görev çubuğu
  homePinned: string[];
  hidden: string[];
  categoryOverride: Record<string, string>;
  customCategories: string[];
  collections: Record<string, string[]>;
  iconOverride: Record<string, string>;
  hiddenGames: string[];
  pinnedGames: string[];
  monitors: Record<string, MonitorPrefs>;
  gemini: {
    model: string;
    shareContent: boolean;
    logActions: boolean;
    excludeSensitive: boolean;
  };
  extraRoots: string[];
  virtualGroups: Record<string, string[]>;
  onboarded: boolean;
  weatherCity: string;
  recentApps: string[];
  desktopSort: "name" | "size" | "kind" | "date";
  desktopIconScale: "small" | "medium" | "large";
  showDesktopIcons: boolean;
}

export const WALLPAPERS: { id: string; name: string; css: string }[] = [
  { id: "mog", name: "MOG Dalga", css: `url(${wallpaperMog}) center/cover no-repeat` },
  {
    id: "night",
    name: "Gece Mavisi",
    css: "radial-gradient(ellipse at 20% 110%, #1b3a9a 0%, transparent 55%), radial-gradient(ellipse at 90% 100%, #4b2aa8 0%, transparent 50%), #05060f",
  },
  {
    id: "violet",
    name: "Mor Sis",
    css: "radial-gradient(ellipse at 80% 100%, #6b36c9 0%, transparent 55%), radial-gradient(ellipse at 10% 90%, #2a2f86 0%, transparent 50%), #07050f",
  },
  {
    id: "graphite",
    name: "Grafit",
    css: "radial-gradient(ellipse at 50% 120%, #2c3140 0%, transparent 60%), #0b0c10",
  },
];

export const ACCENTS = ["#7c6cf0", "#4f8cff", "#2dd4bf", "#f472b6", "#f59e0b", "#a3e635"];

export const defaultSettings: Settings = {
  accent: "#7c6cf0",
  theme: "navy",
  wallpaper: "mog",
  panelOpacity: 0.58,
  blur: 18,
  iconSize: 40,
  uiScale: 1,
  radius: 14,
  topbarAutoHide: false,
  taskbarPosition: "bottom",
  taskbarSize: 1,
  taskbarAutoHide: false,
  showMedia: true,
  customAltTab: true,
  gameMode: true,
  startup: true,
  pinned: [],
  homePinned: [],
  hidden: [],
  categoryOverride: {},
  customCategories: [],
  collections: {},
  iconOverride: {},
  hiddenGames: [],
  pinnedGames: [],
  monitors: {},
  gemini: { model: "", shareContent: true, logActions: true, excludeSensitive: true },
  extraRoots: [],
  virtualGroups: {},
  onboarded: false,
  weatherCity: "Trabzon",
  recentApps: [],
  desktopSort: "name",
  desktopIconScale: "medium",
  showDesktopIcons: true,
};

const settingsStore = createStore<Settings>("mog.settings.v1", defaultSettings);

export function useSettings(): Settings {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.get);
}
export const getSettings = settingsStore.get;
export function patchSettings(p: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  settingsStore.set((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) }));
}
export function patchMonitor(id: string, p: Partial<MonitorPrefs>) {
  settingsStore.set((s) => ({ ...s, monitors: { ...s.monitors, [id]: { ...s.monitors[id], ...p } } }));
}
export function resetSettings() {
  settingsStore.set({ ...defaultSettings });
}

/* ---------- Geçmiş / bildirimler ---------- */
const historyStore = createStore<{ items: HistoryEntry[] }>("mog.history.v1", { items: [] });
export function useHistory() {
  return useSyncExternalStore(historyStore.subscribe, historyStore.get).items;
}
export function addHistory(e: Omit<HistoryEntry, "id" | "time">) {
  const entry: HistoryEntry = { ...e, id: crypto.randomUUID(), time: Date.now() };
  historyStore.set((s) => ({ items: [entry, ...s.items].slice(0, 200) }));
  return entry;
}
export function markUndone(id: string) {
  historyStore.set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, undone: true } : i)) }));
}
export function clearHistory() {
  historyStore.set({ items: [] });
}

let notices: Notice[] = [];
const noticeSubs = new Set<() => void>();
export function pushNotice(n: Omit<Notice, "id" | "time">) {
  notices = [{ ...n, id: crypto.randomUUID(), time: Date.now() }, ...notices].slice(0, 50);
  noticeSubs.forEach((s) => s());
}
export function dismissNotice(id?: string) {
  notices = id ? notices.filter((n) => n.id !== id) : [];
  noticeSubs.forEach((s) => s());
}
export function useNotices() {
  return useSyncExternalStore(
    (f) => {
      noticeSubs.add(f);
      return () => noticeSubs.delete(f);
    },
    () => notices,
  );
}

/* ---------- Yardımcılar ---------- */
export const monitorId: string = new URLSearchParams(location.search).get("m") || "primary";

export function resolveWallpaper(s: Settings): string {
  const mp = s.monitors[monitorId];
  const id = mp?.wallpaper ?? s.wallpaper;
  const custom = mp?.wallpaper ? mp.customWallpaper : s.customWallpaper;
  if (id === "custom" && custom) return `url("${custom}") center/cover no-repeat`;
  return (WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0]).css;
}

export function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function recordLaunch(id: string) {
  patchSettings((s) => ({ recentApps: [id, ...s.recentApps.filter((x) => x !== id)].slice(0, 24) }));
}
