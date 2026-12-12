import { useSyncExternalStore } from "react";
import { monitorId } from "./store";
import { PAGES, type PageId } from "./types";

export type Role = "all" | "desktop" | "topbar" | "taskbar";
export const role: Role = (new URLSearchParams(location.search).get("role") as Role) || "all";

export type Popover = null | "wifi" | "sound" | "battery" | "notif" | "clock" | "user" | "hidden";
export type SettingsTab = "gorunum" | "cubuklar" | "monitorler" | "sistem" | "hakkinda";

interface UI {
  page: PageId;
  dir: 1 | -1;
  popover: Popover;
  popAnchor: number; // x (px) — popover konumu
  search: boolean;
  start: boolean;
  settings: boolean;
  settingsTab: SettingsTab;
  switcher: boolean;
  selectMode: boolean;
}
let st: UI = {
  page: (localStorage.getItem("mog.page." + monitorId) as PageId) || "desktop",
  dir: 1,
  popover: null,
  popAnchor: 0,
  search: false,
  start: false,
  settings: false,
  settingsTab: "gorunum",
  switcher: false,
  selectMode: false,
};
const subs = new Set<() => void>();
const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("mog-ui") : null;
const set = (p: Partial<UI>, broadcast = false) => {
  st = { ...st, ...p };
  subs.forEach((s) => s());
  if (broadcast && bc) bc.postMessage({ m: monitorId, page: st.page, dir: st.dir, settings: st.settings, settingsTab: st.settingsTab, search: st.search, start: st.start });
};
bc?.addEventListener("message", (e) => {
  const { m, ...d } = e.data as Partial<UI> & { m?: string };
  if (m !== monitorId) return; // her monitör bağımsızdır
  // Aynı monitörün çubuk pencereleri ile masaüstü penceresi arasında durumu eşitle.
  st = { ...st, ...d };
  subs.forEach((s) => s());
});

export function useUI(): UI {
  return useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => st);
}
export const getUI = () => st;

const idx = (p: PageId) => PAGES.findIndex((x) => x.id === p);
export function go(page: PageId) {
  if (page === st.page) return;
  localStorage.setItem("mog.page." + monitorId, page);
  set({ page, dir: idx(page) > idx(st.page) ? 1 : -1, popover: null, start: false, search: false }, true);
}
export function step(delta: 1 | -1) {
  const n = idx(st.page) + delta;
  if (n < 0 || n >= PAGES.length) return;
  go(PAGES[n].id);
}
export const ui = {
  popover: (p: Popover, anchor = 0) => set({ popover: st.popover === p ? null : p, popAnchor: anchor, start: false }),
  closePopover: () => st.popover && set({ popover: null }),
  search: (v: boolean) => set({ search: v, popover: null, start: false }, true),
  start: (v?: boolean) => set({ start: v ?? !st.start, popover: null, search: false }, true),
  settings: (v: boolean, tab?: SettingsTab) => set({ settings: v, settingsTab: tab ?? st.settingsTab, popover: null, start: false }, true),
  switcher: (v: boolean) => set({ switcher: v }),
  selectMode: (v: boolean) => set({ selectMode: v }),
};
