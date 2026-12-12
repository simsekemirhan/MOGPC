import { AppWindow, Folder, Gamepad2, Home, LayoutGrid, Search, Settings, Sparkles, X, Power, Layers } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { launchApp, launchGame, send } from "../lib/agent";
import { bridge } from "../lib/bridge";
import { classify } from "../lib/classify";
import { sources, useAppModel, useGames, useSource } from "../lib/data";
import { fileOps } from "../lib/fileops";
import { getSettings, pushNotice, useSettings } from "../lib/store";
import { PAGES, type Classified } from "../lib/types";
import { go, ui, useUI } from "../lib/ui";
import { cn } from "../utils/cn";
import { AppIcon } from "./AppIcon";
import { FileGlyph, GameCover } from "./FileIcon";
import { Kbd } from "./ui";

/* ---------------- Her yerde ara (Ctrl+K) ---------------- */
interface Hit { key: string; label: string; sub: string; icon: React.ReactNode; run: () => void }

export function SearchOverlay() {
  const u = useUI();
  const m = useAppModel();
  const games = useGames() ?? [];
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const [files, setFiles] = useState<Classified[]>([]);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!u.search) return;
    setQ(""); setIdx(0);
    setTimeout(() => ref.current?.focus(), 30);
    bridge.fs.recent(400).then((l) => setFiles(l.map(classify)));
  }, [u.search]);

  const hits: Hit[] = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    const out: Hit[] = [];
    PAGES.filter((p) => p.label.toLowerCase().includes(n)).forEach((p) => out.push({ key: "p" + p.id, label: p.label, sub: "Sayfa", icon: <Home size={18} />, run: () => go(p.id) }));
    m.apps.filter((a) => a.name.toLowerCase().includes(n)).slice(0, 6).forEach((a) => out.push({ key: "a" + a.id, label: a.name, sub: `Uygulama • ${a.category}`, icon: <AppIcon iconKey={a.iconKey} iconData={a.iconData} category={a.category} size={26} />, run: () => launchApp(a) }));
    games.filter((g) => g.name.toLowerCase().includes(n)).slice(0, 4).forEach((g) => out.push({ key: "g" + g.id, label: g.name, sub: `Oyun • ${g.platform}`, icon: <GameCover g={g} className="h-7 w-5 rounded" />, run: () => launchGame(g) }));
    files.filter((f) => f.name.toLowerCase().includes(n)).slice(0, 8).forEach((f) => out.push({ key: "f" + f.path, label: f.name, sub: `${f.label} • ${f.path}`, icon: <FileGlyph e={f} size={26} />, run: () => fileOps.open(f) }));
    [["MOG ayarları", () => ui.settings(true, "sistem")], ["Kişiselleştir", () => ui.settings(true, "gorunum")]].filter(([l]) => (l as string).toLowerCase().includes(n)).forEach(([l, r]) => out.push({ key: "s" + l, label: l as string, sub: "Ayar", icon: <Settings size={18} />, run: r as () => void }));
    out.push({ key: "ai", label: `Gemini'ye sor: “${q.trim()}”`, sub: "Yapay zekâ", icon: <Sparkles size={18} className="text-[#a99bff]" />, run: () => { send(q.trim()); go("ai"); } });
    return out;
  }, [q, m.apps, games, files]);

  if (!u.search) return null;
  const close = () => ui.search(false);
  const run = (h?: Hit) => { if (!h) return; close(); h.run(); };
  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/35 pt-[14vh] fade" onMouseDown={close}>
      <div className="glass-pop pop w-[38rem] overflow-hidden" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex h-[3.2rem] items-center gap-3 border-b border-white/10 px-4">
          <Search size={18} className="text-[var(--ink-dim)]" />
          <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }} placeholder="Uygulama, oyun, dosya veya sayfa ara…"
            onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, hits.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); } else if (e.key === "Enter") run(hits[idx]); else if (e.key === "Escape") close(); }}
            className="flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-[var(--ink-mute)]" />
          <Kbd>Esc</Kbd>
        </div>
        <div className="max-h-[24rem] overflow-y-auto p-1.5">
          {!q.trim() && <div className="py-8 text-center text-[0.8rem] text-[var(--ink-mute)]">Yazmaya başla. Uygulamalar, oyunlar, son dosyalar ve ayarlar aranır.</div>}
          {hits.map((h, i) => (
            <button key={h.key} onMouseEnter={() => setIdx(i)} onClick={() => run(h)} className={cn("flex h-[2.7rem] w-full items-center gap-3 rounded-lg px-3 text-left", i === idx && "bg-[rgb(var(--accent-rgb)/.25)]")}>
              <span className="grid w-7 place-items-center">{h.icon}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[0.84rem]">{h.label}</span><span className="block truncate text-[0.68rem] text-[var(--ink-mute)]">{h.sub}</span></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Başlat menüsü ---------------- */
export function StartMenu() {
  const u = useUI();
  const m = useAppModel();
  const s = useSettings();
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  useEffect(() => { if (u.start) { setQ(""); setAll(false); } }, [u.start]);
  if (!u.start) return null;
  const close = () => ui.start(false);
  const pins = [...new Map([...m.taskbarPins, ...m.homePins].map((a) => [a.id, a])).values()];
  const list = (q || all ? m.apps : pins).filter((a) => a.name.toLowerCase().includes(q.toLowerCase()));
  const recent = s.recentApps.slice(0, 4).map((i) => m.byId.get(i)).filter(Boolean);
  return (
    <div className="fixed inset-0 z-[100]" onMouseDown={close}>
      <div className="glass-pop pop absolute bottom-[5.6rem] left-1/2 flex h-[34rem] w-[30rem] -translate-x-1/2 flex-col p-4" onMouseDown={(e) => e.stopPropagation()}>
        <div className="field flex h-[2.4rem] items-center gap-2 px-3"><Search size={15} className="text-[var(--ink-dim)]" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter" && list[0]) { launchApp(list[0]); close(); } }} placeholder="Uygulama ara" className="flex-1 bg-transparent text-[0.84rem] outline-none placeholder:text-[var(--ink-mute)]" /></div>
        <div className="mb-2 mt-4 flex items-center text-[0.8rem] font-medium">{q ? "Sonuçlar" : all ? "Tüm uygulamalar" : "Sabitlenenler"}<button className="btn ml-auto !h-[1.7rem]" onClick={() => setAll(!all)}>{all ? "Sabitlenenler" : "Tüm uygulamalar"}</button></div>
        <div className="grid min-h-0 flex-1 grid-cols-6 content-start gap-y-1 overflow-y-auto">
          {list.map((a) => (
            <button key={a.id} onClick={() => { launchApp(a); close(); }} className="flex flex-col items-center gap-1 rounded-lg p-1.5 hover:bg-white/10" title={a.name}>
              <AppIcon iconKey={a.iconKey} iconData={a.iconData} category={a.category} size={34} /><span className="w-full truncate text-center text-[0.66rem]">{a.name}</span>
            </button>
          ))}
          {m.ready && list.length === 0 && <div className="col-span-6 py-8 text-center text-[0.78rem] text-[var(--ink-mute)]">Uygulama bulunamadı</div>}
        </div>
        {!q && !all && recent.length > 0 && <div className="mt-2 border-t border-white/10 pt-2 text-[0.72rem] text-[var(--ink-dim)]">Son kullanılan: {recent.map((a) => a!.name).join(", ")}</div>}
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
          <button className="btn" onClick={() => { go("apps"); close(); }}><LayoutGrid size={14} />Uygulamalar</button>
          <button className="btn" onClick={async () => { const r = await bridge.openSettings("winkey:"); if (!r.ok) pushNotice({ level: "warn", title: "Windows Başlat menüsü", body: r.error }); close(); }}><AppWindow size={14} />Windows Başlat</button>
          <button className="btn" onClick={() => { ui.settings(true, "sistem"); }}><Settings size={14} /></button>
          <button className="btn ml-auto" title="Güç seçenekleri (Windows ayarları)" onClick={async () => { const r = await bridge.openSettings("ms-settings:powersleep"); if (!r.ok) pushNotice({ level: "warn", title: "Güç ayarları", body: r.error }); }}><Power size={14} /></button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Alt+Tab ---------------- */
export function Switcher() {
  const s = useSettings();
  const u = useUI();
  const wins = useSource(sources.windows) ?? [];
  const m = useAppModel();
  const [i, setI] = useState(0);
  const list = useMemo(() => [...wins].sort((a, b) => Number(b.focused) - Number(a.focused)), [wins]);
  const idxRef = useRef(0);
  idxRef.current = i;

  useEffect(() => {
    const commit = async () => {
      const w = list[idxRef.current];
      ui.switcher(false);
      if (w) await bridge.windowAction(w.id, "focus");
    };
    const down = (e: KeyboardEvent) => {
      if (!getSettings().customAltTab) return;
      const trigger = e.key === "Tab" && (e.altKey || (e.ctrlKey && e.altKey));
      if (trigger) {
        e.preventDefault();
        sources.windows.refresh();
        if (!u.switcher) { ui.switcher(true); setI(list.length > 1 ? 1 : 0); }
        else setI((x) => (x + (e.shiftKey ? -1 : 1) + Math.max(list.length, 1)) % Math.max(list.length, 1));
      } else if (u.switcher && e.key === "Escape") ui.switcher(false);
      else if (u.switcher && e.key === "ArrowRight") setI((x) => (x + 1) % Math.max(list.length, 1));
      else if (u.switcher && e.key === "ArrowLeft") setI((x) => (x - 1 + list.length) % Math.max(list.length, 1));
      else if (u.switcher && e.key === "Enter") commit();
    };
    const up = (e: KeyboardEvent) => { if (u.switcher && (e.key === "Alt")) commit(); };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    const offs = [
      bridge.onEvent("switcher:open", () => { sources.windows.refresh(); bridge.thumbs(); ui.switcher(true); setI(1); }),
      bridge.onEvent("switcher:next", (d: number) => setI((x) => (x + (d || 1) + Math.max(list.length, 1)) % Math.max(list.length, 1))),
      bridge.onEvent("switcher:commit", commit),
    ];
    return () => { window.removeEventListener("keydown", down, true); window.removeEventListener("keyup", up, true); offs.forEach((o) => o()); };
  }, [u.switcher, list, s.customAltTab]); // eslint-disable-line

  if (!u.switcher) return null;
  return (
    <div className="fixed inset-0 z-[150] flex flex-col items-center justify-center bg-black/45 fade" onMouseDown={() => ui.switcher(false)}>
      <div className="glass-pop pop flex max-w-[92vw] gap-3 overflow-x-auto p-4" onMouseDown={(e) => e.stopPropagation()}>
        {list.length === 0 && <div className="px-10 py-8 text-[0.85rem] text-[var(--ink-dim)]">Açık pencere yok</div>}
        {list.map((w, n) => {
          const app = m.byId.get(w.appId) ?? m.allApps.find((a) => a.name.toLowerCase() === w.appName.toLowerCase());
          return (
            <button key={w.id} onClick={() => { ui.switcher(false); bridge.windowAction(w.id, "focus"); }} onMouseEnter={() => setI(n)}
              className={cn("w-[14.5rem] shrink-0 rounded-xl border p-2.5 text-left transition-all duration-150", n === i ? "scale-[1.04] border-[rgb(var(--accent-rgb)/.8)] bg-[rgb(var(--accent-rgb)/.18)] shadow-[0_0_0_1px_rgb(var(--accent-rgb)/.4),0_16px_40px_rgba(0,0,0,.5)]" : "border-white/10 bg-white/[.03]")}>
              <div className="mb-2 flex items-center gap-2 text-[0.74rem]"><AppIcon iconKey={app?.iconKey} iconData={app?.iconData} category={app?.category} size={18} /><span className="flex-1 truncate">{w.title}</span>{w.minimized && <span className="text-[0.6rem] text-[var(--ink-mute)]">küçük</span>}</div>
              <div className="grid h-[7.2rem] place-items-center overflow-hidden rounded-lg bg-gradient-to-br from-[#161a2c] to-[#0b0d19]">
                {w.thumb ? <img src={w.thumb} alt="" className="h-full w-full object-cover" /> : <div className="flex flex-col items-center gap-1 text-[0.64rem] text-[var(--ink-mute)]"><AppIcon iconKey={app?.iconKey} iconData={app?.iconData} category={app?.category} size={42} />{w.elevated ? "Yönetici penceresi" : "Önizleme yok"}</div>}
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-3 text-[0.7rem] text-[var(--ink-dim)]"><span><Kbd>Alt</Kbd> + <Kbd>Tab</Kbd> gezin</span><span>Alt'ı bırak: seç</span><span><Kbd>Esc</Kbd> iptal</span>
        <button className="underline" onClick={() => { ui.switcher(false); }}><X size={11} className="inline" /> kapat</button><span className="hidden"><Folder /><Gamepad2 /><Layers /></span></div>
    </div>
  );
}
