import { bridge } from "./bridge";

/* Resmi dokümantasyon (ai.google.dev/gemini-api/docs/interactions):
   POST /v1beta/interactions  { model, input, system_instruction, previous_interaction_id, store }
   Modeller: GET /v1beta/models */

export type GeminiErrorKind = "key" | "quota" | "model" | "network" | "other";
export class GeminiError extends Error {
  constructor(public kind: GeminiErrorKind, message: string, public status = 0) {
    super(message);
  }
}

export const ERROR_TITLE: Record<GeminiErrorKind, string> = {
  key: "API anahtarı hatası",
  quota: "Kota hatası",
  model: "Model hatası",
  network: "Ağ hatası",
  other: "Gemini hatası",
};

export function classifyError(status: number, json: any, networkError?: string): GeminiError {
  if (networkError) {
    if (/anahtar/i.test(networkError)) return new GeminiError("key", networkError);
    return new GeminiError("network", `Gemini'ye ulaşılamadı: ${networkError}`);
  }
  const msg: string = json?.error?.message ?? `HTTP ${status}`;
  const st: string = json?.error?.status ?? "";
  if (status === 429 || st === "RESOURCE_EXHAUSTED") {
    return new GeminiError("quota", `Kota doldu veya istek sınırı aşıldı. ${msg}`, status);
  }
  if (status === 401 || status === 403 || /API key|API_KEY|PERMISSION_DENIED|credential/i.test(msg + st)) {
    return new GeminiError("key", `API anahtarı geçersiz veya yetkisiz. ${msg}`, status);
  }
  if (status === 404 || /model/i.test(msg) && status === 400) {
    return new GeminiError("model", `Model kullanılamıyor: ${msg}`, status);
  }
  if (status >= 500) return new GeminiError("network", `Gemini sunucu hatası (${status}). ${msg}`, status);
  return new GeminiError("other", msg, status);
}

/** Kısıtlayıcı regex yok: yalnızca boşluk/uzunluk kontrolü. AIza ve AQ. biçimleri tanınır. */
export function inspectKey(k: string): { ok: boolean; hint: string } {
  const key = k.trim();
  if (!key) return { ok: false, hint: "Anahtar boş." };
  if (/\s/.test(key)) return { ok: false, hint: "Anahtarda boşluk olmamalı." };
  if (key.length < 16) return { ok: false, hint: "Anahtar çok kısa görünüyor." };
  if (key.startsWith("AIza")) return { ok: true, hint: "AIza biçimi" };
  if (key.startsWith("AQ.")) return { ok: true, hint: "AQ. biçimi" };
  return { ok: true, hint: "Bilinmeyen biçim — bağlantı testiyle doğrulanacak" };
}

export interface ModelInfo {
  id: string;
  display: string;
  methods: string[];
}

const EXCLUDE = /(embedding|embed|imagen|image|tts|live|audio|veo|aqa|lyria|transcribe|robotics|computer-use|banana|native-audio)/i;

export async function listModels(keyOverride?: string): Promise<ModelInfo[]> {
  const all: ModelInfo[] = [];
  let token = "";
  for (let i = 0; i < 5; i++) {
    const r = await bridge.gemini(`models?pageSize=100${token ? `&pageToken=${token}` : ""}`, "GET", undefined, keyOverride);
    if (r.networkError || r.status !== 200) throw classifyError(r.status, r.json, r.networkError);
    for (const m of r.json?.models ?? []) {
      const id = String(m.name).replace(/^models\//, "");
      all.push({ id, display: m.displayName ?? id, methods: m.supportedGenerationMethods ?? [] });
    }
    token = r.json?.nextPageToken ?? "";
    if (!token) break;
  }
  return all.filter((m) => /^(gemini|gemma)/i.test(m.id) && !EXCLUDE.test(m.id) && (m.methods.length === 0 || m.methods.includes("generateContent") || m.methods.includes("createInteraction")));
}

const PREFERRED = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash-lite",
];

/** gemini-2.5-flash varsayılan seçilmez; yalnızca başka seçenek yoksa. */
export function pickDefaultModel(models: ModelInfo[]): string {
  const ids = models.map((m) => m.id);
  for (const p of PREFERRED) if (ids.includes(p)) return p;
  const lite = ids.find((i) => /flash-lite/.test(i) && !/2\.5-flash$/.test(i));
  if (lite) return lite;
  const other = ids.find((i) => /flash/.test(i) && i !== "gemini-2.5-flash");
  return other ?? ids[0] ?? "gemini-3.5-flash-lite";
}

function extractText(j: any): string {
  if (!j) return "";
  if (typeof j.output_text === "string") return j.output_text;
  if (typeof j.outputText === "string") return j.outputText;
  const parts: string[] = [];
  const walk = (x: any) => {
    if (!x) return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (typeof x === "object") {
      if (x.type === "thought" || x.type === "thinking") return;
      if (typeof x.text === "string" && (x.type === "text" || x.type === undefined || x.type === "model_output")) parts.push(x.text);
      if (x.content) walk(x.content);
    }
  };
  walk(j.steps?.filter((s: any) => s.type === "model_output") ?? j.outputs ?? j.output);
  if (!parts.length && j.candidates) {
    for (const c of j.candidates) for (const p of c.content?.parts ?? []) if (typeof p.text === "string") parts.push(p.text);
  }
  return parts.join("");
}

export interface TurnResult {
  text: string;
  interactionId?: string;
  api: "interactions" | "generateContent";
  model: string;
}

export async function generate(opts: {
  model: string;
  input: string;
  system?: string;
  previousId?: string;
  keyOverride?: string;
  store?: boolean;
}): Promise<TurnResult> {
  const body: Record<string, unknown> = { model: opts.model, input: opts.input, store: opts.store ?? true };
  if (opts.system) body.system_instruction = opts.system;
  if (opts.previousId) body.previous_interaction_id = opts.previousId;
  const r = await bridge.gemini("interactions", "POST", body, opts.keyOverride);
  if (!r.networkError && r.status === 200) {
    return { text: extractText(r.json), interactionId: r.json?.id, api: "interactions", model: opts.model };
  }
  // Interactions uç noktası bu anahtar/bölge için yoksa generateContent'e düş.
  if (!r.networkError && (r.status === 404 || r.status === 501) && !/model/i.test(r.json?.error?.message ?? "")) {
    const g = await bridge.gemini(`models/${opts.model}:generateContent`, "POST", {
      systemInstruction: opts.system ? { parts: [{ text: opts.system }] } : undefined,
      contents: [{ role: "user", parts: [{ text: opts.input }] }],
    }, opts.keyOverride);
    if (!g.networkError && g.status === 200) return { text: extractText(g.json), api: "generateContent", model: opts.model };
    throw classifyError(g.status, g.json, g.networkError);
  }
  throw classifyError(r.status, r.json, r.networkError);
}

/** Kota/model hatasında listedeki sıradaki uygun modele geç. */
export async function generateWithFallback(
  opts: Parameters<typeof generate>[0],
  candidates: string[],
): Promise<TurnResult> {
  const order = [opts.model, ...candidates.filter((c) => c !== opts.model)].slice(0, 4);
  let last: GeminiError | null = null;
  for (const m of order) {
    try {
      return await generate({ ...opts, model: m, previousId: m === opts.model ? opts.previousId : undefined });
    } catch (e) {
      if (e instanceof GeminiError && (e.kind === "quota" || e.kind === "model")) {
        last = e;
        continue;
      }
      throw e;
    }
  }
  throw last ?? new GeminiError("other", "Model bulunamadı.");
}

export async function testConnection(model: string, keyOverride?: string) {
  const t0 = performance.now();
  const r = await generate({ model, input: "Yalnızca 'tamam' yaz.", keyOverride, store: false });
  return { ms: Math.round(performance.now() - t0), api: r.api, reply: r.text.slice(0, 40) };
}
