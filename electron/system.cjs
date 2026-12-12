"use strict";
/**
 * Gerçek Windows verileri: yüklü uygulamalar (Başlat menüsü + kayıt defteri + UWP),
 * oyun kütüphaneleri, CPU/RAM/disk, Wi-Fi. PowerShell yalnızca UWP listesi için,
 * önbelleğe alınarak ve en fazla günde bir kez çalıştırılır.
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { app, shell } = require("electron");

const run = (cmd, args, timeout = 15000) =>
  new Promise((res) => execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024, encoding: "utf8" }, (e, out) => res(e ? "" : out)));
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "")); } catch { return null; } };
const safeDir = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }); } catch { return []; } };

/* ---------------- CPU / RAM / Disk ---------------- */
let lastCpu = os.cpus();
let lastProc = process.cpuUsage();
let lastT = Date.now();
function stats() {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i]?.times ?? c.times;
    const d = { idle: c.times.idle - p.idle, all: Object.keys(c.times).reduce((a, k) => a + (c.times[k] - (p[k] ?? 0)), 0) };
    idle += d.idle; total += d.all;
  });
  lastCpu = now;
  const cpu = total > 0 ? Math.max(0, Math.min(100, 100 - (idle / total) * 100)) : 0;
  let diskUsed = 0, diskTotal = 0;
  const drive = (process.env.SystemDrive || "C:") + "\\";
  try { const s = fs.statfsSync(drive); diskTotal = s.blocks * s.bsize; diskUsed = diskTotal - s.bavail * s.bsize; } catch { /* yok */ }
  const m = app.getAppMetrics();
  const mogMem = m.reduce((a, p) => a + (p.memory?.workingSetSize ?? 0), 0) / 1024; // MB
  const mogCpu = m.reduce((a, p) => a + (p.cpu?.percentCPUUsage ?? 0), 0);
  void lastProc; void lastT;
  return { cpu, ramUsed: os.totalmem() - os.freemem(), ramTotal: os.totalmem(), diskUsed, diskTotal, diskLabel: drive.slice(0, 2), mogMemMB: Math.round(mogMem), mogCpu };
}

let wifiCache = { t: 0, v: null };
async function wifi() {
  if (Date.now() - wifiCache.t < 10000) return wifiCache.v;
  const out = await run("netsh", ["wlan", "show", "interfaces"], 5000);
  let v = null;
  if (out) {
    const state = /^\s*(?:State|Durum)\s*:\s*(.+)$/im.exec(out)?.[1]?.trim().toLowerCase() ?? "";
    const ssid = /^\s*SSID\s*:\s*(.+)$/im.exec(out)?.[1]?.trim();
    const sig = /^\s*(?:Signal|Sinyal)\s*:\s*(\d+)/im.exec(out)?.[1];
    v = { on: /connected|bağlandı|bağlı/.test(state) && !/disconnected|bağlı değil/.test(state), ssid, signal: sig ? Math.ceil(Number(sig) / 25) : undefined };
  }
  wifiCache = { t: Date.now(), v };
  return v;
}

/* ---------------- Uygulama keşfi ---------------- */
const CAT_RULES = [
  ["Geliştirme", /(code|studio|intellij|idea|pycharm|webstorm|android|docker|git|postman|node|python|sdk|terminal|powershell|cmd|putty|filezilla|rider|clion|sublime|notepad\+\+|vim)/i],
  ["Tarayıcı", /(chrome|edge|firefox|opera|brave|vivaldi|browser|tor )/i],
  ["İletişim", /(discord|whatsapp|teams|outlook|telegram|slack|zoom|skype|signal|thunderbird|mail|messenger)/i],
  ["Ofis", /(word|excel|powerpoint|onenote|notion|office|libre|acrobat|pdf|obsidian|access|publisher|onedrive)/i],
  ["Oyun", /(steam|epic|riot|battle\.net|origin|ea app|ubisoft|uplay|gog|xbox|valorant|league|game)/i],
  ["Medya", /(spotify|vlc|photoshop|premiere|after effects|blender|capcut|obs|audacity|media|photos|fotoğraf|film|movies|paint|gimp|davinci|itunes|music|müzik|video)/i],
  ["Sistem", /(settings|ayarlar|task manager|görev yöneticisi|control panel|denetim|explorer|gezgini|regedit|device|windows|defender|güvenlik|disk|resource|event viewer|services)/i],
];
const guessCategory = (n) => CAT_RULES.find(([, r]) => r.test(n))?.[0] ?? "Araçlar";
const JUNK = /(uninstall|kaldır|unins\d*|setup|installer|kurulum|update helper|crash ?report|redistributable|vc_redist|readme|release notes|documentation|help|license|lisans)/i;
const iconKeyFor = (n) => {
  const l = n.toLowerCase();
  const map = { "edge": "edge", "chrome": "chrome", "visual studio code": "vscode", "discord": "discord", "steam": "steam", "spotify": "spotify", "notion": "notion", "figma": "figma", "file explorer": "explorer", "dosya gezgini": "explorer" };
  for (const k of Object.keys(map)) if (l.includes(k)) return map[k];
  return undefined;
};

function walkLnk(dir, out, depth = 0) {
  for (const e of safeDir(dir)) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && depth < 3) walkLnk(p, out, depth + 1);
    else if (e.name.toLowerCase().endsWith(".lnk")) out.push(p);
  }
}

async function regUninstall() {
  const keys = ["HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"];
  const apps = [];
  for (const k of keys) {
    const out = await run("reg", ["query", k, "/s"], 20000);
    let cur = null;
    for (const line of out.split(/\r?\n/)) {
      if (/^HKEY_/i.test(line)) { if (cur) apps.push(cur); cur = {}; continue; }
      const m = /^\s+(\w+)\s+REG_\w+\s+(.*)$/.exec(line);
      if (m && cur) cur[m[1]] = m[2];
    }
    if (cur) apps.push(cur);
  }
  const res = [];
  for (const a of apps) {
    if (!a.DisplayName || a.SystemComponent === "0x1" || a.ParentKeyName) continue;
    let icon = (a.DisplayIcon || "").replace(/^"|"$/g, "").replace(/,-?\d+$/, "").replace(/"/g, "");
    if (!/\.exe$/i.test(icon) || !exists(icon)) {
      const loc = (a.InstallLocation || "").replace(/"/g, "");
      icon = "";
      if (loc && exists(loc)) { const exe = safeDir(loc).find((e) => e.isFile() && e.name.toLowerCase().endsWith(".exe") && !JUNK.test(e.name)); if (exe) icon = path.join(loc, exe.name); }
    }
    if (icon) res.push({ name: a.DisplayName, exe: icon });
  }
  return res;
}

const cacheFile = () => path.join(app.getPath("userData"), "apps-cache.json");
let appsCache = null;
let building = null;

async function buildApps() {
  const list = new Map();
  const add = (name, launch, source, exe) => {
    if (!name || JUNK.test(name) || (exe && JUNK.test(path.basename(exe)))) return;
    const key = name.toLowerCase().replace(/\(.*?\)/g, "").trim();
    if (list.has(key)) return;
    list.set(key, { id: "app:" + key.replace(/[^a-z0-9ğüşöçıİ]+/gi, "-"), name, category: guessCategory(name + " " + (exe ?? "")), iconKey: iconKeyFor(name), source, launch, exe });
  };
  // 1) Başlat menüsü kısayolları
  const lnks = [];
  walkLnk(path.join(process.env.ProgramData || "C:\\ProgramData", "Microsoft\\Windows\\Start Menu\\Programs"), lnks);
  walkLnk(path.join(process.env.APPDATA || "", "Microsoft\\Windows\\Start Menu\\Programs"), lnks);
  for (const l of lnks) {
    try {
      const sc = shell.readShortcutLink(l);
      const name = path.basename(l, ".lnk");
      if (sc.target && /\.exe$/i.test(sc.target) && exists(sc.target)) add(name, { type: "path", value: sc.target, args: sc.args || undefined }, "startmenu", sc.target);
      else if (!sc.target) add(name, { type: "path", value: l }, "startmenu", l);
    } catch { /* bozuk kısayol */ }
  }
  // 2) Kayıt defteri
  for (const r of await regUninstall()) add(r.name, { type: "path", value: r.exe }, "registry", r.exe);
  // 3) UWP / paketli uygulamalar (tek seferlik PowerShell, önbellekli)
  const uwp = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", "Get-StartApps | ForEach-Object { $_.Name + '|' + $_.AppID }"], 30000);
  for (const line of uwp.split(/\r?\n/)) {
    const [name, id] = line.split("|");
    if (name && id && id.includes("!")) add(name.trim(), { type: "aumid", value: id.trim() }, "uwp");
  }
  // Gerçek simgeler
  const out = [];
  for (const a of list.values()) {
    let iconData;
    if (a.exe && exists(a.exe)) {
      try { const img = await app.getFileIcon(a.exe, { size: "large" }); if (!img.isEmpty()) iconData = img.toDataURL(); } catch { /* simge yok */ }
    }
    delete a.exe;
    out.push({ ...a, iconData });
  }
  // Dosya Gezgini her zaman vardır
  if (!out.some((a) => a.iconKey === "explorer")) out.unshift({ id: "app:explorer", name: "Dosya Gezgini", category: "Sistem", iconKey: "explorer", source: "startmenu", launch: { type: "path", value: "explorer.exe" } });
  out.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  try { fs.writeFileSync(cacheFile(), JSON.stringify({ t: Date.now(), apps: out })); } catch { /* yoksay */ }
  return out;
}

async function listApps() {
  if (appsCache) return appsCache;
  const c = readJson(cacheFile());
  if (c?.apps?.length) {
    appsCache = c.apps;
    if (Date.now() - c.t > 6 * 3600e3) refreshApps();
    return appsCache;
  }
  return refreshApps();
}
function refreshApps() {
  if (!building) building = buildApps().then((a) => { appsCache = a; building = null; return a; }).catch(() => { building = null; return appsCache ?? []; });
  return building;
}

/* ---------------- Oyun keşfi ---------------- */
function vdfValues(text, key) { const r = new RegExp(`"${key}"\\s+"([^"]*)"`, "gi"); const o = []; let m; while ((m = r.exec(text))) o.push(m[1].replace(/\\\\/g, "\\")); return o; }
const fileUrl = (p) => "file:///" + encodeURI(p.replace(/\\/g, "/"));

async function steamGames() {
  const reg = await run("reg", ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"], 5000);
  const sp = /SteamPath\s+REG_SZ\s+(.+)/i.exec(reg)?.[1]?.trim().replace(/\//g, "\\");
  if (!sp || !exists(sp)) return [];
  const libs = new Set([sp]);
  try { vdfValues(fs.readFileSync(path.join(sp, "steamapps", "libraryfolders.vdf"), "utf8"), "path").forEach((p) => libs.add(p)); } catch { /* yok */ }
  const games = [];
  for (const lib of libs) {
    const sa = path.join(lib, "steamapps");
    for (const f of safeDir(sa)) {
      if (!/^appmanifest_\d+\.acf$/.test(f.name)) continue;
      try {
        const t = fs.readFileSync(path.join(sa, f.name), "utf8");
        const id = vdfValues(t, "appid")[0], name = vdfValues(t, "name")[0], dir = vdfValues(t, "installdir")[0];
        if (!id || !name || /^(Steamworks Common|Steam Linux Runtime|Proton|SteamVR)/i.test(name) || id === "228980") continue;
        let cover;
        const cache = path.join(sp, "appcache", "librarycache");
        for (const cand of [path.join(cache, id, "library_600x900.jpg"), path.join(cache, `${id}_library_600x900.jpg`)]) if (exists(cand)) { cover = fileUrl(cand); break; }
        if (!cover) for (const d of safeDir(path.join(cache, id))) { if (d.isDirectory()) { const c = path.join(cache, id, d.name, "library_600x900.jpg"); if (exists(c)) { cover = fileUrl(c); break; } } }
        games.push({ id: "steam:" + id, name, platform: "Steam", launch: { type: "uri", value: `steam://rungameid/${id}` }, installDir: path.join(sa, "common", dir || ""), coverUrl: cover, hue: Number(id) % 360 });
      } catch { /* bozuk manifest */ }
    }
  }
  return games;
}
function epicGames() {
  const dir = path.join(process.env.ProgramData || "C:\\ProgramData", "Epic", "EpicGamesLauncher", "Data", "Manifests");
  const out = [];
  for (const f of safeDir(dir)) {
    if (!f.name.endsWith(".item")) continue;
    const j = readJson(path.join(dir, f.name));
    if (!j || !j.DisplayName || j.bIsIncompleteInstall) continue;
    if (/(launcher|epic online services|easyanticheat)/i.test(j.DisplayName)) continue;
    out.push({ id: "epic:" + j.AppName, name: j.DisplayName, platform: "Epic Games", launch: { type: "uri", value: `com.epicgames.launcher://apps/${encodeURIComponent(j.CatalogNamespace)}%3A${encodeURIComponent(j.CatalogItemId)}%3A${encodeURIComponent(j.AppName)}?action=launch&silent=true` }, installDir: j.InstallLocation, hue: 200 });
  }
  return out;
}
function riotGames() {
  const base = path.join(process.env.ProgramData || "C:\\ProgramData", "Riot Games");
  const inst = readJson(path.join(base, "RiotClientInstalls.json"));
  const rc = inst?.rc_default || inst?.rc_live;
  if (!rc || !exists(rc)) return [];
  const names = { valorant: "VALORANT", league_of_legends: "League of Legends", bacon: "Legends of Runeterra" };
  const out = [];
  for (const d of safeDir(path.join(base, "Metadata"))) {
    const [prod, patch] = d.name.split(".");
    if (!names[prod]) continue;
    out.push({ id: "riot:" + prod, name: names[prod], platform: "Riot", launch: { type: "path", value: rc, args: `--launch-product=${prod} --launch-patchline=${patch || "live"}` }, hue: prod === "valorant" ? 350 : 215 });
  }
  return out;
}
function folderGames(roots, platform, hue, filter) {
  const out = [];
  for (const root of roots) for (const d of safeDir(root)) {
    if (!d.isDirectory() || (filter && !filter(d.name))) continue;
    const base = path.join(root, d.name);
    const exes = [...safeDir(base), ...safeDir(path.join(base, "Content"))].filter((e) => e.isFile() && /\.exe$/i.test(e.name) && !JUNK.test(e.name) && !/(crash|eac|easyanticheat|launcher_)/i.test(e.name));
    const sub = exes.find((e) => e.name.toLowerCase() === "gamelaunchhelper.exe") ?? exes.find((e) => e.name.toLowerCase().includes(d.name.toLowerCase().replace(/\s+/g, "").slice(0, 5))) ?? exes[0];
    if (!sub) continue;
    const p = exists(path.join(base, sub.name)) ? path.join(base, sub.name) : path.join(base, "Content", sub.name);
    out.push({ id: `${platform}:${d.name}`, name: d.name, platform, launch: { type: "path", value: p }, installDir: base, hue });
  }
  return out;
}
async function ubisoftGames() {
  const out = [];
  const q = await run("reg", ["query", "HKLM\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs", "/s"], 8000);
  let id = null;
  for (const line of q.split(/\r?\n/)) {
    const k = /Installs\\(\d+)$/i.exec(line.trim()); if (k) id = k[1];
    const d = /InstallDir\s+REG_SZ\s+(.+)/i.exec(line);
    if (d && id) { const dir = d[1].trim(); out.push({ id: "ubisoft:" + id, name: path.basename(dir.replace(/[\\/]+$/, "")), platform: "Ubisoft", launch: { type: "uri", value: `uplay://launch/${id}/0` }, installDir: dir, hue: 205 }); }
  }
  return out;
}

async function listGames() {
  const drives = ["C", "D", "E", "F"].map((d) => d + ":\\").filter(exists);
  const pf = [process.env["ProgramFiles"], process.env["ProgramFiles(x86)"]].filter(Boolean);
  const parts = await Promise.all([
    steamGames().catch(() => []),
    Promise.resolve(epicGames()).catch(() => []),
    Promise.resolve(riotGames()).catch(() => []),
    ubisoftGames().catch(() => []),
    Promise.resolve(folderGames(drives.map((d) => d + "XboxGames"), "Xbox", 130)).catch(() => []),
    Promise.resolve(folderGames(pf.map((p) => path.join(p, "EA Games")).concat(pf.map((p) => path.join(p, "Electronic Arts"))), "EA", 8)).catch(() => []),
    Promise.resolve(folderGames(pf, "Battle.net", 215, (n) => /^(Overwatch|World of Warcraft|Diablo|Hearthstone|StarCraft|Call of Duty|Heroes of the Storm)/i.test(n))).catch(() => []),
  ]);
  const seen = new Set();
  const games = parts.flat().filter((g) => (seen.has(g.id) ? false : (seen.add(g.id), true)));
  for (const g of games) {
    if (!g.coverUrl && g.launch.type === "path" && exists(g.launch.value)) {
      try { const img = await app.getFileIcon(g.launch.value, { size: "large" }); if (!img.isEmpty()) g.iconData = img.toDataURL(); } catch { /* simge yok */ }
    }
  }
  return games.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

module.exports = { run, stats, wifi, listApps, refreshApps, listGames, exists, safeDir, readJson };
