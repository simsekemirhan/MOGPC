"use strict";
const { app, BrowserWindow, ipcMain, screen, shell, safeStorage, dialog, desktopCapturer, globalShortcut, net } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { spawn, execFile } = require("child_process");
const sys = require("./system.cjs");

const SAFE = process.argv.includes("--safe-mode");
const DEV = !app.isPackaged;
const LOG_DIR = () => path.join(app.getPath("userData"), "logs");
const log = (msg) => {
  try { fs.mkdirSync(LOG_DIR(), { recursive: true }); fs.appendFileSync(path.join(LOG_DIR(), "mog.log"), `[${new Date().toISOString()}] ${msg}\n`); } catch { /* yoksay */ }
};

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { /* zaten çalışıyor */ });
app.disableHardwareAcceleration && process.env.MOG_NO_GPU && app.disableHardwareAcceleration();

/* ---------------- Çökme sayacı + bağımsız kurtarma ---------------- */
function crashRecord() {
  const f = path.join(app.getPath("userData"), "crashes.json");
  let list = []; try { list = JSON.parse(fs.readFileSync(f, "utf8")); } catch { /* yok */ }
  list = list.filter((t) => Date.now() - t < 120000); list.push(Date.now());
  try { fs.writeFileSync(f, JSON.stringify(list)); } catch { /* yoksay */ }
  return list.length;
}
async function emergencyRestore(reason) {
  log("ACİL KURTARMA: " + reason);
  try { await helper.call("restoreShell", {}, 4000); } catch { /* yoksay */ }
  helper.stop();
}
process.on("uncaughtException", (e) => {
  log("uncaughtException: " + (e.stack || e));
  if (crashRecord() >= 3) emergencyRestore("tekrarlayan çökme").then(() => { app.relaunch({ args: ["--safe-mode"] }); app.exit(0); });
});
process.on("unhandledRejection", (e) => log("unhandledRejection: " + (e && e.stack || e)));

/* ---------------- Yerel yardımcı (C#) ---------------- */
const helper = {
  proc: null, seq: 1, pending: new Map(), buf: "", handlers: new Map(),
  async start() {
    if (process.platform !== "win32" || this.proc) return;
    const exe = await ensureHelperExe();
    if (!exe) { log("Yardımcı (MogHelper.exe) bulunamadı/derlenemedi; yerel Windows özellikleri sınırlı."); return; }
    this.proc = spawn(exe, ["--parent", String(process.pid)], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        try {
          const m = JSON.parse(line);
          if (m.event) this.handlers.get(m.event)?.(m.data);
          else { const p = this.pending.get(m.id); if (p) { this.pending.delete(m.id); m.ok ? p.res(m.data) : p.rej(new Error(m.error || "Yardımcı hatası")); } }
        } catch (e) { log("helper çıktı hatası: " + line.slice(0, 200)); }
      }
    });
    this.proc.stderr.on("data", (d) => log("helper: " + String(d).slice(0, 400)));
    this.proc.on("exit", (c) => { log("helper çıktı: " + c); this.proc = null; this.pending.forEach((p) => p.rej(new Error("Yardımcı sonlandı"))); this.pending.clear(); });
  },
  call(cmd, args = {}, timeout = 6000) {
    return new Promise((res, rej) => {
      if (!this.proc) return rej(new Error("Windows yardımcısı çalışmıyor"));
      const id = this.seq++;
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error("Yardımcı zaman aşımı: " + cmd)); }, timeout);
      this.pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
      this.proc.stdin.write(JSON.stringify({ id, cmd, ...args }) + "\n");
    });
  },
  on(ev, fn) { this.handlers.set(ev, fn); },
  stop() { try { this.proc?.stdin.end(); this.proc?.kill(); } catch { /* yoksay */ } this.proc = null; },
};

async function ensureHelperExe() {
  const packaged = path.join(process.resourcesPath || "", "native", "MogHelper.exe");
  if (sys.exists(packaged)) return packaged;
  const out = path.join(app.getPath("userData"), "MogHelper.exe");
  const src = path.join(__dirname, "..", "native", "MogHelper.cs");
  if (sys.exists(out) && (!sys.exists(src) || fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs)) return out;
  const csc = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
  if (!sys.exists(csc) || !sys.exists(src)) return null;
  await new Promise((r) => execFile(csc, ["/nologo", "/optimize+", "/target:exe", "/platform:x64", "/r:System.Web.Extensions.dll", "/r:System.Windows.Forms.dll", `/out:${out}`, src], { windowsHide: true }, (e, so, se) => { if (e) log("csc hata: " + so + se); r(); }));
  return sys.exists(out) ? out : null;
}

/* ---------------- Yapılandırma (renderer'dan) ---------------- */
const cfg = { gameMode: true, customAltTab: true, taskbarPosition: "bottom" };

/* ---------------- Pencereler ---------------- */
const sets = new Map(); // displayId -> { desktop, topbar, taskbar }
const distFile = path.join(__dirname, "..", "dist", "index.html");
const kOf = (d) => Math.max(0.55, Math.min(3.2, Math.min(d.bounds.width / 1672, d.bounds.height / 941)));
const barH = (d) => Math.ceil(58 * kOf(d) * 1.15);
const taskH = (d) => Math.ceil(380 * kOf(d) * 1.15);

function mk(role, d, opts = {}) {
  const w = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    frame: false, transparent: role !== "desktop" && role !== "all", resizable: false, movable: false, minimizable: false, maximizable: false,
    skipTaskbar: role !== "all", hasShadow: false, show: false, thickFrame: false, backgroundColor: role === "desktop" || role === "all" ? "#05060f" : "#00000000",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: true, spellcheck: false },
    ...opts,
  });
  w.setMenuBarVisibility(false);
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.webContents.on("render-process-gone", (_e, det) => { log(`${role} renderer gitti: ${det.reason}`); if (crashRecord() >= 3) emergencyRestore("renderer çökmesi").then(() => { app.relaunch({ args: ["--safe-mode"] }); app.exit(0); }); else if (!w.isDestroyed()) w.reload(); });
  w.on("unresponsive", () => { log(role + " yanıt vermiyor"); setTimeout(() => !w.isDestroyed() && w.reload(), 8000); });
  const q = { role, m: String(d.id) };
  if (DEV && process.env.MOG_DEV_URL) w.loadURL(`${process.env.MOG_DEV_URL}?role=${role}&m=${d.id}`);
  else w.loadFile(distFile, { query: q });
  return w;
}

function layout(d, s, expanded) {
  const b = d.bounds;
  if (s.topbar && !s.topbar.isDestroyed()) s.topbar.setBounds(expanded ? b : { x: b.x, y: b.y, width: b.width, height: barH(d) });
  if (s.taskbar && !s.taskbar.isDestroyed()) {
    const top = cfg.taskbarPosition === "top";
    const h = taskH(d);
    s.taskbar.setBounds({ x: b.x, y: top ? b.y + barH(d) : b.y + b.height - h, width: b.width, height: h });
  }
}

async function buildWindows() {
  for (const s of sets.values()) Object.values(s).forEach((w) => w && !w.isDestroyed() && w.destroy());
  sets.clear();
  const displays = screen.getAllDisplays();
  if (SAFE) {
    const d = screen.getPrimaryDisplay();
    const w = mk("all", d, { frame: true, transparent: false, skipTaskbar: false, resizable: true, movable: true, minimizable: true, maximizable: true, x: d.workArea.x, y: d.workArea.y, width: d.workArea.width, height: d.workArea.height });
    w.once("ready-to-show", () => w.show());
    sets.set(d.id, { all: w });
    return;
  }
  let pending = 0;
  const done = () => { if (--pending === 0) afterReady(); };
  for (const d of displays) {
    const s = { desktop: mk("desktop", d), topbar: mk("topbar", d, { focusable: true }), taskbar: mk("taskbar", d, { focusable: true }) };
    sets.set(d.id, s);
    for (const w of Object.values(s)) { pending++; w.webContents.once("did-finish-load", done); }
    s.topbar.setAlwaysOnTop(true, "screen-saver");
    s.taskbar.setAlwaysOnTop(true, "screen-saver");
    s.topbar.setIgnoreMouseEvents(true, { forward: true });
    s.taskbar.setIgnoreMouseEvents(true, { forward: true });
    layout(d, s, false);
  }
}

let shellHidden = false;
async function afterReady() {
  // Arayüz tamamen yüklenmeden klasik görünümü GİZLEME.
  for (const [id, s] of sets) {
    const d = screen.getAllDisplays().find((x) => x.id === id);
    if (!d || !s.desktop) continue;
    s.desktop.show();
    const r = screen.dipToScreenRect(null, d.bounds);
    try { await helper.call("attachDesktop", { hwnd: hwndOf(s.desktop), x: r.x, y: r.y, w: r.width, h: r.height }); } catch (e) { log("attachDesktop: " + e.message); s.desktop.setBounds(d.bounds); }
    s.topbar.showInactive(); s.taskbar.showInactive();
  }
  try { await helper.call("hideShell", {}); shellHidden = true; } catch (e) { log("hideShell: " + e.message); }
}
const hwndOf = (w) => w.getNativeWindowHandle().readUInt32LE(0);
const sendAll = (ch, p) => { for (const s of sets.values()) for (const w of Object.values(s)) if (w && !w.isDestroyed()) w.webContents.send(ch, p); };
const setOf = (wc) => { for (const s of sets.values()) for (const w of Object.values(s)) if (w && w.webContents === wc) return s; return null; };
const dispOf = (wc) => { for (const [id, s] of sets) for (const w of Object.values(s)) if (w && w.webContents === wc) return screen.getAllDisplays().find((d) => d.id === id); return null; };

let rebuildT;
function scheduleRebuild() { clearTimeout(rebuildT); rebuildT = setTimeout(async () => { log("Monitör değişti, düzen yeniden kuruluyor"); await buildWindows(); sendAll("monitors:changed"); }, 900); }

/* ---------------- IPC ---------------- */
const roots = () => {
  const g = (n) => { try { return app.getPath(n); } catch { return null; } };
  const r = [["Masaüstü", g("desktop")], ["İndirilenler", g("downloads")], ["Belgeler", g("documents")], ["Resimler", g("pictures")], ["Videolar", g("videos")], ["Müzik", g("music")]].filter(([, p]) => p && sys.exists(p));
  const proj = path.join(g("documents") || "", "Projeler");
  if (sys.exists(proj)) r.splice(3, 0, ["Projeler", proj]);
  return r.map(([name, p]) => ({ name, path: p }));
};
const inRoots = (p) => { const n = path.resolve(p).toLowerCase(); return roots().some((r) => { const rr = r.path.toLowerCase(); return n === rr || n.startsWith(rr + path.sep); }); };
const guard = (...ps) => { for (const p of ps) if (typeof p !== "string" || !inRoots(p)) throw new Error("Bu konum MOG'un izinli klasörlerinin dışında: " + p); };
const ok = (x = {}) => ({ ok: true, ...x });
const fail = (e) => ({ ok: false, error: e && e.message ? e.message : String(e) });
const iconCache = new Map();
async function iconFor(p, ext) {
  const k = /^(exe|lnk|ico|msi)$/i.test(ext) ? p : "." + ext;
  if (iconCache.has(k)) return iconCache.get(k);
  let v; try { const img = await app.getFileIcon(p, { size: "normal" }); if (!img.isEmpty()) v = img.toDataURL(); } catch { /* yok */ }
  iconCache.set(k, v); return v;
}
async function entryOf(p, dirent) {
  const st = await fs.promises.stat(p).catch(() => null);
  if (!st) return null;
  const isDir = st.isDirectory();
  const e = { name: path.basename(p), path: p, isDir, size: isDir ? 0 : st.size, mtime: st.mtimeMs, ext: isDir ? "" : path.extname(p).slice(1).toLowerCase() };
  if (isDir) e.children = sys.safeDir(p).slice(0, 60).map((c) => c.name);
  else if (!/^(jpe?g|png|gif|webp|bmp|svg|avif)$/.test(e.ext)) e.icon = await iconFor(p, e.ext);
  void dirent; return e;
}
const uniqueIn = (dir, name) => {
  if (!sys.exists(path.join(dir, name))) return name;
  const ext = path.extname(name), stem = path.basename(name, ext);
  for (let i = 2; i < 999; i++) { const c = `${stem} (${i})${ext}`; if (!sys.exists(path.join(dir, c))) return c; }
  return `${stem}-${Date.now()}${ext}`;
};

const ALLOWED_SCHEMES = /^(steam|com\.epicgames\.launcher|uplay|battlenet|ms-settings|ms-screenclip|ms-windows-store|shell|winkey|xbox|origin2|eadesktop|riotclient|https?):/i;

let thumbs = new Map();
async function listWins() {
  const own = new Set(); for (const s of sets.values()) for (const w of Object.values(s)) if (w && !w.isDestroyed()) own.add(hwndOf(w));
  const wins = await helper.call("windows", {});
  const apps = (await sys.listApps()) || [];
  const byExe = new Map(apps.filter((a) => a.launch.type === "path").map((a) => [a.launch.value.toLowerCase(), a]));
  return wins.filter((w) => !own.has(w.hwnd)).map((w) => {
    const a = byExe.get((w.exe || "").toLowerCase());
    const base = path.basename(w.exe || "", ".exe");
    return { id: String(w.hwnd), hwnd: w.hwnd, title: w.title, appName: a?.name ?? (base.charAt(0).toUpperCase() + base.slice(1)), appId: a?.id ?? (w.exe || base).toLowerCase(), minimized: w.minimized, focused: w.focused, elevated: w.elevated, thumb: thumbs.get(w.hwnd) };
  });
}

function registerIpc() {
  ipcMain.on("sys:version", (e) => { e.returnValue = app.getVersion(); });
  ipcMain.handle("sys:monitors", () => screen.getAllDisplays().map((d, i) => ({ id: String(d.id), index: i + 1, label: `Monitör ${i + 1}`, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor), scale: d.scaleFactor, primary: d.id === screen.getPrimaryDisplay().id, x: d.bounds.x, y: d.bounds.y })));
  ipcMain.handle("sys:stats", () => sys.stats());
  ipcMain.handle("sys:status", async () => {
    const [wifi, vol, bat] = await Promise.all([sys.wifi(), helper.call("volGet").catch(() => null), helper.call("battery").catch(() => null)]);
    return { wifi, bluetooth: null, volume: vol?.volume ?? 0, muted: vol?.muted ?? false, outputDevice: vol?.device ?? "", outputDevices: vol?.devices ?? [], battery: bat?.has ? { level: bat.level, charging: bat.charging } : null, dnd: false };
  });
  ipcMain.handle("audio:setVolume", async (_e, v) => { try { await helper.call("volSet", { v }); return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("audio:setMuted", async (_e, m) => { try { await helper.call("muteSet", { m }); return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("audio:setDevice", async () => fail("Windows çıkış aygıtının uygulamalar tarafından değiştirilmesine izin vermez; Windows ses ayarları açılıyor."));
  ipcMain.handle("sys:toggleRadio", async () => fail("Windows, Wi-Fi/Bluetooth radyolarını masaüstü uygulamalarının doğrudan açıp kapatmasına izin vermez; ilgili Windows ayarı açılıyor."));
  ipcMain.handle("sys:setDnd", async () => fail("Rahatsız Etme modu Windows tarafından API ile açılamıyor; Windows bildirim ayarını kullan."));
  ipcMain.handle("shell:openSettings", async (_e, uri) => {
    try {
      if (uri === "winkey:") { await helper.call("winKey"); return ok(); }
      if (uri === "shell:RecycleBinFolder") { spawn("explorer.exe", ["shell:RecycleBinFolder"], { detached: true, stdio: "ignore" }).unref(); return ok(); }
      if (!ALLOWED_SCHEMES.test(uri)) throw new Error("İzin verilmeyen bağlantı türü");
      await shell.openExternal(uri); return ok();
    } catch (e) { return fail(e); }
  });
  ipcMain.handle("apps:list", () => sys.listApps());
  ipcMain.handle("games:list", () => sys.listGames());
  ipcMain.handle("launch", async (_e, spec, opts) => {
    try {
      const before = opts?.monitor ? new Set((await helper.call("windows", {}).catch(() => [])).map((w) => w.hwnd)) : null;
      if (spec.type === "path") {
        if (!sys.exists(spec.value) && !/^[\w.-]+\.exe$/i.test(spec.value)) throw new Error(`Dosya bulunamadı: ${spec.value}. Program kaldırılmış veya taşınmış olabilir.`);
        if (/\.(lnk|url|bat|cmd)$/i.test(spec.value) && !spec.args) { const err = await shell.openPath(spec.value); if (err) throw new Error(err); }
        else await new Promise((res, rej) => { const c = spawn(spec.value, spec.args ? spec.args.match(/(?:[^\s"]+|"[^"]*")+/g).map((x) => x.replace(/^"|"$/g, "")) : [], { detached: true, stdio: "ignore", cwd: path.dirname(spec.value) === "." ? undefined : path.dirname(spec.value) }); c.once("error", (er) => rej(er.code === "EACCES" || er.code === "EPERM" ? new Error("Bu program yönetici yetkisi gerektiriyor; MOG yetki yükseltemez. Programı Windows'tan yönetici olarak başlat.") : er.code === "ENOENT" ? new Error("Program dosyası bulunamadı: " + spec.value) : er)); c.once("spawn", () => { c.unref(); res(); }); });
      } else if (spec.type === "aumid") spawn("explorer.exe", [`shell:AppsFolder\\${spec.value}`], { detached: true, stdio: "ignore" }).unref();
      else if (spec.type === "uri") { if (!ALLOWED_SCHEMES.test(spec.value)) throw new Error("İzin verilmeyen bağlantı türü"); await shell.openExternal(spec.value); }
      else throw new Error("Bilinmeyen başlatma türü");
      if (before) moveNewWindow(before, opts.monitor);
      return ok();
    } catch (e) { log("launch hata: " + e.message); return fail(e); }
  });
  ipcMain.handle("win:list", async () => { try { return await listWins(); } catch { return []; } });
  ipcMain.handle("win:thumbs", async () => {
    try {
      const src = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: 320, height: 200 } });
      const m = new Map(); for (const s of src) { const h = Number(s.id.split(":")[1]); if (!s.thumbnail.isEmpty()) m.set(h, s.thumbnail.toDataURL()); }
      thumbs = m; sendAll("win:changed");
    } catch (e) { log("thumbs: " + e.message); }
    return ok();
  });
  ipcMain.handle("win:action", async (_e, id, action) => {
    try { await helper.call("winAction", { hwnd: Number(id), action }); setTimeout(() => sendAll("win:changed"), 250); return ok(); }
    catch (e) { return fail(/erişim|access|denied/i.test(e.message) ? "Bu pencere farklı bir yetki düzeyinde (ör. Görev Yöneticisi, yönetici olarak çalışıyor). Windows güvenliği nedeniyle MOG bu pencereyi yönetemez." : e); }
  });
  ipcMain.handle("win:moveToMonitor", async (_e, id, idx) => {
    const d = screen.getAllDisplays()[idx - 1]; if (!d) return fail("Monitör bulunamadı");
    const r = screen.dipToScreenRect(null, d.workArea);
    try { await helper.call("moveWin", { hwnd: Number(id), x: r.x + 40, y: r.y + 40, w: Math.round(r.width * 0.8), h: Math.round(r.height * 0.8) }); return ok(); } catch (e) { return fail(e); }
  });
  ipcMain.handle("media:state", async () => { try { return await helper.call("nowPlaying"); } catch { return { title: "Medya oynatılmıyor", playing: false }; } });
  ipcMain.handle("media:command", async (_e, c) => { try { await helper.call("mediaKey", { cmd: c }); return ok(); } catch (e) { return fail(e); } });

  /* Dosya işlemleri (yalnızca izinli klasörler) */
  ipcMain.handle("fs:roots", () => roots());
  ipcMain.handle("fs:list", async (_e, dir) => { guard(dir); const items = await fs.promises.readdir(dir, { withFileTypes: true }); const out = []; for (const it of items.slice(0, 600)) { if (/^(desktop\.ini|thumbs\.db)$/i.test(it.name)) continue; const e = await entryOf(path.join(dir, it.name)); if (e) out.push(e); } return out; });
  ipcMain.handle("fs:recent", async (_e, limit = 40) => {
    const all = [];
    for (const r of roots()) for (const it of sys.safeDir(r.path)) { if (/^(desktop\.ini|thumbs\.db)$/i.test(it.name)) continue; try { const p = path.join(r.path, it.name); const st = fs.statSync(p); all.push({ p, m: st.mtimeMs }); } catch { /* yoksay */ } }
    all.sort((a, b) => b.m - a.m);
    const out = []; for (const a of all.slice(0, limit)) { const e = await entryOf(a.p); if (e) out.push(e); } return out;
  });
  ipcMain.handle("fs:mkdir", async (_e, dir, name = "Yeni klasör") => { try { guard(dir); const n = uniqueIn(dir, name); await fs.promises.mkdir(path.join(dir, n)); return ok({ path: path.join(dir, n) }); } catch (e) { return fail(e); } });
  ipcMain.handle("fs:newFile", async (_e, dir, name = "Yeni Metin Belgesi.txt") => { try { guard(dir); const n = uniqueIn(dir, name); await fs.promises.writeFile(path.join(dir, n), "", { flag: "wx" }); return ok({ path: path.join(dir, n) }); } catch (e) { return fail(e); } });
  ipcMain.handle("fs:rename", async (_e, p, name) => { try { guard(p); if (/[\\/:*?"<>|]/.test(name)) throw new Error("Geçersiz dosya adı."); const np = path.join(path.dirname(p), name); if (sys.exists(np) && np.toLowerCase() !== p.toLowerCase()) throw new Error("Bu adda bir öğe zaten var."); await fs.promises.rename(p, np); return ok({ path: np }); } catch (e) { return fail(e); } });
  ipcMain.handle("fs:trash", async (_e, ps) => { try { for (const p of ps) { guard(p); await shell.trashItem(p); } return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("fs:copy", async (_e, ps, dest) => { try { guard(dest, ...ps); const out = []; for (const p of ps) { const n = uniqueIn(dest, path.basename(p)); await fs.promises.cp(p, path.join(dest, n), { recursive: true, errorOnExist: true }); out.push(path.join(dest, n)); } return ok({ paths: out }); } catch (e) { return fail(e); } });
  ipcMain.handle("fs:move", async (_e, ps, dest) => {
    try {
      guard(dest, ...ps); const out = [];
      for (const p of ps) {
        if (path.dirname(p) === dest) continue;
        if (dest.toLowerCase().startsWith(p.toLowerCase() + path.sep)) throw new Error("Klasör kendi içine taşınamaz.");
        const n = uniqueIn(dest, path.basename(p)); const np = path.join(dest, n);
        try { await fs.promises.rename(p, np); } catch (er) { if (er.code === "EXDEV") { await fs.promises.cp(p, np, { recursive: true }); await fs.promises.rm(p, { recursive: true }); } else throw er; }
        out.push(np);
      }
      return ok({ paths: out });
    } catch (e) { return fail(e); }
  });
  ipcMain.handle("fs:readText", async (_e, p) => { try { guard(p); const st = await fs.promises.stat(p); if (st.size > 400000) throw new Error("Dosya çok büyük (400 KB üstü)."); const b = await fs.promises.readFile(p); if (b.subarray(0, 4000).includes(0)) throw new Error("İkili dosya; metin olarak okunamaz."); return { ok: true, text: b.toString("utf8") }; } catch (e) { return fail(e); } });
  ipcMain.handle("fs:open", async (_e, p) => { try { guard(p); const err = await shell.openPath(p); return err ? fail(err) : ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("fs:reveal", async (_e, p) => { try { guard(p); shell.showItemInFolder(p); return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("shell:openRecycleBin", async () => { spawn("explorer.exe", ["shell:RecycleBinFolder"], { detached: true, stdio: "ignore" }).unref(); return ok(); });

  /* Gemini anahtarı: DPAPI (safeStorage) ile şifreli */
  const keyFile = () => path.join(app.getPath("userData"), "gemini.key");
  const readKey = () => { try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { return ""; } };
  ipcMain.handle("key:status", () => { const k = readKey(); return { hasKey: !!k, preview: k ? `${k.slice(0, 4)}••••${k.slice(-3)}` : "" }; });
  ipcMain.handle("key:set", (_e, k) => { try { if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows DPAPI şifrelemesi kullanılamıyor; anahtar güvenli saklanamadı."); fs.writeFileSync(keyFile(), safeStorage.encryptString(String(k).trim())); return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("key:delete", () => { try { fs.rmSync(keyFile(), { force: true }); return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("gemini:request", async (_e, p, method, body, override) => {
    const key = override || readKey();
    if (!key) return { status: 0, json: null, networkError: "API anahtarı kayıtlı değil." };
    if (!/^(models|interactions)/.test(p)) return { status: 0, json: null, networkError: "İzin verilmeyen Gemini uç noktası." };
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 90000);
    try {
      const r = await net.fetch(`https://generativelanguage.googleapis.com/v1beta/${p}`, { method, headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: ac.signal });
      return { status: r.status, json: await r.json().catch(() => null) };
    } catch (e) { return { status: 0, json: null, networkError: e.name === "AbortError" ? "İstek zaman aşımına uğradı." : e.message }; } finally { clearTimeout(t); }
  });

  ipcMain.handle("sys:autostart", (_e, v) => { if (typeof v === "boolean") app.setLoginItemSettings({ openAtLogin: v, args: [] }); return app.getLoginItemSettings().openAtLogin; });
  ipcMain.handle("sys:gameMode", (_e, v) => { cfg.gameMode = !!v; });
  ipcMain.handle("sys:config", (_e, c) => { Object.assign(cfg, c); helper.call("altTab", { enabled: !!cfg.customAltTab && !SAFE }).catch(() => {}); for (const [id, s] of sets) { const d = screen.getAllDisplays().find((x) => x.id === id); if (d) layout(d, s, false); } return ok(); });
  ipcMain.handle("desktop:restoreClassic", async () => { await emergencyRestore("kullanıcı isteği"); setTimeout(() => app.exit(0), 300); return ok(); });
  ipcMain.handle("desktop:safeMode", async () => { await emergencyRestore("güvenli mod"); app.relaunch({ args: ["--safe-mode"] }); setTimeout(() => app.exit(0), 300); return ok(); });
  ipcMain.handle("dialog:pickImage", async () => {
    const r = await dialog.showOpenDialog({ properties: ["openFile"], filters: [{ name: "Görseller", extensions: ["jpg", "jpeg", "png", "webp", "bmp", "avif"] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const dir = path.join(app.getPath("userData"), "wallpapers"); fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, `${Date.now()}${path.extname(r.filePaths[0])}`); fs.copyFileSync(r.filePaths[0], dest);
    return "file:///" + encodeURI(dest.replace(/\\/g, "/"));
  });
  ipcMain.handle("log:write", (_e, m) => { log(String(m).slice(0, 4000)); return ok(); });
  ipcMain.handle("log:read", () => { try { return fs.readFileSync(path.join(LOG_DIR(), "mog.log"), "utf8").slice(-20000); } catch { return ""; } });
  ipcMain.handle("log:open", async () => { try { fs.mkdirSync(LOG_DIR(), { recursive: true }); await shell.openPath(LOG_DIR()); return ok(); } catch (e) { return fail(e); } });
  ipcMain.handle("update:check", async () => {
    try { const { autoUpdater } = require("electron-updater"); const r = await autoUpdater.checkForUpdates(); return { ok: true, message: r?.updateInfo?.version && r.updateInfo.version !== app.getVersion() ? `Yeni sürüm bulundu: ${r.updateInfo.version} (arka planda indiriliyor)` : "MOG güncel." }; }
    catch (e) { return { ok: false, message: "Güncelleme denetlenemedi: " + e.message }; }
  });
  ipcMain.handle("bar:ignore", (e, ignore) => { const w = BrowserWindow.fromWebContents(e.sender); w?.setIgnoreMouseEvents(!!ignore, { forward: true }); });
  ipcMain.handle("bar:expand", (e, expanded) => {
    const d = dispOf(e.sender), s = setOf(e.sender); if (!d || !s) return;
    layout(d, s, !!expanded);
    if (expanded) s.topbar.focus();
  });
}

async function moveNewWindow(before, monitor) {
  const d = screen.getAllDisplays()[monitor - 1]; if (!d) return;
  const r = screen.dipToScreenRect(null, d.workArea);
  for (let i = 0; i < 20; i++) {
    await new Promise((r2) => setTimeout(r2, 500));
    const now = await helper.call("windows", {}).catch(() => []);
    const w = now.find((x) => !before.has(x.hwnd));
    if (w) { await helper.call("moveWin", { hwnd: w.hwnd, x: r.x + 40, y: r.y + 40, w: Math.round(r.width * 0.8), h: Math.round(r.height * 0.8) }).catch(() => {}); return; }
  }
}

/* ---------------- Oyun modu: tam ekran uygulamada çubukları gizle ---------------- */
let gameTimer, gameActive = false;
function startGameWatch() {
  gameTimer = setInterval(async () => {
    if (!cfg.gameMode || !helper.proc) { if (gameActive) { gameActive = false; showBars(true); } return; }
    try {
      const own = []; for (const s of sets.values()) for (const w of Object.values(s)) if (w && !w.isDestroyed()) own.push(hwndOf(w));
      const r = await helper.call("fullscreen", { own }, 2500);
      if (r.fullscreen !== gameActive) { gameActive = r.fullscreen; showBars(!gameActive); sendAll("game:active", gameActive); }
    } catch { /* yoksay */ }
  }, 2000);
}
function showBars(show) { for (const s of sets.values()) for (const w of [s.topbar, s.taskbar]) if (w && !w.isDestroyed()) show ? w.showInactive() : w.hide(); }

/* ---------------- Başlangıç ---------------- */
app.whenReady().then(async () => {
  log(`MOG ${app.getVersion()} başlıyor (güvenli mod: ${SAFE})`);
  registerIpc();
  if (!SAFE) await helper.start();
  helper.on("alttab", (d) => {
    if (!cfg.customAltTab) return;
    const cur = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const w = sets.get(cur.id)?.topbar; if (!w) return;
    if (d.type === "open") { w.webContents.send("switcher:open"); w.webContents.executeJavaScript("0"); }
    else if (d.type === "next") w.webContents.send("switcher:next", d.dir || 1);
    else if (d.type === "commit") w.webContents.send("switcher:commit");
  });
  await buildWindows();
  if (SAFE) log("Güvenli mod: kabuk gizlenmedi.");
  else { helper.call("altTab", { enabled: true }).catch(() => {}); startGameWatch(); }
  screen.on("display-added", scheduleRebuild); screen.on("display-removed", scheduleRebuild); screen.on("display-metrics-changed", scheduleRebuild);
  // Acil durum kısayolu: klasik masaüstünü geri getir
  globalShortcut.register("Control+Alt+Shift+Escape", async () => { await emergencyRestore("acil durum kısayolu"); app.exit(0); });
  // Dosya değişiklik takibi (yoklama yok)
  let ft; const fire = () => { clearTimeout(ft); ft = setTimeout(() => sendAll("fs:changed"), 300); };
  for (const r of roots()) { try { fs.watch(r.path, { persistent: false }, fire); } catch { /* izlenemiyor */ } }
  setTimeout(() => sys.refreshApps(), 4000);
  try { if (app.isPackaged && !SAFE) require("electron-updater").autoUpdater.checkForUpdatesAndNotify().catch((e) => log("güncelleme: " + e.message)); } catch { /* updater yok */ }
});

app.on("before-quit", () => { if (shellHidden) { helper.call("restoreShell", {}, 2000).catch(() => {}); } });
app.on("will-quit", () => { globalShortcut.unregisterAll(); clearInterval(gameTimer); setTimeout(() => helper.stop(), 500); });
app.on("window-all-closed", () => { /* arka planda çalışmaya devam */ });
void os;
