import { BarChart3, Bell, Check, ChevronDown, ChevronRight, Clock, Code2, Copy, Eye, EyeOff, FileText, Folder, FolderOpen, Info, ListChecks, Loader2, Maximize2, Mic, MoreHorizontal, Paperclip, Pencil, Play, RefreshCw, Send, ShieldCheck, Sparkles, Trash2, Undo2, X, Zap, Layers, Settings, MessageSquare, Monitor, Brackets, FolderPlus, ArrowRightLeft, Rocket, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel, PanelHead, Toggle } from "../components/ui";
import { approve, cancelRun, clearChat, reject, send, undo, useAgent, type Card } from "../lib/agent";
import { bridge } from "../lib/bridge";
import { ERROR_TITLE, GeminiError, inspectKey, listModels, pickDefaultModel, testConnection, type GeminiErrorKind, type ModelInfo } from "../lib/gemini";
import { clearHistory, patchSettings, pushNotice, useHistory, useSettings } from "../lib/store";
import { openMenu } from "../components/Menu";
import { cn } from "../utils/cn";
import { askConfirm } from "../components/Dialog";

type Conn = { state: "none" | "testing" | "ok" | "error"; kind?: GeminiErrorKind; message?: string; api?: string; ms?: number };
let connCache: { conn: Conn; models: ModelInfo[] } = { conn: { state: "none" }, models: [] };

function Robot() {
  return (
    <div className="relative mx-auto h-[8.4rem] w-[9.6rem]" style={{ animation: "float 4.5s ease-in-out infinite" }}>
      <div className="absolute inset-x-2 bottom-0 top-6 rounded-full bg-[radial-gradient(circle,rgb(var(--accent-rgb)/.55),transparent_68%)] blur-xl" />
      <svg viewBox="0 0 120 108" className="relative h-full w-full drop-shadow-[0_8px_18px_rgba(80,90,255,.45)]">
        <defs>
          <linearGradient id="rh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f6ff" /><stop offset="1" stopColor="#a9b4f5" /></linearGradient>
          <linearGradient id="rb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6d7cff" /><stop offset="1" stopColor="#3a45b8" /></linearGradient>
        </defs>
        <path d="M24 108c2-16 16-24 36-24s34 8 36 24z" fill="url(#rb)" />
        <rect x="8" y="42" width="10" height="26" rx="5" fill="#5d6df0" /><rect x="102" y="42" width="10" height="26" rx="5" fill="#5d6df0" />
        <rect x="56" y="3" width="8" height="12" rx="3" fill="#8da0ff" /><circle cx="60" cy="4" r="4" fill="#5ee1ff" />
        <rect x="16" y="13" width="88" height="76" rx="34" fill="url(#rh)" />
        <rect x="26" y="28" width="68" height="44" rx="21" fill="#0a0f2e" />
        <g style={{ transformOrigin: "60px 50px", animation: "blink 5s infinite" }} fill="none" stroke="#6af0ff" strokeWidth="5" strokeLinecap="round">
          <path d="M40 54q7-12 14 0" /><path d="M66 54q7-12 14 0" />
        </g>
        <path d="M40 90q20 8 40 0" stroke="#fff" strokeOpacity=".5" strokeWidth="2" fill="none" />
      </svg>
    </div>
  );
}

const SUGGEST: [LucideIcon, string][] = [
  [Folder, "ZIP dosyalarını projelerine göre grupla"],
  [Monitor, "Chrome'u ikinci ekranda aç"],
  [Code2, "Bu klasördeki kodu analiz et"],
  [Sparkles, "Bir proje planı oluştur"],
];

const MODES: [string, LucideIcon, string][] = [
  ["chat", MessageSquare, "Sohbet"],
  ["files", Layers, "Dosya İşlemleri"],
  ["code", Code2, "Kod"],
  ["system", Monitor, "Sistem Kontrolü"],
];

export function AIPage() {
  const s = useSettings();
  const ag = useAgent();
  const hist = useHistory();
  const [mode, setMode] = useState("chat");
  const [keyIn, setKeyIn] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [keyInfo, setKeyInfo] = useState<{ hasKey: boolean; preview: string }>({ hasKey: false, preview: "" });
  const [conn, setConn] = useState<Conn>(connCache.conn);
  const [models, setModels] = useState<ModelInfo[]>(connCache.models);
  const [setOpen, setSetOpen] = useState(true);
  const [text, setText] = useState("");
  const [attach, setAttach] = useState<{ name: string; text: string } | null>(null);
  const [expandHist, setExpandHist] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const setC = (c: Conn, m?: ModelInfo[]) => { setConn(c); connCache = { conn: c, models: m ?? connCache.models }; if (m) setModels(m); };

  const refreshKey = async () => { const k = await bridge.keyStatus(); setKeyInfo(k); return k; };
  const verify = async (override?: string) => {
    setC({ state: "testing" });
    try {
      const ms = await listModels(override);
      const model = ms.some((m) => m.id === s.gemini.model) ? s.gemini.model : pickDefaultModel(ms);
      if (model !== s.gemini.model) patchSettings({ gemini: { ...s.gemini, model } });
      setC({ state: "ok", message: `Anahtar geçerli • ${ms.length} model erişilebilir` }, ms);
      return { ms, model };
    } catch (e) {
      const ge = e as GeminiError;
      setC({ state: "error", kind: ge.kind ?? "other", message: ge.message }, []);
      return null;
    }
  };
  useEffect(() => { refreshKey().then((k) => { if (k.hasKey && connCache.conn.state === "none") verify(); }); }, []); // eslint-disable-line
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [ag.messages, ag.busy]);

  const saveKey = async () => {
    const chk = inspectKey(keyIn);
    if (!chk.ok) return setC({ state: "error", kind: "key", message: chk.hint });
    const r = await bridge.keySet(keyIn.trim());
    if (!r.ok) return setC({ state: "error", kind: "other", message: r.error ?? "Anahtar kaydedilemedi" });
    setKeyIn("");
    await refreshKey();
    await verify();
    pushNotice({ level: "info", title: "API anahtarı kaydedildi", body: bridge.native ? "Windows DPAPI ile şifrelenerek saklandı." : "Önizleme modunda tarayıcı deposunda saklandı (şifresiz)." });
  };
  const test = async () => {
    setC({ ...conn, state: "testing" });
    try {
      const model = s.gemini.model || pickDefaultModel(models);
      const r = await testConnection(model, keyIn.trim() || undefined);
      setC({ state: "ok", message: `Bağlantı başarılı • ${model} • ${r.api === "interactions" ? "Interactions API" : "generateContent"} • ${r.ms} ms`, api: r.api, ms: r.ms });
    } catch (e) {
      const ge = e as GeminiError;
      setC({ state: "error", kind: ge.kind ?? "other", message: ge.message });
    }
  };
  const removeKey = async () => {
    if (!(await askConfirm("API anahtarı silinsin mi?", "Kayıtlı Gemini anahtarı bu cihazdan kaldırılacak."))) return;
    await bridge.keyDelete();
    setKeyIn("");
    setC({ state: "none" }, []);
    refreshKey();
  };

  const ready = keyInfo.hasKey && conn.state === "ok";
  const steps: [string, boolean][] = [["API anahtarı gir", keyInfo.hasKey], ["Bağlantıyı test et", conn.state === "ok"], ["Modeli seç", !!s.gemini.model && conn.state === "ok"], ["Kullanmaya başla", ready && ag.messages.length > 0]];
  const allDone = steps.slice(0, 3).every(([, d]) => d);

  const submit = (t = text) => {
    if (!t.trim() && !attach) return;
    let full = t.trim();
    if (attach) full += `\n\n[Ekli dosya: ${attach.name}]\n${attach.text.slice(0, 12000)}`;
    const prefix = mode === "files" ? "[Mod: dosya işlemleri] " : mode === "code" ? "[Mod: kod] " : mode === "system" ? "[Mod: sistem kontrolü] " : "";
    send(prefix + full);
    setText("");
    setAttach(null);
  };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    if (!s.gemini.shareContent) return pushNotice({ level: "warn", title: "İçerik paylaşımı kapalı", body: "Dosya eklemek için “Dosya içeriğini Gemini ile paylaş” ayarını aç." });
    if (f.size > 200_000) return pushNotice({ level: "warn", title: "Dosya çok büyük", body: "Metin dosyaları en fazla 200 KB olabilir." });
    const t = await f.text();
    if (/\u0000/.test(t.slice(0, 2000))) return pushNotice({ level: "warn", title: "Desteklenmeyen dosya", body: "Yalnızca metin tabanlı dosyalar eklenebilir." });
    setAttach({ name: f.name, text: t });
  };

  const mic = () => {
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SR) return pushNotice({ level: "warn", title: "Ses girişi kullanılamıyor", body: "Bu ortamda konuşma tanıma servisi yok. Metin girişini kullan." });
    const r = new SR();
    r.lang = "tr-TR";
    r.onresult = (e: any) => setText((p) => (p + " " + e.results[0][0].transcript).trim());
    r.onerror = (e: any) => { setListening(false); pushNotice({ level: "warn", title: "Ses girişi hatası", body: String(e.error) }); };
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  };

  const model = s.gemini.model || "—";
  const input = "field flex h-[2.35rem] w-full items-center px-3 text-[0.82rem]";
  const histIcon = (k: string): [LucideIcon, string] => k === "rename" ? [Pencil, "text-sky-300"] : k === "move" ? [ArrowRightLeft, "text-indigo-300"] : k === "delete" ? [Trash2, "text-rose-400"] : k === "error" ? [X, "text-rose-400"] : k === "folder" ? [FolderPlus, "text-amber-300"] : k === "app" ? [Rocket, "text-emerald-300"] : [Check, "text-emerald-400"];

  const CardView = ({ c }: { c: Card }) => (
    <div className={cn("rounded-xl border p-3", c.status === "error" ? "border-rose-400/30 bg-rose-500/[.07]" : c.status === "pending" ? "border-amber-300/30 bg-amber-400/[.06]" : "border-emerald-400/25 bg-emerald-500/[.06]")}>
      <div className="flex items-center gap-2.5">
        {c.status === "error" ? <X size={18} className="text-rose-400" /> : c.status === "pending" ? <Bell size={17} className="text-amber-300" /> : c.status === "running" ? <Loader2 size={17} className="animate-spin" /> : <span className="grid h-[1.15rem] w-[1.15rem] place-items-center rounded-full bg-emerald-400"><Check size={12} strokeWidth={3} className="text-[#06201a]" /></span>}
        <div className="min-w-0 flex-1 text-[0.82rem] font-medium">{c.title}</div>
      </div>
      {c.detail && <div className="mt-1 pl-7 text-[0.7rem] text-[var(--ink-dim)]">{c.detail}</div>}
      {c.chips && <div className="mt-2 flex flex-wrap gap-2 pl-7">{c.chips.map((x) => <span key={x} className="rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1 text-[0.72rem]"><Folder size={12} className="mr-1 inline text-amber-300" />{x}</span>)}</div>}
      {c.status === "done" && (c.historyIds?.length || c.folder) ? (
        <div className="mt-2.5 flex flex-wrap gap-2 pl-7">
          {c.historyIds?.map((id) => { const h = hist.find((x) => x.id === id); return h?.undo && !h.undone ? <button key={id} onClick={() => undo(h)} className="btn !h-[1.9rem]"><Undo2 size={13} />Geri al</button> : h?.undone ? <span key={id} className="px-2 text-[0.72rem] text-[var(--ink-mute)]">Geri alındı</span> : null; })}
          {c.folder && <button className="btn !h-[1.9rem]" onClick={() => bridge.fs.open(c.folder!).then((r) => !r.ok && pushNotice({ level: "warn", title: "Klasör açılamadı", body: r.error }))}><FolderOpen size={13} />Klasörü Aç</button>}
        </div>
      ) : null}
    </div>
  );

  const errHint: Record<GeminiErrorKind, string> = { key: "Sol paneldeki anahtarı kontrol et veya yenisini gir.", quota: "Ücretsiz kota dolmuş olabilir. Başka bir model seç veya biraz bekle.", model: "Model listesinden erişilebilir bir model seç.", network: "İnternet bağlantını ve güvenlik duvarını kontrol et.", other: "Ayrıntı için günlüklere bak." };

  return (
    <div className="absolute inset-0 flex gap-[1.1rem] px-[2.2rem] pb-[6.3rem] pt-[5.05rem]">
      {/* Sol */}
      <div className="flex w-[24.6rem] shrink-0 flex-col gap-[0.65rem] overflow-y-auto pr-0.5">
        <Panel className="px-[1.15rem] pb-3 pt-[1rem]">
          <div className="flex items-center gap-2.5"><Sparkles size={26} className="text-[#a99bff]" /><h2 className="text-[1.45rem] font-medium leading-none">Gemini</h2>
            <span className={cn("ml-auto flex items-center gap-1.5 rounded-full border px-2.5 py-[0.2rem] text-[0.72rem]", conn.state === "ok" ? "border-emerald-400/30 bg-emerald-500/10" : conn.state === "error" ? "border-rose-400/30 bg-rose-500/10" : "border-white/10 bg-white/5")}>
              <span className={cn("h-2 w-2 rounded-full", conn.state === "ok" ? "bg-emerald-400" : conn.state === "error" ? "bg-rose-400" : conn.state === "testing" ? "animate-pulse bg-amber-300" : "bg-white/30")} />
              {conn.state === "ok" ? "Bağlı" : conn.state === "error" ? "Hata" : conn.state === "testing" ? "Test ediliyor" : "Bağlı değil"}
            </span></div>
          <p className="mt-2 text-[0.8rem] leading-snug text-[var(--ink)]">MOG'un yapay zekâ asistanı. Dosyalarınız, projeleriniz ve sisteminizle entegre çalışır.</p>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {MODES.map(([id, I, l]) => (
              <button key={id} onClick={() => setMode(id)} className={cn("flex h-[3.5rem] flex-col items-center justify-center gap-1 rounded-lg border text-[0.68rem]", mode === id ? "border-[rgb(var(--accent-rgb)/.6)] bg-[rgb(var(--accent-rgb)/.2)]" : "border-transparent hover:bg-white/[.06]")}>
                <I size={20} strokeWidth={1.5} />{l}
              </button>
            ))}
          </div>
        </Panel>

        <Panel className="px-[1.15rem] py-[0.9rem]">
          <PanelHead icon={Zap} title="Hızlı Kurulum" />
          <div className="mt-2.5 flex items-center">
            <div className="flex-1 space-y-[0.45rem]">
              {steps.map(([l, d]) => (
                <div key={l} className="flex items-center gap-2.5 text-[0.78rem]">
                  <span className={cn("grid h-[1.05rem] w-[1.05rem] place-items-center rounded-full", d ? "bg-emerald-500" : "border border-white/25")}>{d && <Check size={11} strokeWidth={3} />}</span>{l}
                </div>
              ))}
            </div>
            <div className="flex w-[9rem] flex-col items-center text-center">
              <span className={cn("grid h-[3.1rem] w-[3.1rem] place-items-center rounded-full border-2", allDone ? "border-emerald-400 text-emerald-400" : "border-white/20 text-white/30")}><Check size={26} /></span>
              <div className="mt-1.5 text-[0.76rem] font-medium">{allDone ? "Kurulum tamamlandı" : "Kurulum sürüyor"}</div>
              <div className="text-[0.66rem] text-[var(--ink-mute)]">{allDone ? "Gemini kullanıma hazır." : "Adımları tamamla."}</div>
            </div>
          </div>
        </Panel>

        <Panel className="px-[1.15rem] py-[0.9rem]">
          <PanelHead icon={Settings} title="Gemini Ayarları" right={<button onClick={() => setSetOpen(!setOpen)}><ChevronDown size={17} className={cn("transition-transform", !setOpen && "-rotate-90")} /></button>} />
          {setOpen && (
            <div className="mt-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[0.76rem]">API Anahtarı <Info size={13} className="text-[var(--ink-mute)]" /></div>
              <div className={cn(input, "gap-2")}>
                <input value={keyIn} onChange={(e) => setKeyIn(e.target.value)} type={showKey ? "text" : "password"} spellCheck={false} autoComplete="off"
                  placeholder={keyInfo.hasKey ? keyInfo.preview + "  (kayıtlı — değiştirmek için yeni anahtar yaz)" : "AIza… veya AQ. ile başlayan anahtar"}
                  className="min-w-0 flex-1 bg-transparent text-[0.78rem] tracking-wide outline-none placeholder:text-[var(--ink-mute)]" />
                <button onClick={() => setShowKey(!showKey)} className="text-[var(--ink-dim)] hover:text-white">{showKey ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                <button onClick={async () => { const v = keyIn || (await bridge.keyGet()); if (!v) return pushNotice({ level: "info", title: bridge.native ? "Kayıtlı anahtar güvenlik gereği kopyalanamaz" : "Kopyalanacak anahtar yok" }); navigator.clipboard.writeText(v); }} className="text-[var(--ink-dim)] hover:text-white"><Copy size={15} /></button>
              </div>
              {conn.state !== "none" && (
                <div className={cn("mt-2 flex items-start gap-2 rounded-lg border px-2.5 py-[0.45rem] text-[0.72rem] leading-snug", conn.state === "ok" ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-100" : conn.state === "error" ? "border-rose-400/30 bg-rose-500/10 text-rose-100" : "border-white/10 bg-white/5")}>
                  {conn.state === "ok" ? <Check size={14} className="mt-px shrink-0 text-emerald-400" /> : conn.state === "testing" ? <Loader2 size={14} className="mt-px shrink-0 animate-spin" /> : <X size={14} className="mt-px shrink-0 text-rose-400" />}
                  <span><b>{conn.state === "error" ? ERROR_TITLE[conn.kind ?? "other"] + ": " : ""}</b>{conn.state === "testing" ? "Bağlantı test ediliyor…" : conn.message}</span>
                </div>
              )}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button className="btn btn-primary !h-[2.25rem]" disabled={!keyIn.trim() && !keyInfo.hasKey} onClick={test}><Play size={13} fill="currentColor" />Bağlantıyı Test Et</button>
                <button className="btn !h-[2.25rem]" disabled={!keyIn.trim() && !keyInfo.hasKey} onClick={() => (keyIn.trim() ? saveKey() : verify())}><RefreshCw size={13} />{keyIn.trim() ? "Kaydet ve Doğrula" : "Anahtarı Doğrula"}</button>
              </div>
              {keyInfo.hasKey && <button onClick={removeKey} className="mt-2 text-[0.7rem] text-rose-300/80 hover:text-rose-300">Kayıtlı anahtarı sil</button>}
              <div className="mt-3 flex items-center gap-3 text-[0.78rem]">Model
                <div className={cn(input, "relative !h-[2.2rem] flex-1 gap-2 pr-2")}>
                  <Layers size={14} className="text-[var(--ink-dim)]" />
                  <select value={s.gemini.model} onChange={(e) => patchSettings({ gemini: { ...s.gemini, model: e.target.value } })} className="min-w-0 flex-1 appearance-none bg-transparent text-[0.8rem] outline-none [&>option]:bg-[#12162c]">
                    {!models.length && <option value={s.gemini.model}>{s.gemini.model || "Önce anahtarı doğrula"}</option>}
                    {models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
                  </select>
                  <ChevronDown size={14} className="pointer-events-none" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-[0.8rem] font-medium"><ShieldCheck size={15} className="text-[var(--ink-dim)]" />Gizlilik ve Güvenlik</div>
              <div className="mt-2 space-y-2.5">
                {([["shareContent", "Dosya içeriğini Gemini ile paylaş", "Analiz için yalnızca istediğin dosyanın metni gönderilir."], ["logActions", "İşlem günlüklerini kaydet", "İşlem geçmişi cihazda tutulur."], ["excludeSensitive", "Hassas verileri hariç tut", "Parola, anahtar ve kimlik dosyaları gönderilmez."]] as const).map(([k, l, d]) => (
                  <div key={k} className="flex items-center gap-3">
                    <div className="min-w-0 flex-1"><div className="text-[0.78rem]">{l}</div><div className="text-[0.64rem] text-[var(--ink-mute)]">{d}</div></div>
                    <Toggle on={s.gemini[k]} onChange={(v) => patchSettings({ gemini: { ...s.gemini, [k]: v } })} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Orta */}
      <Panel className="flex min-w-0 flex-1 flex-col px-[1.1rem] pb-[0.9rem] pt-[0.95rem]">
        <div className="flex items-center gap-2.5">
          <Sparkles size={22} className="text-[#a99bff]" /><h2 className="text-[1.15rem] font-medium">Yapay Zekâ Çalışma Alanı</h2>
          <div className="ml-auto flex items-center gap-2">
            <button className="btn !h-[1.9rem] gap-2 !rounded-lg" title={`Model: ${model}`} onClick={(e) => openMenu(e, models.length ? models.map((m) => ({ label: m.id, checked: m.id === s.gemini.model, onClick: () => patchSettings({ gemini: { ...s.gemini, model: m.id } }) })) : [{ label: "Önce API anahtarını doğrula", disabled: true }])}>
              <span className={cn("h-2 w-2 rounded-full", conn.state === "ok" ? "bg-emerald-400" : "bg-white/30")} />Gemini ({conn.state === "ok" ? "Bağlı" : "Bağlı değil"})<ChevronDown size={13} />
            </button>
            <button className="grid h-[1.9rem] w-[1.9rem] place-items-center rounded-lg hover:bg-white/10" title="Tam ekran" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => pushNotice({ level: "warn", title: "Tam ekran açılamadı" }))}><Maximize2 size={16} /></button>
            <button className="grid h-[1.9rem] w-[1.9rem] place-items-center rounded-lg hover:bg-white/10" onClick={(e) => openMenu(e, [{ label: "Sohbeti temizle", icon: Trash2, onClick: clearChat }, { label: "İşlem geçmişini temizle", icon: Clock, onClick: clearHistory }])}><MoreHorizontal size={17} /></button>
          </div>
        </div>

        <div ref={scroller} className="mt-2 min-h-0 flex-1 overflow-y-auto pr-1">
          {ag.messages.length === 0 ? (
            <div className="pt-2 text-center">
              <Robot />
              <h3 className="mt-1 text-[1.25rem] font-semibold">Merhaba! Ben Gemini 👋</h3>
              <p className="mx-auto mt-2 max-w-[28rem] text-[0.8rem] leading-relaxed text-[var(--ink-dim)]">Dosyalarınızı düzenleyebilir, projelerinize yardımcı olabilir, kod yazabilir ve sisteminizde işlemler gerçekleştirebilirim.</p>
              {!ready && <p className="mx-auto mt-3 max-w-[28rem] rounded-lg border border-amber-300/25 bg-amber-400/[.07] px-3 py-2 text-[0.74rem] text-amber-100">Başlamak için soldaki panelden Gemini API anahtarını girip bağlantıyı doğrula.</p>}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUGGEST.map(([I, l]) => <button key={l} onClick={() => submit(l)} className="flex h-[2.1rem] items-center gap-2 rounded-lg border border-white/10 bg-white/[.04] px-3 text-[0.74rem] hover:bg-white/10"><I size={14} className="text-[var(--ink-dim)]" />{l}</button>)}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              {ag.messages.map((m) => (
                <div key={m.id} className="rounded-xl border border-white/[.08] bg-white/[.025] p-3">
                  {m.role !== "sys" && (
                    <div className="flex items-start gap-3">
                      <span className={cn("grid h-[2.1rem] w-[2.1rem] shrink-0 place-items-center rounded-full", m.role === "user" ? "bg-gradient-to-br from-[#e8b27a] to-[#7a4a2b]" : "bg-[rgb(var(--accent-rgb)/.25)]")}>{m.role === "user" ? <span className="text-[0.7rem]">S</span> : <Sparkles size={16} className="text-[#b3a8ff]" />}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 text-[0.78rem]"><b className="font-medium">{m.role === "user" ? "Sen" : "Gemini"}</b><span className="text-[0.68rem] text-[var(--ink-mute)]">{new Date(m.time).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</span>{m.meta && <span className="ml-auto text-[0.6rem] text-[var(--ink-mute)]">{m.meta}</span>}</div>
                        {m.text && <div className="mt-1 whitespace-pre-wrap break-words text-[0.82rem] leading-relaxed">{m.text}</div>}
                        {m.role === "ai" && !m.text && !m.error && !m.cards?.length && <div className="mt-1 flex items-center gap-2 text-[0.78rem] text-[var(--ink-dim)]"><Loader2 size={14} className="animate-spin" />Düşünüyor…</div>}
                        {m.error && (
                          <div className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/[.08] p-2.5 text-[0.78rem]">
                            <div className="font-medium text-rose-200">{ERROR_TITLE[m.error.kind]}</div>
                            <div className="mt-0.5 break-words text-[0.74rem] text-rose-100/90">{m.error.message}</div>
                            <div className="mt-1 text-[0.7rem] text-[var(--ink-dim)]">{errHint[m.error.kind]}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {m.cards && m.cards.length > 0 && <div className={cn("space-y-2", m.role !== "sys" && "mt-2.5 pl-[3.1rem]")}>{m.cards.map((c) => <CardView key={c.id} c={c} />)}</div>}
                  {m.role === "ai" && m.text && <div className="mt-2 flex gap-1 pl-[3.1rem]"><button className="btn !h-[1.7rem] !px-2 text-[0.68rem]" onClick={() => { navigator.clipboard.writeText(m.text); pushNotice({ level: "info", title: "Yanıt kopyalandı" }); }}><Copy size={12} />Kopyala</button></div>}
                </div>
              ))}
            </div>
          )}
        </div>

        {attach && <div className="mt-2 flex items-center gap-2 rounded-lg bg-white/5 px-3 py-1.5 text-[0.74rem]"><Paperclip size={13} />{attach.name}<button className="ml-auto" onClick={() => setAttach(null)}><X size={13} /></button></div>}
        <form className="mt-2.5 flex h-[3.1rem] items-center gap-2.5 rounded-xl border border-[rgb(var(--accent-rgb)/.55)] bg-[rgb(8_10_26/.6)] px-3.5 shadow-[0_0_0_3px_rgb(var(--accent-rgb)/.1)]" onSubmit={(e) => { e.preventDefault(); ag.busy ? cancelRun() : submit(); }}>
          <Sparkles size={17} className="text-[#a99bff]" />
          <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Ne yapmak istersin? Örn: "Chrome\'u ikinci ekranda aç"'} className="min-w-0 flex-1 bg-transparent text-[0.84rem] outline-none placeholder:text-[var(--ink-dim)]" />
          <input ref={fileRef} type="file" hidden accept=".txt,.md,.json,.csv,.js,.ts,.tsx,.jsx,.py,.cs,.cpp,.c,.h,.java,.html,.css,.xml,.yml,.yaml,.log" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" title="Metin dosyası ekle" onClick={() => fileRef.current?.click()} className="text-[var(--ink-dim)] hover:text-white"><Paperclip size={18} /></button>
          <button type="button" title="Sesle yaz" onClick={mic} className={cn("hover:text-white", listening ? "text-rose-400" : "text-[var(--ink-dim)]")}><Mic size={18} /></button>
          <button type="submit" disabled={!ag.busy && !text.trim() && !attach} className="grid h-[2.1rem] w-[2.4rem] place-items-center rounded-lg bg-[var(--accent)] disabled:opacity-50">{ag.busy ? <X size={17} /> : <Send size={17} />}</button>
        </form>
      </Panel>

      {/* Sağ */}
      <div className="flex w-[24.4rem] shrink-0 flex-col gap-[0.7rem] overflow-y-auto pr-0.5">
        <Panel className="px-[1rem] py-[0.85rem]">
          <PanelHead icon={Zap} title="Hızlı Komutlar" />
          <div className="mt-2.5 space-y-[0.4rem]">
            {([[Code2, "Proje oluştur", "Yeni bir proje yapısı ve dosyaları oluştur.", "Projeler klasöründe şu isimle yeni bir proje klasörü oluştur: "], [BarChart3, "Analiz et", "Dosya, klasör veya kodu incele ve özetle.", "İndirilenler klasörünü sınıflandır ve özetle."], [Brackets, "Kod yaz", "İstediğin dilde kod üret, düzenle veya iyileştir.", "Şu işi yapan bir kod yaz: "], [Pencil, "Dosya düzenle", "Yeniden adlandır, grupla veya sil.", "ZIP dosyalarını projelerine göre sanal olarak grupla."]] as [LucideIcon, string, string, string][]).map(([I, t, d, p]) => (
              <button key={t} onClick={() => { if (p.endsWith(": ")) { setText(p); inputRef.current?.focus(); } else submit(p); }} className="flex h-[3.1rem] w-full items-center gap-3 rounded-lg border border-white/[.08] bg-white/[.03] px-3 text-left hover:bg-white/[.07]">
                <I size={20} strokeWidth={1.5} className="text-[var(--ink-dim)]" /><div className="min-w-0 flex-1"><div className="text-[0.82rem] font-medium">{t}</div><div className="truncate text-[0.68rem] text-[var(--ink-mute)]">{d}</div></div><ChevronRight size={16} className="text-[var(--ink-dim)]" />
              </button>
            ))}
          </div>
        </Panel>

        <Panel className="px-[1rem] py-[0.85rem]">
          <PanelHead icon={Clock} title="İşlem Geçmişi" right={<button className="flex items-center gap-1 text-[0.7rem] text-[var(--ink-dim)] hover:text-white" onClick={() => setExpandHist(!expandHist)}>{expandHist ? "Daralt" : "Tümünü Gör"} <ChevronRight size={12} /></button>} />
          <div className={cn("mt-2.5 space-y-[0.15rem] overflow-y-auto", expandHist ? "max-h-[18rem]" : "max-h-[9.5rem]")}>
            {hist.length === 0 && <div className="py-4 text-center text-[0.76rem] text-[var(--ink-mute)]">Henüz işlem yok</div>}
            {hist.slice(0, expandHist ? 60 : 5).map((h) => { const [I, c] = histIcon(h.kind); return (
              <div key={h.id} className="group flex items-center gap-2.5 rounded-md px-1 py-[0.32rem] text-[0.76rem]">
                <I size={15} className={c} /><span className={cn("min-w-0 flex-1 truncate", h.undone && "line-through opacity-50")} title={h.title}>{h.title}</span>
                {h.undo && !h.undone && <button className="hidden text-[var(--accent)] group-hover:block" title="Geri al" onClick={() => undo(h)}><Undo2 size={13} /></button>}
                <span className="text-[0.68rem] text-[var(--ink-mute)]">{new Date(h.time).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</span>
              </div>); })}
          </div>
        </Panel>

        <Panel className="px-[1rem] py-[0.85rem]">
          <PanelHead icon={Bell} title="Bekleyen Onaylar" right={ag.pending.length ? <span className="grid h-[1.25rem] min-w-[1.25rem] place-items-center rounded-full bg-[rgb(var(--accent-rgb)/.5)] px-1 text-[0.7rem]">{ag.pending.length}</span> : null} />
          <div className="mt-2.5 space-y-2.5">
            {ag.pending.length === 0 && <div className="py-3 text-center text-[0.76rem] text-[var(--ink-mute)]">Onay bekleyen işlem yok. Riskli dosya işlemleri burada onayına sunulur.</div>}
            {ag.pending.map((p) => (
              <div key={p.id} className="rounded-xl border border-white/[.08] bg-white/[.03] p-3">
                <div className="flex gap-3"><FileText size={26} className="shrink-0 text-amber-300" /><div className="flex-1 text-[0.8rem] leading-snug">{p.title}</div><button onClick={() => setDetail(detail === p.id ? null : p.id)} className="self-start text-[var(--ink-dim)]"><Info size={15} /></button></div>
                {detail === p.id && <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap rounded-md bg-black/30 p-2 text-[0.64rem] text-[var(--ink-dim)]">{p.detail}</pre>}
                <div className="mt-2.5 flex gap-2">
                  <button className="btn btn-primary flex-1 !h-[2rem]" onClick={() => approve(p.id)}><Check size={14} />{p.tool === "move_files" ? "Taşı" : p.tool === "delete_files" ? "Sil" : "Uygula"}</button>
                  <button className="btn flex-1 !h-[2rem]" onClick={() => reject(p.id)}><X size={14} />İptal</button>
                  <button className="btn flex-1 !h-[2rem]" onClick={() => setDetail(detail === p.id ? null : p.id)}><ListChecks size={14} />Ayrıntılar</button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
