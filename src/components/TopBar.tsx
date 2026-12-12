import { Battery, BatteryCharging, BatteryLow, BatteryMedium, Bell, ChevronDown, Gamepad2, GitBranch, FolderClosed, Home, LayoutGrid, Search, Sparkles, User, Volume1, Volume2, VolumeX, Wifi, WifiOff, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useSource, sources } from "../lib/data";
import { useNotices, useSettings } from "../lib/store";
import { PAGES, type PageId } from "../lib/types";
import { go, ui, useUI } from "../lib/ui";
import { cn } from "../utils/cn";
import { Kbd } from "./ui";

const ICONS: Record<PageId, LucideIcon> = {
  desktop: Home,
  files: FolderClosed,
  apps: LayoutGrid,
  games: Gamepad2,
  projects: GitBranch,
  ai: Sparkles,
};

export function WinLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <defs>
        <linearGradient id="wl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5cc8ff" /><stop offset="1" stopColor="#1f6fe0" /></linearGradient>
      </defs>
      <path fill="url(#wl)" d="M2 4.2 10.300 3v8H2zM11.300 2.900 22 1.300V11H11.300zM2 12.100h8.300V20L2 18.800zM11.300 12.100H22v9.600l-10.700-1.500z" />
    </svg>
  );
}

export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function TopBar({ onHeight }: { onHeight?: (h: number) => void }) {
  const u = useUI();
  const s = useSettings();
  const now = useClock();
  const status = useSource(sources.status);
  const notices = useNotices();
  void onHeight;
  const time = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const date = `${now.getDate()} ${now.toLocaleDateString("tr-TR", { month: "long" })} ${now.toLocaleDateString("tr-TR", { weekday: "short" })}`;
  const vol = status ? (status.muted || status.volume === 0 ? VolumeX : status.volume < 40 ? Volume1 : Volume2) : Volume2;
  const VolIcon = vol;
  const bat = status?.battery;
  const BatIcon = !bat ? Battery : bat.charging ? BatteryCharging : bat.level < 20 ? BatteryLow : bat.level < 60 ? BatteryMedium : Battery;
  const WifiIcon = status?.wifi && status.wifi.on ? Wifi : WifiOff;

  const trayBtn = (p: Parameters<typeof ui.popover>[0], children: React.ReactNode, cls = "") => (
    <button
      onClick={(e) => ui.popover(p, e.currentTarget.getBoundingClientRect().left)}
      className={cn("relative grid h-8 place-items-center rounded-lg px-2 text-[var(--ink)] hover:bg-white/10", u.popover === p && "bg-white/10", cls)}
    >
      {children}
    </button>
  );

  return (
    <header className="relative z-40 flex h-[3rem] w-full select-none items-center border-b border-white/[.06] bg-[rgb(7_9_22/.55)] pl-[2.1rem] pr-[1.25rem] backdrop-blur-xl" data-bar="top">
      <button onClick={() => ui.start()} title="Başlat" className="mr-[1.15rem] grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10">
        <WinLogo />
      </button>
      <nav className="flex items-center gap-1">
        {PAGES.map((p) => {
          const Icon = ICONS[p.id];
          const active = u.page === p.id;
          return (
            <button
              key={p.id}
              onClick={() => go(p.id)}
              className={cn(
                "flex h-[2.1rem] items-center gap-2 rounded-[0.6rem] border px-3 text-[0.88rem] transition-colors",
                active ? "border-[rgb(var(--accent-rgb)/.55)] bg-[rgb(var(--accent-rgb)/.2)] text-white shadow-[0_0_0_1px_rgb(var(--accent-rgb)/.12)]" : "border-transparent text-[var(--ink)] hover:bg-white/[.07]",
              )}
            >
              <Icon size={17} strokeWidth={1.6} className={active ? "text-white" : "text-[var(--ink-dim)]"} />
              {p.label}
            </button>
          );
        })}
      </nav>

      <button
        onClick={() => ui.search(true)}
        className="field ml-[4.1rem] flex h-[2.15rem] w-[20.1rem] shrink-0 items-center gap-2.5 px-3 text-left text-[0.85rem] text-[var(--ink-dim)] hover:border-white/20 max-[1100px]:hidden"
      >
        <Search size={17} strokeWidth={1.6} className="text-[var(--ink)]" />
        <span className="flex-1">Her yerde ara...</span>
        <Kbd>Ctrl + K</Kbd>
      </button>

      <div className="ml-auto flex items-center gap-0.5">
        {trayBtn("notif", <><Bell size={18} strokeWidth={1.6} />{notices.length > 0 && <span className="absolute right-[0.35rem] top-[0.3rem] h-[0.45rem] w-[0.45rem] rounded-full bg-[var(--accent)] ring-2 ring-[#0a0c1c]" />}</>)}
        {trayBtn("wifi", <WifiIcon size={18} strokeWidth={1.6} />)}
        {trayBtn("sound", <VolIcon size={18} strokeWidth={1.6} />)}
        {trayBtn("battery", <span className="flex items-center gap-1.5 text-[0.8rem]"><BatIcon size={19} strokeWidth={1.6} />{bat ? `${bat.level}%` : ""}</span>)}
        {trayBtn("clock", <span className="px-1 text-right leading-[1.12]"><span className="block text-[0.86rem] font-medium">{time}</span><span className="block text-[0.64rem] text-[var(--ink-dim)]">{date}</span></span>, "ml-1")}
        <button onClick={(e) => ui.popover("user", e.currentTarget.getBoundingClientRect().left)} className="ml-1.5 flex items-center gap-1.5 rounded-lg px-1 py-1 hover:bg-white/10">
          <span className="grid h-[1.85rem] w-[1.85rem] place-items-center rounded-full bg-gradient-to-br from-[#e8b27a] to-[#7a4a2b] ring-1 ring-white/20"><User size={16} className="text-white/90" /></span>
          <ChevronDown size={14} className="text-[var(--ink-dim)]" />
        </button>
      </div>
      <span className="hidden">{s.accent}</span>
    </header>
  );
}
