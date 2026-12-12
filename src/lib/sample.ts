/**
 * Yalnızca tarayıcı ÖNİZLEME modunda kullanılan örnek çalışma alanı.
 * Electron (paketlenmiş Windows) sürümünde bu dosyadaki hiçbir veri kullanılmaz;
 * uygulamalar, oyunlar, dosyalar ve pencereler gerçek Windows verilerinden gelir.
 */
import type { AppItem, FileEntry, GameItem, WinInfo } from "./types";

const A = (
  id: string,
  name: string,
  category: string,
  iconKey: string,
  extra: Partial<AppItem> = {},
): AppItem => ({
  id,
  name,
  category,
  iconKey,
  source: "preview",
  launch: { type: "preview", value: name },
  ...extra,
});

export const SAMPLE_APPS: AppItem[] = [
  A("explorer", "Dosya Gezgini", "Sistem", "explorer"),
  A("edge", "Edge", "Tarayıcı", "edge"),
  A("vscode", "VS Code", "Geliştirme", "vscode"),
  A("discord", "Discord", "İletişim", "discord"),
  A("steam", "Steam", "Oyun", "steam"),
  A("spotify", "Spotify", "Medya", "spotify"),
  A("chrome", "Chrome", "Tarayıcı", "chrome"),
  A("notion", "Notion", "Ofis", "notion"),
  A("figma", "Figma", "Araçlar", "figma"),
  A("blender", "Blender", "Medya", "blender"),
  A("capcut", "CapCut", "Medya", "capcut"),
  A("docker", "Docker", "Geliştirme", "docker"),
  A("github", "GitHub", "Geliştirme", "github"),
  A("firefox", "Firefox", "Tarayıcı", "firefox"),
  A("vs", "Visual Studio", "Geliştirme", "vs"),
  A("idea", "IntelliJ IDEA", "Geliştirme", "idea"),
  A("androidstudio", "Android Studio", "Geliştirme", "android"),
  A("photoshop", "Photoshop", "Medya", "photoshop"),
  A("aftereffects", "After Effects", "Medya", "aftereffects"),
  A("vlc", "VLC", "Medya", "vlc"),
  A("epic", "Epic Games", "Oyun", "epic"),
  A("riot", "Riot Client", "Oyun", "riot"),
  A("whatsapp", "WhatsApp", "İletişim", "whatsapp"),
  A("teams", "Teams", "İletişim", "teams"),
  A("outlook", "Outlook", "İletişim", "outlook"),
  A("word", "Word", "Ofis", "word"),
  A("excel", "Excel", "Ofis", "excel"),
  A("powerpoint", "PowerPoint", "Ofis", "powerpoint"),
  A("onenote", "OneNote", "Ofis", "onenote"),
  A("photos", "Fotoğraflar", "Medya", "photos"),
  A("movies", "Filmler ve TV", "Medya", "movies"),
  A("taskmgr", "Görev Yöneticisi", "Sistem", "taskmgr"),
  A("settings", "Ayarlar", "Sistem", "settings"),
  A("terminal", "Terminal", "Sistem", "terminal"),
  A("calc", "Hesap Makinesi", "Araçlar", "calc"),
  A("notepad", "Not Defteri", "Araçlar", "notepad"),
  A("paint", "Paint", "Medya", "paint"),
  A("7zip", "7-Zip", "Araçlar", "archive"),
  A("postman", "Postman", "Geliştirme", "postman"),
  A("mog", "MOG Ayarları", "Sistem", "mog"),
];

const G = (
  id: string,
  name: string,
  platform: GameItem["platform"],
  hue: number,
  playtime?: string,
): GameItem => ({
  id,
  name,
  platform,
  hue,
  playtime,
  launch: { type: "preview", value: name },
});

export const SAMPLE_GAMES: GameItem[] = [
  G("valorant", "VALORANT", "Riot", 350, "128 sa"),
  G("lol", "League of Legends", "Riot", 215, "412 sa"),
  G("cs2", "Counter-Strike 2", "Steam", 28, "860 sa"),
  G("forza", "Forza Horizon 5", "Xbox", 8, "54 sa"),
  G("cyberpunk", "Cyberpunk 2077", "Epic Games", 55, "96 sa"),
  G("fcfc", "EA SPORTS FC 25", "EA", 140, "31 sa"),
  G("acv", "Assassin's Creed Valhalla", "Ubisoft", 200, "70 sa"),
  G("ow2", "Overwatch 2", "Battle.net", 30, "210 sa"),
];

export const SAMPLE_WINDOWS: WinInfo[] = [
  { id: "w-taskmgr", title: "Görev Yöneticisi", appName: "Görev Yöneticisi", appId: "taskmgr", minimized: false, focused: false, elevated: true },
  { id: "w-chrome", title: "Docs - Gemini API | Google AI for Developers", appName: "Chrome", appId: "chrome", minimized: false, focused: false },
  { id: "w-figma", title: "MOG Tasarım – Figma", appName: "Figma", appId: "figma", minimized: false, focused: true },
  { id: "w-code", title: "App.tsx — mog-desktop — Visual Studio Code", appName: "VS Code", appId: "vscode", minimized: true, focused: false },
];

/* ---------- Sanal dosya sistemi tohumu ---------- */
export const VROOT = "C:\\Users\\Kullanıcı";
export const VPATHS = {
  desktop: `${VROOT}\\Masaüstü`,
  docs: `${VROOT}\\Belgeler`,
  downloads: `${VROOT}\\İndirilenler`,
  pictures: `${VROOT}\\Resimler`,
  videos: `${VROOT}\\Videolar`,
  music: `${VROOT}\\Müzik`,
  projects: `${VROOT}\\Belgeler\\Projeler`,
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const MB = 1024 * 1024;

export function seedVfs(now = Date.now()): Record<string, FileEntry> {
  const out: Record<string, FileEntry> = {};
  const ext = (n: string) => (n.includes(".") ? n.split(".").pop()!.toLowerCase() : "");
  const add = (dir: string, name: string, ago: number, size: number, isDir = false, thumb?: string) => {
    const path = `${dir}\\${name}`;
    out[path] = { name, path, isDir, size, mtime: now - ago, ext: isDir ? "" : ext(name), thumb };
  };
  const dirs = Object.values(VPATHS);
  dirs.forEach((d) => {
    const name = d.split("\\").pop()!;
    out[d] = { name, path: d, isDir: true, size: 0, mtime: now - 30 * DAY, ext: "" };
  });
  const D = VPATHS.downloads;
  add(D, "MOG-Setup.exe", 8 * MIN, 342 * MB);
  add(D, "ai-powered-windows.zip", 17 * MIN, 17.6 * MB);
  add(D, "mog-desktop-system.zip", 1 * HOUR, 428 * MB);
  add(D, "mog-desktop-x64.zip", 1 * HOUR + 5 * MIN, 428 * MB);
  add(D, "web-proje", 1 * HOUR + 20 * MIN, 0, true);
  add(`${D}\\web-proje`, "package.json", DAY, 2048);
  add(`${D}\\web-proje`, "index.html", DAY, 1024);
  add(`${D}\\web-proje`, "src", DAY, 0, true);
  add(D, "web-proje.rar", 1 * HOUR + 40 * MIN, 12.6 * 1024 * MB);
  add(D, "Tasarım Kılavuzu.pdf", 2 * HOUR, 6.1 * MB);
  add(D, "VSCodeSetup-x64.exe", 3 * DAY, 94 * MB);

  const P = VPATHS.projects;
  add(P, "e-ticaret", 2 * DAY, 0, true);
  add(`${P}\\e-ticaret`, "package.json", DAY, 1800);
  add(`${P}\\e-ticaret`, ".git", DAY, 0, true);
  add(P, "mog-desktop", 3 * HOUR, 0, true);
  add(`${P}\\mog-desktop`, "package.json", DAY, 2200);
  add(`${P}\\mog-desktop`, "electron-builder.yml", DAY, 900);
  add(`${P}\\mog-desktop`, ".git", DAY, 0, true);
  add(P, "wordpress", 5 * DAY, 0, true);
  add(`${P}\\wordpress`, "wp-config.php", 5 * DAY, 3000);
  add(`${P}\\wordpress`, "index.php", 5 * DAY, 400);
  add(P, "mobil-app", 4 * DAY, 0, true);
  add(`${P}\\mobil-app`, "pubspec.yaml", 4 * DAY, 1400);
  add(`${P}\\mobil-app`, "lib", 4 * DAY, 0, true);

  const Dc = VPATHS.docs;
  add(Dc, "Proje Sunumu.docx", 2 * HOUR, 4.2 * MB);
  add(Dc, "Bütçe Planı.xlsx", 5 * HOUR, 1.1 * MB);
  add(Dc, "Sözleşme.pdf", 1 * DAY, 3.8 * MB);

  const Pc = VPATHS.pictures;
  add(Pc, "dag-gun-batimi.jpg", 2 * DAY, 3.2 * MB, false, "https://images.pexels.com/photos/8796560/pexels-photo-8796560.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=200&w=280");
  add(Pc, "alp-gol.jpg", 3 * DAY, 2.8 * MB, false, "https://images.pexels.com/photos/18991371/pexels-photo-18991371.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=200&w=280");
  add(Pc, "vadi-aksam.jpg", 4 * DAY, 2.1 * MB, false, "https://images.pexels.com/photos/24552030/pexels-photo-24552030.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=200&w=280");
  add(VPATHS.videos, "ekran-kaydi.mp4", 6 * DAY, 220 * MB);
  add(VPATHS.music, "mix-2025.mp3", 9 * DAY, 9 * MB);
  return out;
}
