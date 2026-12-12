export type PageId = "desktop" | "files" | "apps" | "games" | "projects" | "ai";

export const PAGES: { id: PageId; label: string }[] = [
  { id: "desktop", label: "Masaüstü" },
  { id: "files", label: "Dosyalar" },
  { id: "apps", label: "Uygulamalar" },
  { id: "games", label: "Oyunlar" },
  { id: "projects", label: "Projeler" },
  { id: "ai", label: "Yapay Zekâ" },
];

export type LaunchSpec =
  | { type: "path"; value: string; args?: string }
  | { type: "aumid"; value: string }
  | { type: "uri"; value: string }
  | { type: "preview"; value: string };

export interface AppItem {
  id: string;
  name: string;
  category: string;
  iconKey?: string;
  iconData?: string; // gerçek Windows ikonu (data URL)
  source: "registry" | "startmenu" | "uwp" | "preview";
  launch: LaunchSpec;
  size?: string;
}

export interface GameItem {
  id: string;
  name: string;
  platform: "Steam" | "Epic Games" | "Riot" | "Xbox" | "EA" | "Ubisoft" | "Battle.net" | "Diğer";
  launch: LaunchSpec;
  installDir?: string;
  coverUrl?: string;
  iconData?: string;
  hue: number;
  accent?: string;
  playtime?: string;
}

export type FileKind =
  | "installer"
  | "archive"
  | "source"
  | "project"
  | "document"
  | "image"
  | "video"
  | "audio"
  | "app"
  | "folder"
  | "other";

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtime: number;
  ext: string;
  children?: string[]; // klasör içi dosya adları (sınıflandırma için, yüzeysel)
  thumb?: string;
  icon?: string; // gerçek Windows dosya simgesi (data URL)
}

export interface Classified extends FileEntry {
  kind: FileKind;
  label: string;
  projectType?: string;
  projectKey?: string;
}

export interface MonitorInfo {
  id: string;
  index: number;
  label: string;
  width: number;
  height: number;
  scale: number;
  primary: boolean;
  x: number;
  y: number;
}

export interface WinInfo {
  id: string;
  hwnd?: number;
  title: string;
  appName: string;
  appId: string;
  minimized: boolean;
  focused: boolean;
  thumb?: string;
  elevated?: boolean;
}

export interface SysStats {
  cpu: number;
  ramUsed: number;
  ramTotal: number;
  diskUsed: number;
  diskTotal: number;
  diskLabel: string;
  mogMemMB: number;
  mogCpu: number;
}

export interface SysStatus {
  wifi: { on: boolean; ssid?: string; signal?: number } | null;
  bluetooth: { on: boolean } | null;
  volume: number;
  muted: boolean;
  outputDevice: string;
  outputDevices: string[];
  battery: { level: number; charging: boolean } | null;
  dnd: boolean;
}

export interface MediaState {
  title: string;
  artist?: string;
  playing: boolean;
  source?: string;
}

export interface HistoryEntry {
  id: string;
  time: number;
  title: string;
  kind: "ok" | "rename" | "move" | "delete" | "folder" | "app" | "error" | "group";
  undo?: UndoOp | null;
  undone?: boolean;
}

export type UndoOp =
  | { type: "rename"; from: string; to: string }
  | { type: "move"; moves: { from: string; to: string }[] }
  | { type: "mkdir"; path: string }
  | { type: "untrash"; path: string };

export interface Notice {
  id: string;
  time: number;
  title: string;
  body?: string;
  level: "info" | "warn" | "error";
}
