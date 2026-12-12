import { BellOff, ChevronLeft, ChevronRight, FileClock, Info, LifeBuoy, Monitor, Moon, Paintbrush, Settings2, ShieldCheck, Volume2, VolumeX, Wifi, X, Bluetooth, BatteryCharging, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { bridge } from "../lib/bridge";
import { sources, useSource } from "../lib/data";
import { dismissNotice, pushNotice, useNotices } from "../lib/store";
import { relTime } from "../lib/classify";
import { ui, useUI } from "../lib/ui";
import { cn } from "../utils/cn";
import { Bar, Toggle } from "./ui";
import { askConfirm } from "./Dialog";

async function openWinSettings(uri: string) {
  const r = await bridge.openSettings(uri);
  if (!r.ok) pushNotice({ level: "warn", title: "Windows ayarı açılamadı", body: r.error });
  ui.closePopover();
}

function Row({ icon: Icon, title, sub, right, onClick }: { icon: React.ElementType; title: string; sub?: string; right?: React.ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2", onClick && "hov")}>
      <Icon size={18} strokeWidth={1.6} className="text-[var(--ink-dim)]" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[0.82rem]">{title}</div>
        {sub && <div className="truncate text-[0.68rem] text-[var(--ink-mute)]">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

function Calendar() {
  const [d, setD] = useState(() => new Date());
  const today = new Date();
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => i - lead + 1);
  return (
    <div className="p-3">
      <div className="mb-2 flex items-center">
        <div className="text-[0.9rem] font-medium capitalize">{d.toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}</div>
        <button className="btn ml-auto h-7 w-7 !px-0" onClick={() => setD(new Date(d.getFullYear(), d.getMonth() - 1, 1))}><ChevronLeft size={14} /></button>
        <button className="btn ml-1 h-7 w-7 !px-0" onClick={() => setD(new Date(d.getFullYear(), d.getMonth() + 1, 1))}><ChevronRight size={14} /></button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[0.72rem]">
        {["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"].map((x) => <div key={x} className="pb-1 text-[var(--ink-mute)]">{x}</div>)}
        {cells.map((n, i) => {
          const valid = n >= 1 && n <= days;
          const isToday = valid && n === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
          return <div key={i} className={cn("mx-auto grid h-7 w-7 place-items-center rounded-full", !valid && "opacity-0", isToday && "bg-[var(--accent)] font-semibold text-white")}>{valid ? n : ""}</div>;
        })}
      </div>
      <button className="btn mt-3 w-full" onClick={() => openWinSettings("ms-settings:dateandtime")}><ExternalLink size={13} />Tarih ve saat ayarları</button>
    </div>
  );
}

function SoundPanel() {
  const status = useSource(sources.status);
  const [v, setV] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const vol = v ?? status?.volume ?? 0;
  const change = (n: number) => {
    setV(n);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const r = await bridge.setVolume(n);
      if (!r.ok) pushNotice({ level: "warn", title: "Ses ayarlanamadı", body: r.error });
      await sources.status.refresh();
      setV(null);
    }, 60);
  };
  return (
    <div className="p-3">
      <div className="mb-3 flex items-center gap-3">
        <button className="btn h-8 w-8 !px-0" onClick={async () => { await bridge.setMuted(!status?.muted); sources.status.refresh(); }}>
          {status?.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <input type="range" min={0} max={100} value={vol} onChange={(e) => change(+e.target.value)} className="h-1 flex-1" />
        <span className="w-8 text-right text-[0.8rem] tabular-nums">{vol}</span>
      </div>
      <div className="mb-1 px-1 text-[0.7rem] uppercase tracking-wider text-[var(--ink-mute)]">Çıkış aygıtı</div>
      {(status?.outputDevices ?? []).map((d) => (
        <Row key={d} icon={Volume2} title={d} right={d === status?.outputDevice ? <span className="text-[0.65rem] text-[var(--accent)]">Etkin</span> : undefined}
          onClick={async () => {
            const r = await bridge.setOutputDevice(d);
            if (!r.ok) { pushNotice({ level: "warn", title: "Çıkış aygıtı değiştirilemedi", body: r.error }); openWinSettings("ms-settings:sound"); }
            else sources.status.refresh();
          }} />
      ))}
      <button className="btn mt-2 w-full" onClick={() => openWinSettings("ms-settings:sound")}><ExternalLink size={13} />Ses ayarları</button>
    </div>
  );
}

function Panel({ kind }: { kind: NonNullable<ReturnType<typeof useUI>["popover"]> }) {
  const status = useSource(sources.status);
  const notices = useNotices();
  if (kind === "wifi")
    return (
      <div className="p-2">
        <Row icon={Wifi} title={status?.wifi ? (status.wifi.on ? status.wifi.ssid ?? "Bağlı" : "Wi-Fi kapalı") : "Wi-Fi bulunamadı"} sub="Wi-Fi" right={<Toggle on={!!status?.wifi?.on} onChange={async () => { const r = await bridge.toggleRadio("wifi"); if (!r.ok) { pushNotice({ level: "warn", title: "Wi-Fi değiştirilemedi", body: r.error }); openWinSettings("ms-settings:network-wifi"); } else sources.status.refresh(); }} />} />
        <Row icon={Bluetooth} title="Bluetooth" sub={status?.bluetooth ? (status.bluetooth.on ? "Açık" : "Kapalı") : "Algılanamadı"} right={<Toggle on={!!status?.bluetooth?.on} onChange={async () => { const r = await bridge.toggleRadio("bluetooth"); if (!r.ok) { pushNotice({ level: "warn", title: "Bluetooth değiştirilemedi", body: r.error }); openWinSettings("ms-settings:bluetooth"); } else sources.status.refresh(); }} />} />
        <button className="btn m-1 mt-2 w-[calc(100%-0.5rem)]" onClick={() => openWinSettings("ms-settings:network")}><ExternalLink size={13} />Ağ ayarları</button>
      </div>
    );
  if (kind === "sound") return <SoundPanel />;
  if (kind === "battery")
    return (
      <div className="p-3">
        <div className="mb-2 flex items-center gap-3">
          <BatteryCharging size={22} className="text-emerald-300" />
          <div><div className="text-[1.2rem] font-semibold leading-none">{status?.battery ? `%${status.battery.level}` : "Pil yok"}</div>
            <div className="text-[0.7rem] text-[var(--ink-mute)]">{status?.battery ? (status.battery.charging ? "Şarj oluyor" : "Pilde") : "Bu cihazda pil algılanmadı"}</div></div>
        </div>
        {status?.battery && <Bar value={status.battery.level} from="#34d399" to="#22d3ee" />}
        <button className="btn mt-3 w-full" onClick={() => openWinSettings("ms-settings:batterysaver")}><ExternalLink size={13} />Pil ayarları</button>
      </div>
    );
  if (kind === "notif")
    return (
      <div className="p-2">
        <div className="flex items-center justify-between px-2 pb-2 pt-1">
          <span className="text-[0.9rem] font-medium">Bildirimler</span>
          {notices.length > 0 && <button className="text-[0.72rem] text-[var(--ink-dim)] hover:text-white" onClick={() => dismissNotice()}>Tümünü temizle</button>}
        </div>
        <div className="max-h-[18rem] space-y-1 overflow-y-auto pr-0.5">
          {notices.length === 0 && <div className="py-6 text-center text-[0.78rem] text-[var(--ink-mute)]">Yeni bildirim yok</div>}
          {notices.map((n) => (
            <div key={n.id} className="group relative rounded-lg border border-white/[.07] bg-white/[.03] p-2.5 pr-7">
              <div className={cn("text-[0.8rem] font-medium", n.level === "error" && "text-rose-300", n.level === "warn" && "text-amber-300")}>{n.title}</div>
              {n.body && <div className="mt-0.5 text-[0.72rem] leading-snug text-[var(--ink-dim)]">{n.body}</div>}
              <div className="mt-1 text-[0.62rem] text-[var(--ink-mute)]">{relTime(n.time)}</div>
              <button className="absolute right-2 top-2 text-[var(--ink-mute)] hover:text-white" onClick={() => dismissNotice(n.id)}><X size={13} /></button>
            </div>
          ))}
        </div>
        <div className="mt-2 border-t border-white/[.07] pt-1">
          <Row icon={status?.dnd ? BellOff : Moon} title="Rahatsız etme" right={<Toggle on={!!status?.dnd} onChange={async (v) => { await bridge.setDnd(v); sources.status.refresh(); }} />} />
          <button className="btn m-1 w-[calc(100%-0.5rem)]" onClick={() => openWinSettings("ms-settings:notifications")}><ExternalLink size={13} />Windows bildirim ayarları</button>
        </div>
      </div>
    );
  if (kind === "clock") return <Calendar />;
  if (kind === "user")
    return (
      <div className="p-1.5">
        <Row icon={Paintbrush} title="Kişiselleştir" onClick={() => ui.settings(true, "gorunum")} />
        <Row icon={Settings2} title="MOG ayarları" onClick={() => ui.settings(true, "sistem")} />
        <Row icon={Monitor} title="Klasik masaüstüne dön" sub="Windows masaüstünü ve görev çubuğunu geri getirir" onClick={async () => { if (await askConfirm("Klasik masaüstüne dönülsün mü?", "MOG kapatılır; Windows masaüstü ve görev çubuğu geri getirilir.")) { const r = await bridge.restoreClassic(); if (!r.ok) pushNotice({ level: "warn", title: "Klasik masaüstü", body: r.error }); } ui.closePopover(); }} />
        <Row icon={ShieldCheck} title="Güvenli modda yeniden başlat" onClick={async () => { const r = await bridge.safeMode(); if (!r.ok) pushNotice({ level: "warn", title: "Güvenli mod", body: r.error }); ui.closePopover(); }} />
        <Row icon={FileClock} title="Hata günlüklerini aç" onClick={async () => { const r = await bridge.openLogs(); if (!r.ok) pushNotice({ level: "warn", title: "Günlükler", body: r.error }); ui.closePopover(); }} />
        <Row icon={Info} title="Hakkında" onClick={() => ui.settings(true, "hakkinda")} />
        <Row icon={LifeBuoy} title="Acil durum: Ctrl+Alt+Shift+Esc" sub="MOG'u kapatıp klasik masaüstünü açar" />
      </div>
    );
  return null;
}

export function Popovers() {
  const u = useUI();
  useEffect(() => {
    if (!u.popover) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && ui.closePopover();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [u.popover]);
  if (!u.popover || u.popover === "hidden") return null;
  const w = u.popover === "clock" ? "w-[18.5rem]" : u.popover === "notif" ? "w-[21rem]" : "w-[20rem]";
  return (
    <div className="fixed inset-0 z-[90]" onMouseDown={() => ui.closePopover()}>
      <div className={cn("glass-pop pop absolute right-[1rem] top-[3.4rem]", w)} onMouseDown={(e) => e.stopPropagation()}>
        <Panel kind={u.popover} />
      </div>
    </div>
  );
}

/** Son bildirimi kısa süre toast olarak gösterir (hata nedenleri görünür kalsın). */
export function Toasts() {
  const notices = useNotices();
  const [shown, setShown] = useState<string | null>(null);
  const last = notices[0];
  useEffect(() => {
    if (!last) return;
    setShown(last.id);
    const t = setTimeout(() => setShown((s) => (s === last.id ? null : s)), 6000);
    return () => clearTimeout(t);
  }, [last?.id]);
  if (!last || shown !== last.id) return null;
  return (
    <div className="glass-pop pop pointer-events-auto fixed right-4 top-[3.6rem] z-[120] w-[21rem] p-3" onClick={() => setShown(null)}>
      <div className={cn("text-[0.82rem] font-medium", last.level === "error" && "text-rose-300", last.level === "warn" && "text-amber-300")}>{last.title}</div>
      {last.body && <div className="mt-0.5 text-[0.72rem] leading-snug text-[var(--ink-dim)]">{last.body}</div>}
    </div>
  );
}
