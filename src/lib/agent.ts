import { useSyncExternalStore } from "react";
import { bridge } from "./bridge";
import { classify, buildProjects, isSensitive, redactSecrets, KIND_LABEL } from "./classify";
import { dedupeApps, sources } from "./data";
import { classifyError, generateWithFallback, GeminiError, listModels, pickDefaultModel, type GeminiErrorKind } from "./gemini";
import { addHistory, getSettings, markUndone, patchMonitor, patchSettings, pushNotice, recordLaunch } from "./store";
import type { AppItem, GameItem, HistoryEntry, LaunchSpec, UndoOp } from "./types";

/* ------------------------------------------------------------------ */
/*  Uygulama / oyun başlatma (arayüz ve yapay zekâ ortak kullanır)     */
/* ------------------------------------------------------------------ */
export async function launchSpec(name: string, spec: LaunchSpec, monitor?: number) {
  const r = await bridge.launch(spec, monitor ? { monitor } : undefined);
  if (!r.ok) {
    pushNotice({ level: "error", title: `${name} başlatılamadı`, body: r.error ?? "Bilinmeyen hata" });
    addHistory({ title: `${name} başlatılamadı: ${r.error ?? ""}`.slice(0, 120), kind: "error" });
  }
  return r;
}
export const launchApp = async (a: AppItem, monitor?: number) => {
  const r = await launchSpec(a.name, a.launch, monitor);
  if (r.ok) recordLaunch(a.id);
  return r;
};
export const launchGame = (g: GameItem) => launchSpec(g.name, g.launch);

/* ------------------------------------------------------------------ */
/*  Durum                                                              */
/* ------------------------------------------------------------------ */
export interface Card {
  id: string;
  title: string;
  status: "running" | "done" | "error" | "pending";
  detail?: string;
  chips?: string[];
  historyIds?: string[];
  folder?: string;
}
export interface Msg {
  id: string;
  role: "user" | "ai" | "sys";
  text: string;
  time: number;
  cards?: Card[];
  error?: { kind: GeminiErrorKind; message: string };
  meta?: string;
}
export interface Pending {
  id: string;
  tool: string;
  args: any;
  title: string;
  detail: string;
}
interface AgentState {
  messages: Msg[];
  pending: Pending[];
  busy: boolean;
  prevId?: string;
}
let state: AgentState = { messages: [], pending: [], busy: false };
const subs = new Set<() => void>();
const set = (p: Partial<AgentState>) => {
  state = { ...state, ...p };
  subs.forEach((s) => s());
};
export function useAgent() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => state,
  );
}
const uid = () => crypto.randomUUID();
const patchMsg = (id: string, fn: (m: Msg) => Msg) => set({ messages: state.messages.map((m) => (m.id === id ? fn(m) : m)) });

/* ------------------------------------------------------------------ */
/*  Güvenli yerel araçlar                                              */
/* ------------------------------------------------------------------ */
const HIGH_RISK = new Set(["rename", "move_files", "delete_files"]);

interface ToolResult {
  ok: boolean;
  summary: string;
  data?: unknown;
  undo?: UndoOp | null;
  kind?: HistoryEntry["kind"];
  chips?: string[];
  folder?: string;
}

async function allowedRoots() {
  const r = await bridge.fs.roots();
  return [...r.map((x) => x.path), ...getSettings().extraRoots];
}
async function guard(path: string): Promise<string | null> {
  if (typeof path !== "string" || !path) return "Yol belirtilmedi.";
  if (/(^|[\\/])\.\.([\\/]|$)/.test(path)) return "Üst dizine çıkan yollar engellendi.";
  const roots = await allowedRoots();
  const p = path.toLowerCase();
  if (!roots.some((r) => p === r.toLowerCase() || p.startsWith(r.toLowerCase() + "\\"))) {
    return `Bu yol izinli klasörlerin dışında: ${path}`;
  }
  return null;
}
const leaf = (p: string) => p.slice(p.lastIndexOf("\\") + 1);
const parent = (p: string) => p.slice(0, p.lastIndexOf("\\"));

async function resolveDir(path: string): Promise<string> {
  // Model "Masaüstü", "İndirilenler" gibi kısa adlar verebilir.
  const roots = await bridge.fs.roots();
  const hit = roots.find((r) => r.name.toLowerCase() === path.trim().toLowerCase());
  return hit ? hit.path : path;
}

async function walk(depth: number, limit: number) {
  const roots = await bridge.fs.roots();
  const out: { path: string; name: string; isDir: boolean; size: number; mtime: number; ext: string }[] = [];
  let frontier = roots.map((r) => r.path);
  for (let d = 0; d <= depth && frontier.length && out.length < limit; d++) {
    const next: string[] = [];
    for (const dir of frontier) {
      const items = await bridge.fs.list(dir).catch(() => []);
      for (const it of items) {
        out.push(it);
        if (it.isDir) next.push(it.path);
      }
    }
    frontier = next;
  }
  return out.slice(0, limit);
}

function findApp(name: string): AppItem | undefined {
  const apps = dedupeApps(sources.apps.get() ?? []);
  const n = name.toLowerCase();
  return apps.find((a) => a.name.toLowerCase() === n) ?? apps.find((a) => a.name.toLowerCase().includes(n)) ?? apps.find((a) => n.includes(a.name.toLowerCase()));
}

async function runTool(tool: string, a: any): Promise<ToolResult> {
  const s = getSettings();
  switch (tool) {
    case "list_files": {
      const dir = await resolveDir(String(a.path ?? ""));
      const err = await guard(dir);
      if (err) return { ok: false, summary: err };
      const items = (await bridge.fs.list(dir)).map(classify).filter((i) => !(s.gemini.excludeSensitive && isSensitive(i.name)));
      return { ok: true, summary: `${items.length} öğe listelendi`, data: items.slice(0, 80).map((i) => ({ name: i.name, path: i.path, tür: KIND_LABEL[i.kind], boyut: i.size })) };
    }
    case "find_files": {
      const q = String(a.query ?? "").toLowerCase();
      const items = (await walk(2, 800)).map(classify).filter((i) => {
        if (s.gemini.excludeSensitive && isSensitive(i.name)) return false;
        const byName = !q || i.name.toLowerCase().includes(q);
        const byKind = !a.kind || i.kind === a.kind || i.ext === String(a.kind).toLowerCase();
        return byName && byKind;
      });
      return { ok: true, summary: `${items.length} eşleşme`, data: items.slice(0, 50).map((i) => ({ name: i.name, path: i.path, tür: KIND_LABEL[i.kind] })) };
    }
    case "classify_folder": {
      const dir = await resolveDir(String(a.path ?? ""));
      const err = await guard(dir);
      if (err) return { ok: false, summary: err };
      const items = (await bridge.fs.list(dir)).map(classify);
      const counts: Record<string, number> = {};
      items.forEach((i) => (counts[KIND_LABEL[i.kind]] = (counts[KIND_LABEL[i.kind]] ?? 0) + 1));
      const projects = buildProjects(items).map((g) => ({ proje: g.name, tür: g.type, öğeler: g.members.map((m) => m.name) }));
      return { ok: true, summary: "Klasör yerel olarak sınıflandırıldı", data: { counts, projects } };
    }
    case "analyze_file": {
      if (!s.gemini.shareContent) return { ok: false, summary: "Dosya içeriği paylaşımı ayarlardan kapalı; içerik okunmadı." };
      const err = await guard(String(a.path ?? ""));
      if (err) return { ok: false, summary: err };
      if (s.gemini.excludeSensitive && isSensitive(a.path)) return { ok: false, summary: "Hassas dosya olarak işaretlendi; içerik gönderilmedi." };
      const r = await bridge.fs.readText(a.path);
      if (!r.ok) return { ok: false, summary: r.error ?? "Dosya okunamadı." };
      const text = s.gemini.excludeSensitive ? redactSecrets(r.text ?? "") : r.text ?? "";
      return { ok: true, summary: `${leaf(a.path)} okundu`, data: { path: a.path, içerik: text.slice(0, 12000) } };
    }
    case "create_folder": {
      const dir = await resolveDir(String(a.parent ?? a.path ?? ""));
      const err = await guard(dir);
      if (err) return { ok: false, summary: err };
      const name = String(a.name ?? "Yeni klasör").replace(/[\\/:*?"<>|]/g, "_");
      const r = await bridge.fs.mkdir(dir, name);
      return r.ok
        ? { ok: true, summary: `“${leaf(r.path!)}” klasörü oluşturuldu`, undo: { type: "mkdir", path: r.path! }, kind: "folder", folder: r.path }
        : { ok: false, summary: r.error ?? "Klasör oluşturulamadı" };
    }
    case "rename": {
      const err = await guard(String(a.path ?? ""));
      if (err) return { ok: false, summary: err };
      const r = await bridge.fs.rename(a.path, String(a.newName));
      return r.ok
        ? { ok: true, summary: `“${leaf(a.path)}” yeniden adlandırıldı: ${a.newName}`, undo: { type: "rename", from: r.path!, to: a.path }, kind: "rename" }
        : { ok: false, summary: r.error ?? "Yeniden adlandırılamadı" };
    }
    case "move_files": {
      const paths: string[] = (a.paths ?? []).map(String);
      const dest = await resolveDir(String(a.dest ?? ""));
      for (const p of [...paths, dest]) {
        const err = await guard(p);
        if (err) return { ok: false, summary: err };
      }
      const r = await bridge.fs.move(paths, dest);
      if (!r.ok) return { ok: false, summary: r.error ?? "Taşıma başarısız" };
      const moves = (r.paths ?? []).map((to, i) => ({ from: paths[i], to }));
      return { ok: true, summary: `${moves.length} öğe “${leaf(dest)}” klasörüne taşındı`, undo: { type: "move", moves }, kind: "move", folder: dest };
    }
    case "delete_files": {
      const paths: string[] = (a.paths ?? []).map(String);
      for (const p of paths) {
        const err = await guard(p);
        if (err) return { ok: false, summary: err };
      }
      const r = await bridge.fs.trash(paths);
      return r.ok
        ? { ok: true, summary: `${paths.length} öğe Geri Dönüşüm Kutusu'na gönderildi`, kind: "delete", undo: paths.length === 1 && !bridge.native ? { type: "untrash", path: paths[0] } : null }
        : { ok: false, summary: r.error ?? "Silinemedi" };
    }
    case "group_virtual": {
      const name = String(a.name ?? "Grup");
      const paths: string[] = (a.paths ?? []).map(String);
      patchSettings((st) => ({ virtualGroups: { ...st.virtualGroups, [name]: [...new Set([...(st.virtualGroups[name] ?? []), ...paths])] } }));
      return { ok: true, summary: `${paths.length} öğe “${name}” sanal grubuna eklendi (dosyalar taşınmadı)`, kind: "group", chips: [name] };
    }
    case "open_app": {
      const app = findApp(String(a.name ?? ""));
      if (!app) return { ok: false, summary: `“${a.name}” adlı yüklü uygulama bulunamadı.` };
      const r = await launchApp(app, a.monitor ? Number(a.monitor) : undefined);
      return r.ok ? { ok: true, summary: `${app.name} açıldı${a.monitor ? ` (monitör ${a.monitor})` : ""}`, kind: "app" } : { ok: false, summary: `${app.name} açılamadı: ${r.error}` };
    }
    case "open_game": {
      const games = sources.games.get() ?? [];
      const g = games.find((x) => x.name.toLowerCase().includes(String(a.name ?? "").toLowerCase()));
      if (!g) return { ok: false, summary: `“${a.name}” oyunu bulunamadı.` };
      const r = await launchGame(g);
      return r.ok ? { ok: true, summary: `${g.name} başlatıldı`, kind: "app" } : { ok: false, summary: `${g.name} başlatılamadı: ${r.error}` };
    }
    case "move_app_to_monitor": {
      const app = findApp(String(a.name ?? ""));
      const mons = sources.monitors.get() ?? [];
      const mon = mons[Number(a.monitor) - 1];
      if (!app) return { ok: false, summary: `“${a.name}” bulunamadı.` };
      if (!mon) return { ok: false, summary: `Monitör ${a.monitor} bulunamadı (bağlı: ${mons.length}).` };
      const prefs = getSettings().monitors[mon.id];
      patchMonitor(mon.id, { appIds: [...new Set([...(prefs?.appIds ?? []), app.id])] });
      return { ok: true, summary: `${app.name}, ${mon.label} düzenine eklendi`, kind: "app" };
    }
    case "pin_app": {
      const app = findApp(String(a.name ?? ""));
      if (!app) return { ok: false, summary: `“${a.name}” bulunamadı.` };
      patchSettings((st) => ({ homePinned: [...new Set([...(st.homePinned.length ? st.homePinned : []), app.id])] }));
      return { ok: true, summary: `${app.name} sabitlendi`, kind: "app" };
    }
    default:
      return { ok: false, summary: `Bilinmeyen araç: ${tool}` };
  }
}

function describe(tool: string, a: any): { title: string; detail: string } {
  switch (tool) {
    case "rename": return { title: `“${leaf(a.path)}” dosyasını “${a.newName}” olarak yeniden adlandırmak istiyor musun?`, detail: a.path };
    case "move_files": return { title: `${(a.paths ?? []).length} öğeyi “${leaf(String(a.dest))}” klasörüne taşımak istiyor musun?`, detail: (a.paths ?? []).join("\n") + `\n→ ${a.dest}` };
    case "delete_files": return { title: `${(a.paths ?? []).length} öğeyi Geri Dönüşüm Kutusu'na göndermek istiyor musun?`, detail: (a.paths ?? []).join("\n") };
    default: return { title: tool, detail: JSON.stringify(a) };
  }
}

/* ------------------------------------------------------------------ */
/*  Sohbet döngüsü                                                      */
/* ------------------------------------------------------------------ */
async function systemPrompt() {
  const roots = await bridge.fs.roots();
  const apps = dedupeApps(sources.apps.get() ?? []).slice(0, 120).map((a) => a.name);
  const games = (sources.games.get() ?? []).map((g) => g.name);
  const mons = sources.monitors.get() ?? [];
  return `Sen MOG masaüstü sisteminin yerleşik asistanı Gemini'sin. Kullanıcıyla Türkçe konuş, kısa ve net ol.
Yalnızca aşağıdaki GÜVENLİ YEREL ARAÇLARI kullanabilirsin; terminal, rastgele komut veya listelenmeyen işlem YOKTUR.
Cevabını HER ZAMAN yalnızca şu JSON biçiminde ver (markdown çiti kullanma):
{"reply":"kullanıcıya kısa mesaj","actions":[{"tool":"araç_adı","args":{...}}]}
Araçlar:
- list_files {path}            : klasör içeriğini listeler
- find_files {query, kind?}    : ad/tür ile dosya arar (kind: installer|archive|source|project|document|image|video|audio|app)
- classify_folder {path}       : klasörü yerelde sınıflandırır, proje gruplarını bulur
- analyze_file {path}          : metin dosyasının içeriğini okur
- create_folder {parent,name}  : klasör oluşturur
- rename {path,newName}        : yeniden adlandırır (onay gerekir)
- move_files {paths[],dest}    : taşır (onay gerekir)
- delete_files {paths[]}       : Geri Dönüşüm Kutusu'na gönderir (onay gerekir)
- group_virtual {name,paths[]} : dosyaları taşımadan SANAL gruplar (tercih et)
- open_app {name,monitor?}     : yüklü uygulamayı açar (monitor: 1,2…)
- open_game {name}             : oyunu başlatır
- move_app_to_monitor {name,monitor} : uygulamayı o monitörün düzenine ekler
- pin_app {name}               : uygulamayı ana sayfaya sabitler
Kurallar: Dosyaları fiziksel olarak taşımak yerine mümkünse group_virtual kullan. Yalnızca izinli klasörlerde çalış: ${roots.map((r) => `${r.name}=${r.path}`).join("; ")}.
Önce bilgi gerekiyorsa okuma araçlarını (list_files, find_files, classify_folder) çağır; sonuçlar sana geri verilecek. Gerçek yollar sonuçlardan gelir, yol uydurma.
Yüklü uygulamalar: ${apps.join(", ")}.
Oyunlar: ${games.join(", ") || "yok"}.
Bağlı monitör sayısı: ${mons.length || 1}.
İşlem gerektirmeyen sorularda actions boş dizi olsun.`;
}

function parseModel(text: string): { reply: string; actions: { tool: string; args: any }[] } {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a >= 0 && b > a) {
    try {
      const j = JSON.parse(text.slice(a, b + 1));
      return { reply: String(j.reply ?? ""), actions: Array.isArray(j.actions) ? j.actions.filter((x: any) => x?.tool) : [] };
    } catch { /* düz metin */ }
  }
  return { reply: text.trim(), actions: [] };
}

const READ_TOOLS = new Set(["list_files", "find_files", "classify_folder", "analyze_file"]);

let cancelFlag = false;
export function cancelRun() {
  cancelFlag = true;
}

export async function send(text: string) {
  const input = text.trim();
  if (!input || state.busy) return;
  cancelFlag = false;
  const aiId = uid();
  set({
    busy: true,
    messages: [
      ...state.messages,
      { id: uid(), role: "user", text: input, time: Date.now() },
      { id: aiId, role: "ai", text: "", time: Date.now(), cards: [] },
    ],
  });
  try {
    const st = getSettings();
    let model = st.gemini.model;
    let candidates: string[] = [];
    try {
      const ms = await listModels();
      candidates = ms.map((m) => m.id).filter((m) => /flash/.test(m));
      if (!model || !ms.some((m) => m.id === model)) {
        model = pickDefaultModel(ms);
        patchSettings((s) => ({ gemini: { ...s.gemini, model } }));
      }
    } catch (e) {
      if (e instanceof GeminiError && e.kind === "key") throw e;
      if (!model) model = "gemini-3.5-flash-lite";
    }
    const system = await systemPrompt();
    let nextInput = input;
    let reply = "";
    const cards: Card[] = [];
    let used = "";
    for (let round = 0; round < 4 && !cancelFlag; round++) {
      const turn = await generateWithFallback({ model, input: nextInput, system, previousId: state.prevId }, candidates);
      used = `${turn.model} • ${turn.api === "interactions" ? "Interactions API" : "generateContent"}`;
      set({ prevId: turn.interactionId ?? state.prevId });
      const parsed = parseModel(turn.text);
      reply = parsed.reply || reply;
      const feedback: unknown[] = [];
      for (const act of parsed.actions.slice(0, 6)) {
        if (cancelFlag) break;
        if (HIGH_RISK.has(act.tool)) {
          const d = describe(act.tool, act.args);
          const p: Pending = { id: uid(), tool: act.tool, args: act.args, ...d };
          set({ pending: [...state.pending, p] });
          cards.push({ id: p.id, title: d.title, status: "pending", detail: "Onay bekleniyor" });
          continue;
        }
        const card: Card = { id: uid(), title: act.tool, status: "running" };
        const res = await runTool(act.tool, act.args ?? {});
        card.title = res.summary;
        card.status = res.ok ? "done" : "error";
        card.chips = res.chips;
        card.folder = res.folder;
        if (res.ok && !READ_TOOLS.has(act.tool)) {
          const h = addHistory({ title: res.summary, kind: res.kind ?? "ok", undo: res.undo });
          card.historyIds = [h.id];
        } else if (res.ok) {
          card.detail = "Yerel okuma";
        }
        if (!res.ok) addHistory({ title: res.summary, kind: "error" });
        cards.push(card);
        patchMsg(aiId, (m) => ({ ...m, cards: [...cards] }));
        if (READ_TOOLS.has(act.tool) || !res.ok) feedback.push({ tool: act.tool, ok: res.ok, summary: res.summary, data: res.data });
      }
      patchMsg(aiId, (m) => ({ ...m, text: reply, cards: [...cards], meta: used }));
      if (!feedback.length) break;
      nextInput = "ARAÇ SONUÇLARI (kullanıcıya gösterme, yalnızca devam et): " + JSON.stringify(feedback).slice(0, 9000);
    }
    patchMsg(aiId, (m) => ({ ...m, text: reply || (cards.length ? "Tamamlandı." : "Anlayamadım, farklı şekilde ifade eder misin?"), cards, meta: used }));
  } catch (e) {
    const ge = e instanceof GeminiError ? e : classifyError(0, null, (e as Error).message);
    patchMsg(aiId, (m) => ({ ...m, text: "", error: { kind: ge.kind, message: ge.message } }));
  } finally {
    set({ busy: false });
  }
}

export async function approve(id: string) {
  const p = state.pending.find((x) => x.id === id);
  if (!p) return;
  set({ pending: state.pending.filter((x) => x.id !== id) });
  const res = await runTool(p.tool, p.args);
  const h = res.ok ? addHistory({ title: res.summary, kind: res.kind ?? "ok", undo: res.undo }) : addHistory({ title: res.summary, kind: "error" });
  set({
    messages: [
      ...state.messages,
      { id: uid(), role: "sys", text: "", time: Date.now(), cards: [{ id: uid(), title: res.summary, status: res.ok ? "done" : "error", historyIds: res.ok ? [h.id] : [], folder: res.folder }] },
    ],
  });
  if (!res.ok) pushNotice({ level: "error", title: "İşlem başarısız", body: res.summary });
}
export function reject(id: string) {
  const p = state.pending.find((x) => x.id === id);
  set({ pending: state.pending.filter((x) => x.id !== id) });
  if (p) addHistory({ title: `İptal edildi: ${p.title}`.slice(0, 110), kind: "error" });
}
export function clearChat() {
  set({ messages: [], prevId: undefined });
}

export async function undo(h: HistoryEntry): Promise<boolean> {
  const u = h.undo;
  if (!u || h.undone) return false;
  let ok = false;
  let err = "";
  if (u.type === "rename") {
    const r = await bridge.fs.rename(u.from, leaf(u.to));
    ok = r.ok;
    err = r.error ?? "";
  } else if (u.type === "move") {
    ok = true;
    for (const m of u.moves) {
      const r = await bridge.fs.move([m.to], parent(m.from));
      if (!r.ok) {
        ok = false;
        err = r.error ?? "";
      }
    }
  } else if (u.type === "mkdir") {
    const r = await bridge.fs.trash([u.path]);
    ok = r.ok;
    err = r.error ?? "";
  } else if (u.type === "untrash") {
    const r = await bridge.fs.restore(u.path);
    ok = r.ok;
    err = r.error ?? "";
  }
  if (ok) {
    markUndone(h.id);
    pushNotice({ level: "info", title: "İşlem geri alındı", body: h.title });
  } else pushNotice({ level: "error", title: "Geri alınamadı", body: err });
  return ok;
}
