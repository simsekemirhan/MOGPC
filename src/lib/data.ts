import { useEffect, useMemo, useSyncExternalStore } from "react";
import { bridge } from "./bridge";
import { classify } from "./classify";
import { monitorId, useSettings } from "./store";
import type { AppItem, Classified, GameItem, MediaState, MonitorInfo, SysStats, SysStatus, WinInfo } from "./types";

/**
 * Ortak veri yönetimi: her kaynak yalnızca abone olduğunda yüklenir (gecikmeli yükleme),
 * aboneler bitince yoklama durur. Tüm bileşenler aynı önbelleği paylaşır.
 */
interface Source<T> {
  get(): T | null;
  refresh(): Promise<void>;
  subscribe(fn: () => void): () => void;
  error(): string | null;
}

function createSource<T>(
  fetcher: () => Promise<T>,
  opts: { interval?: number; events?: (refresh: () => void) => () => void } = {},
): Source<T> {
  let value: T | null = null;
  let err: string | null = null;
  const subs = new Set<() => void>();
  let timer: number | undefined;
  let offEvents: (() => void) | undefined;
  let inflight = false;
  let debounce: number | undefined;

  const refresh = async () => {
    if (inflight) return;
    inflight = true;
    try {
      value = await fetcher();
      err = null;
    } catch (e) {
      err = (e as Error).message;
    } finally {
      inflight = false;
      subs.forEach((s) => s());
    }
  };
  const softRefresh = () => {
    window.clearTimeout(debounce);
    debounce = window.setTimeout(refresh, 250);
  };
  const onVis = () => {
    if (!document.hidden && subs.size) refresh();
  };
  return {
    get: () => value,
    error: () => err,
    refresh,
    subscribe(fn) {
      subs.add(fn);
      if (subs.size === 1) {
        refresh();
        if (opts.interval) timer = window.setInterval(() => !document.hidden && refresh(), opts.interval);
        if (opts.events) offEvents = opts.events(softRefresh);
        document.addEventListener("visibilitychange", onVis);
      }
      return () => {
        subs.delete(fn);
        if (!subs.size) {
          window.clearInterval(timer);
          offEvents?.();
          document.removeEventListener("visibilitychange", onVis);
        }
      };
    },
  };
}

export function useSource<T>(s: Source<T>): T | null {
  return useSyncExternalStore(s.subscribe, s.get);
}

export const sources = {
  apps: createSource<AppItem[]>(() => bridge.apps()),
  games: createSource<GameItem[]>(() => bridge.games()),
  monitors: createSource<MonitorInfo[]>(() => bridge.monitors(), {
    events: (r) => bridge.onEvent("monitors:changed", r),
  }),
  stats: createSource<SysStats>(() => bridge.stats(), { interval: 3000 }),
  status: createSource<SysStatus>(() => bridge.status(), {
    interval: 8000,
    events: (r) => bridge.onEvent("status:changed", r),
  }),
  windows: createSource<WinInfo[]>(() => bridge.windows(), { interval: 4000, events: (r) => bridge.onWindows(r) }),
  media: createSource<MediaState>(() => bridge.mediaState(), { interval: 4000 }),
  recent: createSource<Classified[]>(async () => (await bridge.fs.recent(60)).map(classify), {
    events: (r) => bridge.fs.onChange(r),
  }),
};

/* ---------- Uygulama modeli ---------- */
const JUNK = /(uninstall|kaldır|unins\d*|setup|installer|kurulum|update helper|crash ?report|redistributable|vc_redist|readme|documentation|help|release notes)/i;

export function isRealApp(a: AppItem) {
  if (a.source === "preview") return true;
  return !JUNK.test(a.name) && !(a.launch.type === "path" && /(unins\d*|setup|install)[^\\]*\.exe$/i.test(a.launch.value));
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/\(.*?\)/g, "").trim();

export function dedupeApps(list: AppItem[]): AppItem[] {
  const m = new Map<string, AppItem>();
  for (const a of list.filter(isRealApp)) {
    const k = norm(a.name);
    const prev = m.get(k);
    if (!prev || (!prev.iconData && a.iconData)) m.set(k, prev ? { ...a, iconData: a.iconData ?? prev.iconData } : a);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

const PIN_PREF = ["explorer", "dosya gezgini", "edge", "vs code", "visual studio code", "discord", "steam", "spotify", "chrome", "google chrome", "notion", "figma"];
const HOME_PREF = ["edge", "vs code", "visual studio code", "discord", "steam", "chrome", "google chrome", "spotify", "notion", "figma"];

function defaultPins(apps: AppItem[], pref: string[], max: number) {
  const out: string[] = [];
  for (const p of pref) {
    const a = apps.find((x) => norm(x.name) === p || x.id === p);
    if (a && !out.includes(a.id)) out.push(a.id);
  }
  return out.slice(0, max);
}

export interface AppModel {
  ready: boolean;
  apps: AppItem[]; // etkin (kategori/ikon geçersiz kılmaları uygulanmış, gizlenenler hariç)
  allApps: AppItem[];
  byId: Map<string, AppItem>;
  taskbarPins: AppItem[];
  homePins: AppItem[];
  categories: { name: string; count: number }[];
  hiddenCount: number;
}

export function useAppModel(): AppModel {
  const raw = useSource(sources.apps);
  const s = useSettings();
  return useMemo(() => {
    const deduped = dedupeApps(raw ?? []).map((a) => ({
      ...a,
      category: s.categoryOverride[a.id] ?? a.category,
      iconKey: s.iconOverride[a.id] ?? a.iconKey,
    }));
    const byId = new Map(deduped.map((a) => [a.id, a]));
    const visible = deduped.filter((a) => !s.hidden.includes(a.id));
    const mp = s.monitors[monitorId]?.taskbarPinned;
    const pinIds = mp ?? (s.pinned.length ? s.pinned : defaultPins(visible, PIN_PREF, 10));
    const homeIds = s.homePinned.length ? s.homePinned : defaultPins(visible, HOME_PREF, 8);
    const cats = new Map<string, number>();
    visible.forEach((a) => cats.set(a.category, (cats.get(a.category) ?? 0) + 1));
    return {
      ready: raw !== null,
      apps: visible,
      allApps: deduped,
      byId,
      taskbarPins: pinIds.map((i) => byId.get(i)).filter(Boolean) as AppItem[],
      homePins: homeIds.map((i) => byId.get(i)).filter(Boolean) as AppItem[],
      categories: [...cats.entries()].filter(([, c]) => c > 0).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      hiddenCount: deduped.length - visible.length,
    };
  }, [raw, s.hidden, s.categoryOverride, s.iconOverride, s.pinned, s.homePinned, s.monitors]);
}

export function useGames(): GameItem[] | null {
  const g = useSource(sources.games);
  return g;
}

/** Hook: yalnızca bileşen bağlıyken yenileme dinlenir. */
export function useRefreshOnMount(...src: Source<any>[]) {
  useEffect(() => {
    const offs = src.map((s) => s.subscribe(() => {}));
    return () => offs.forEach((o) => o());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
