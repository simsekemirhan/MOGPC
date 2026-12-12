import { Check, ImagePlus, Info, Layers, Monitor, Paintbrush, PanelBottom, RotateCcw, Settings2, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_VERSION, bridge, isNative } from "../lib/bridge";
import { sources, useSource } from "../lib/data";
import { ACCENTS, WALLPAPERS, defaultSettings, monitorId, patchMonitor, patchSettings, pushNotice, resetSettings, useSettings } from "../lib/store";
import { ui, useUI, type SettingsTab } from "../lib/ui";
import { cn } from "../utils/cn";
import { askConfirm } from "./Dialog";
import { Toggle } from "./ui";

const TABS: [SettingsTab, string, LucideIcon][] = [
  ["gorunum", "Görünüm", Paintbrush],
  ["cubuklar", "Çubuklar", PanelBottom],
  ["monitorler", "Monitörler", Monitor],
  ["sistem", "Sistem", Settings2],
  ["hakkinda", "Hakkında", Info],
];

const Row = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
  <div className="flex items-center gap-3 py-2"><div className="min-w-0 flex-1"><div className="text-[0.82rem]">{title}</div>{sub && <div className="text-[0.68rem] leading-snug text-[var(--ink-mute)]">{sub}</div>}</div>{children}</div>
);
const Slider = ({ v, min, max, step, onChange, fmt }: { v: number; min: number; max: number; step: number; onChange: (n: number) => void; fmt?: (n: number) => string }) => (
  <div className="flex w-[11rem] items-center gap-2"><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => onChange(+e.target.value)} className="h-1 flex-1" /><span className="w-10 text-right text-[0.72rem] tabular-nums text-[var(--ink-dim)]">{fmt ? fmt(v) : v}</span></div>
);
const Select = ({ v, opts, onChange }: { v: string; opts: [string, string][]; onChange: (v: string) => void }) => (
  <select value={v} onChange={(e) => onChange(e.target.value)} className="field h-[2rem] px-2 text-[0.78rem] outline-none [&>option]:bg-[#12162c]">{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
);

function WallpaperGrid({ value, onPick, onCustom, custom }: { value: string; onPick: (id: string) => void; onCustom: () => void; custom?: string }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {WALLPAPERS.map((w) => (
        <button key={w.id} onClick={() => onPick(w.id)} className={cn("relative h-[3.9rem] overflow-hidden rounded-lg border-2", value === w.id ? "border-[var(--accent)]" : "border-transparent hover:border-white/25")} style={{ background: w.css }} title={w.name}>
          {value === w.id && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-[var(--accent)]"><Check size={10} strokeWidth={3} /></span>}
          <span className="absolute inset-x-0 bottom-0 bg-black/50 py-0.5 text-center text-[0.6rem]">{w.name}</span>
        </button>
      ))}
      <button onClick={onCustom} className={cn("relative grid h-[3.9rem] place-items-center overflow-hidden rounded-lg border-2 border-dashed bg-white/[.04]", value === "custom" ? "border-[var(--accent)]" : "border-white/20 hover:border-white/40")} style={custom && value === "custom" ? { background: `url("${custom}") center/cover` } : undefined}>
        <span className="flex flex-col items-center gap-0.5 rounded bg-black/40 px-1.5 text-[0.62rem]"><ImagePlus size={15} />Özel görsel</span>
      </button>
    </div>
  );
}

export function SettingsPanel() {
  const u = useUI();
  const s = useSettings();
  const mons = useSource(sources.monitors) ?? [];
  const stats = useSource(sources.stats);
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [upd, setUpd] = useState("");
  useEffect(() => { if (u.settings) bridge.autostart().then(setAutostart); }, [u.settings]);
  useEffect(() => {
    if (!u.settings) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && ui.settings(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [u.settings]);
  if (!u.settings) return null;
  const tab = u.settingsTab;
  const pickWall = async (monitor?: string) => {
    const d = await bridge.pickImage();
    if (!d) return;
    if (d.length > 3_500_000 && !isNative) return pushNotice({ level: "warn", title: "Görsel çok büyük", body: "Önizleme modunda en fazla ~3 MB görsel saklanabilir." });
    if (monitor) patchMonitor(monitor, { wallpaper: "custom", customWallpaper: d });
    else patchSettings({ wallpaper: "custom", customWallpaper: d });
  };

  return (
    <div className="fixed inset-0 z-[110]" onMouseDown={() => ui.settings(false)}>
      <aside className="glass-pop absolute bottom-3 right-3 top-[3.6rem] flex w-[31rem] flex-col !rounded-[1rem] fade" onMouseDown={(e) => e.stopPropagation()} style={{ animation: "pageInR .25s ease-out both" }}>
        <div className="flex items-center gap-2 px-5 pt-4"><Layers size={18} className="text-[var(--accent)]" /><h2 className="text-[1.1rem] font-semibold">MOG Ayarları</h2><button className="ml-auto grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10" onClick={() => ui.settings(false)}><X size={16} /></button></div>
        <div className="mt-3 flex gap-1 border-b border-white/10 px-4">
          {TABS.map(([id, l, I]) => <button key={id} onClick={() => ui.settings(true, id)} className={cn("flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[0.78rem]", tab === id ? "border-[var(--accent)] text-white" : "border-transparent text-[var(--ink-dim)] hover:text-white")}><I size={14} />{l}</button>)}
        </div>
        <div className="min-h-0 flex-1 divide-y divide-white/[.06] overflow-y-auto px-5 py-3">
          {tab === "gorunum" && (
            <>
              <div className="pb-3"><div className="mb-2 text-[0.8rem] font-medium">Duvar kâğıdı</div><WallpaperGrid value={s.wallpaper} custom={s.customWallpaper} onPick={(id) => patchSettings({ wallpaper: id })} onCustom={() => pickWall()} /></div>
              <div className="py-1">
                <Row title="Tema"><Select v={s.theme} opts={[["navy", "Lacivert"], ["graphite", "Antrasit"], ["violet", "Mor"]]} onChange={(v) => patchSettings({ theme: v as never })} /></Row>
                <Row title="Vurgu rengi"><div className="flex gap-1.5">{ACCENTS.map((c) => <button key={c} onClick={() => patchSettings({ accent: c })} className={cn("h-6 w-6 rounded-full ring-2", s.accent === c ? "ring-white" : "ring-transparent")} style={{ background: c }} />)}<input type="color" value={s.accent} onChange={(e) => patchSettings({ accent: e.target.value })} className="h-6 w-6 cursor-pointer rounded-full bg-transparent" title="Özel renk" /></div></Row>
                <Row title="Panel şeffaflığı" sub="Düşük değer daha saydam"><Slider v={s.panelOpacity} min={0.2} max={0.95} step={0.01} onChange={(n) => patchSettings({ panelOpacity: n })} fmt={(n) => `%${Math.round(n * 100)}`} /></Row>
                <Row title="Bulanıklık" sub="Oyun modunda otomatik azalır"><Slider v={s.blur} min={0} max={36} step={1} onChange={(n) => patchSettings({ blur: n })} fmt={(n) => `${n}px`} /></Row>
                <Row title="Köşe yuvarlaklığı"><Slider v={s.radius} min={4} max={26} step={1} onChange={(n) => patchSettings({ radius: n })} fmt={(n) => `${n}px`} /></Row>
                <Row title="Simge boyutu"><Slider v={s.iconSize} min={32} max={56} step={1} onChange={(n) => patchSettings({ iconSize: n })} fmt={(n) => `${n}px`} /></Row>
                <Row title="Arayüz ölçeği" sub="Ekran çözünürlüğüne göre otomatik ölçeklenir; buradan ince ayar yapılır"><Slider v={s.uiScale} min={0.8} max={1.4} step={0.02} onChange={(n) => patchSettings({ uiScale: n })} fmt={(n) => `%${Math.round(n * 100)}`} /></Row>
              </div>
            </>
          )}
          {tab === "cubuklar" && (
            <div className="py-1">
              <Row title="Üst çubuğu otomatik gizle" sub="Fare ekranın üst kenarına gelince açılır"><Toggle on={s.topbarAutoHide} onChange={(v) => patchSettings({ topbarAutoHide: v })} /></Row>
              <Row title="Alt çubuğu otomatik gizle" sub="Fare alt kenara gelince açılır; her monitörde bağımsız"><Toggle on={s.taskbarAutoHide} onChange={(v) => patchSettings({ taskbarAutoHide: v })} /></Row>
              <Row title="Alt çubuk konumu"><Select v={s.taskbarPosition} opts={[["bottom", "Alt"], ["top", "Üst"]]} onChange={(v) => patchSettings({ taskbarPosition: v as never })} /></Row>
              <Row title="Alt çubuk boyutu"><Slider v={s.taskbarSize} min={0.8} max={1.4} step={0.02} onChange={(n) => patchSettings({ taskbarSize: n })} fmt={(n) => `%${Math.round(n * 100)}`} /></Row>
              <Row title="Medya denetimi"><Toggle on={s.showMedia} onChange={(v) => patchSettings({ showMedia: v })} /></Row>
              <Row title="MOG Alt+Tab" sub="Kapatırsan standart Windows Alt+Tab kullanılır"><Toggle on={s.customAltTab} onChange={(v) => patchSettings({ customAltTab: v })} /></Row>
              <Row title="Oyun modu" sub="Tam ekran uygulama/oyun algılanınca çubuklar gizlenir, animasyonlar ve yoklama durur"><Toggle on={s.gameMode} onChange={(v) => { patchSettings({ gameMode: v }); bridge.setGameMode(v); }} /></Row>
            </div>
          )}
          {tab === "monitorler" && (
            <div className="space-y-3 py-1">
              <p className="text-[0.72rem] leading-snug text-[var(--ink-mute)]">Bağlı monitörler otomatik algılanır. Her monitörün masaüstü, çubukları, menüleri, duvar kâğıdı ve uygulama düzeni bağımsızdır. Bağlantı değişince düzen otomatik güncellenir.</p>
              {mons.map((m) => {
                const mp = s.monitors[m.id] ?? {};
                return (
                  <div key={m.id} className={cn("rounded-xl border p-3", m.id === monitorId ? "border-[rgb(var(--accent-rgb)/.5)] bg-[rgb(var(--accent-rgb)/.07)]" : "border-white/10")}>
                    <div className="flex items-center gap-2"><Monitor size={16} /><b className="text-[0.84rem]">{m.label}</b>{m.primary && <span className="rounded bg-white/10 px-1.5 text-[0.6rem]">Ana</span>}{m.id === monitorId && <span className="rounded bg-[rgb(var(--accent-rgb)/.4)] px-1.5 text-[0.6rem]">Bu pencere</span>}<span className="ml-auto text-[0.7rem] text-[var(--ink-dim)]">{m.width}×{m.height} • %{Math.round(m.scale * 100)}</span></div>
                    <div className="mt-2.5"><div className="mb-1.5 text-[0.72rem] text-[var(--ink-dim)]">Bu monitörün duvar kâğıdı</div>
                      <WallpaperGrid value={mp.wallpaper ?? s.wallpaper} custom={mp.customWallpaper} onPick={(id) => patchMonitor(m.id, { wallpaper: id })} onCustom={() => pickWall(m.id)} /></div>
                    <div className="mt-2.5 flex items-center gap-2 text-[0.74rem] text-[var(--ink-dim)]">Uygulama düzeni: {mp.appIds ? `${mp.appIds.length} uygulama atanmış` : "tüm uygulamalar"}{mp.appIds && <button className="btn !h-[1.6rem] ml-auto" onClick={() => patchMonitor(m.id, { appIds: undefined })}>Sıfırla</button>}</div>
                  </div>
                );
              })}
              {mons.length === 0 && <div className="text-[0.78rem] text-[var(--ink-mute)]">Monitör bilgisi yükleniyor…</div>}
            </div>
          )}
          {tab === "sistem" && (
            <div className="py-1">
              <Row title="Windows ile başlat" sub={isNative ? "Oturum açılınca MOG otomatik çalışır" : "Yalnızca kurulu Windows sürümünde"}><Toggle on={!!autostart} disabled={!isNative} onChange={async (v) => { setAutostart(await bridge.autostart(v)); }} /></Row>
              <Row title="Klasik masaüstüne dön" sub="MOG kapanır; Windows masaüstü ve görev çubuğu geri gelir"><button className="btn" onClick={async () => { if (await askConfirm("Klasik masaüstüne dönülsün mü?")) { const r = await bridge.restoreClassic(); if (!r.ok) pushNotice({ level: "warn", title: "Klasik masaüstü", body: r.error }); } }}>Geri dön</button></Row>
              <Row title="Güvenli mod" sub="Özel masaüstü olmadan, yalnızca MOG penceresi açılır"><button className="btn" onClick={async () => { const r = await bridge.safeMode(); if (!r.ok) pushNotice({ level: "warn", title: "Güvenli mod", body: r.error }); }}>Başlat</button></Row>
              <Row title="Hata günlükleri" sub="Çökme ve hata kayıtları"><button className="btn" onClick={async () => { const r = await bridge.openLogs(); if (!r.ok) pushNotice({ level: "warn", title: "Günlükler", body: r.error }); }}>Klasörü aç</button></Row>
              <Row title="Güncelleme" sub={upd || "GitHub Releases üzerinden otomatik güncelleme"}><button className="btn" onClick={async () => { setUpd("Denetleniyor…"); const r = await bridge.checkUpdate(); setUpd(r.message); }}>Denetle</button></Row>
              <Row title="MOG kaynak kullanımı" sub="Hedef: iki monitör dahil toplam < 500 MB, boşta CPU %0–2"><span className="text-[0.78rem] tabular-nums">{stats ? `${stats.mogMemMB} MB • %${stats.mogCpu.toFixed(1)}` : "—"}</span></Row>
              <Row title="Ayarları varsayılana döndür"><button className="btn" onClick={async () => { if (await askConfirm("Tüm kişiselleştirmeler sıfırlansın mı?", "Duvar kâğıdı, sabitlemeler, kategoriler ve koleksiyonlar sıfırlanır.")) resetSettings(); }}><RotateCcw size={13} />Sıfırla</button></Row>
              <Row title="Acil durum kısayolu" sub="Ctrl + Alt + Shift + Esc → MOG kapanır, klasik masaüstü açılır"><span /></Row>
            </div>
          )}
          {tab === "hakkinda" && (
            <div className="space-y-2 py-2 text-[0.8rem] leading-relaxed">
              <div className="text-[1.05rem] font-semibold">MOG v{APP_VERSION}</div>
              <div className="text-[var(--ink-dim)]">Çalışma modu: <b className="text-white">{isNative ? "Windows (Electron)" : "Tarayıcı önizlemesi"}</b></div>
              {!isNative && <p className="rounded-lg border border-amber-300/25 bg-amber-400/[.07] p-3 text-[0.76rem] text-amber-100">Önizleme modunda uygulama, oyun, dosya, pencere ve sistem verileri örnek çalışma alanından gelir; program başlatma, ses ve Wi-Fi gibi Windows işlevleri çalışmaz ve nedeni belirtilir. Gerçek veriler yalnızca paketlenmiş Windows sürümünde kullanılır.</p>}
              <div className="text-[var(--ink-dim)]">Varsayılan ayarlar ve durum için docs/DURUM.md dosyasına bak.</div>
              <button className="btn" onClick={() => patchSettings({ ...defaultSettings, onboarded: true })}>Görünümü varsayılana al</button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
