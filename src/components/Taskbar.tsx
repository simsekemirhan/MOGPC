import { ChevronUp, Monitor, Music2, Pause, Play, SkipBack, SkipForward, Trash2, X, Pin, PinOff, ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { launchApp } from "../lib/agent";
import { APP_VERSION, bridge } from "../lib/bridge";
import { sources, useAppModel, useSource } from "../lib/data";
import { patchSettings, pushNotice, useSettings } from "../lib/store";
import type { AppItem, WinInfo } from "../lib/types";
import { go, ui } from "../lib/ui";
import { cn } from "../utils/cn";
import { AppIcon } from "./AppIcon";
import { openMenu } from "./Menu";
import { WinLogo } from "./TopBar";

export function useReveal(enabled: boolean, edge: "top" | "bottom") {
  const [shown, setShown] = useState(!enabled);
  const hold = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return setShown(true);
    setShown(false);
    const near = (e: MouseEvent) => (edge === "bottom" ? e.clientY >= innerHeight - 3 : e.clientY <= 2);
    const mv = (e: MouseEvent) => {
      if (near(e)) {
        window.clearTimeout(timer.current);
        setShown(true);
      }
    };
    const off = bridge.onEvent("bar:reveal", () => setShown(true));
    window.addEventListener("mousemove", mv);
    return () => {
      window.removeEventListener("mousemove", mv);
      off();
    };
  }, [enabled, edge]);
  return {
    shown,
    hold: (v: boolean) => {
      hold.current = v;
      if (!v && enabled) {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => !hold.current && setShown(false), 700);
      } else if (v) {
        window.clearTimeout(timer.current);
        setShown(true);
      }
    },
  };
}

interface Item { app: AppItem; wins: WinInfo[]; pinned: boolean }

export function Taskbar() {
  const s = useSettings();
  const model = useAppModel();
  const wins = useSource(sources.windows) ?? [];
  const media = useSource(sources.media);
  const monitors = useSource(sources.monitors) ?? [];
  const [hover, setHover] = useState<string | null>(null);
  const [pinnedPreview, setPinnedPreview] = useState<string | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const reveal = useReveal(s.taskbarAutoHide, s.taskbarPosition);

  const items: Item[] = useMemo(() => {
    const groups = new Map<string, WinInfo[]>();
    wins.forEach((w) => groups.set(w.appId, [...(groups.get(w.appId) ?? []), w]));
    const used = new Set<string>();
    const out: Item[] = model.taskbarPins.map((app) => {
      used.add(app.id);
      const byId = groups.get(app.id) ?? wins.filter((w) => w.appName.toLowerCase() === app.name.toLowerCase());
      return { app, wins: byId, pinned: true };
    });
    groups.forEach((ws, id) => {
      if (used.has(id) || out.some((o) => o.wins.some((w) => ws.includes(w)))) return;
      const app = model.byId.get(id) ?? model.allApps.find((a) => a.name.toLowerCase() === ws[0].appName.toLowerCase()) ?? { id, name: ws[0].appName, category: "Araçlar", source: "registry" as const, launch: { type: "path" as const, value: "" } };
      out.push({ app, wins: ws, pinned: false });
    });
    return out;
  }, [wins, model.taskbarPins, model.byId, model.allApps]);

  const act = async (w: WinInfo, a: "focus" | "close" | "minimize" | "maximize" | "restore") => {
    const r = await bridge.windowAction(w.id, a);
    if (!r.ok) pushNotice({ level: "warn", title: `${w.appName}: işlem yapılamadı`, body: r.error });
    sources.windows.refresh();
  };

  const clickItem = async (it: Item) => {
    if (!it.wins.length) {
      const r = await launchApp(it.app);
      if (r.ok) setTimeout(sources.windows.refresh, 900);
      return;
    }
    if (it.wins.length > 1) return setPinnedPreview(pinnedPreview === it.app.id ? null : it.app.id);
    const w = it.wins[0];
    await act(w, w.focused && !w.minimized ? "minimize" : "focus");
  };

  const itemMenu = (e: React.MouseEvent, it: Item) => {
    const idx = model.taskbarPins.findIndex((p) => p.id === it.app.id);
    const ids = model.taskbarPins.map((p) => p.id);
    const move = (d: -1 | 1) => {
      const n = [...ids];
      [n[idx], n[idx + d]] = [n[idx + d], n[idx]];
      patchSettings({ pinned: n });
    };
    openMenu(e, [
      { label: it.wins.length ? "Yeni pencere" : "Aç", icon: ExternalLink, onClick: () => clickItem({ ...it, wins: [] }) },
      it.pinned
        ? { label: "Görev çubuğundan kaldır", icon: PinOff, onClick: () => patchSettings({ pinned: ids.filter((i) => i !== it.app.id) }) }
        : { label: "Görev çubuğuna sabitle", icon: Pin, onClick: () => patchSettings({ pinned: [...ids, it.app.id] }) },
      ...(it.pinned ? [
        { label: "Sola taşı", icon: ArrowLeft, disabled: idx <= 0, onClick: () => move(-1) },
        { label: "Sağa taşı", icon: ArrowRight, disabled: idx >= ids.length - 1, onClick: () => move(1) },
      ] : []),
      ...(it.wins.length && monitors.length > 1 ? [{ divider: true }, { label: "Başka monitöre taşı", icon: Monitor, sub: monitors.map((m, i) => ({ label: m.label, onClick: async () => { for (const w of it.wins) { const r = await bridge.moveWindowToMonitor(w.id, i + 1); if (!r.ok) pushNotice({ level: "warn", title: "Pencere taşınamadı", body: r.error }); } } })) }] : []),
      ...(it.wins.length ? [{ divider: true }, { label: it.wins.length > 1 ? "Tüm pencereleri kapat" : "Pencereyi kapat", icon: X, danger: true, onClick: () => it.wins.forEach((w) => act(w, "close")) }] : []),
    ]);
  };

  const enter = (id: string) => {
    window.clearTimeout(hoverTimer.current);
    bridge.thumbs();
    hoverTimer.current = window.setTimeout(() => setHover(id), 220);
    reveal.hold(true);
  };
  const leave = () => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => { setHover(null); setPinnedPreview(null); }, 260);
    reveal.hold(false);
  };
  const previewId = pinnedPreview ?? hover;
  const previewItem = items.find((i) => i.app.id === previewId && i.wins.length);

  const showDesktop = async () => {
    const list = (await bridge.windows()).filter((w) => !w.minimized);
    await Promise.all(list.map((w) => bridge.windowAction(w.id, "minimize")));
    go("desktop");
    sources.windows.refresh();
  };

  const top = s.taskbarPosition === "top";
  return (
    <div className="pointer-events-none fixed inset-x-0 z-30 flex justify-center" style={{ [top ? "top" : "bottom"]: "0.8rem", ...(top ? { top: "3.8rem" } : {}) }} data-bar="task">
      {/* edge hit-zone for reveal */}
      <div
        className={cn("pointer-events-auto relative", "transition-transform duration-300 ease-out")}
        style={{ zoom: s.taskbarSize, transform: reveal.shown ? "none" : `translateY(${top ? "-" : ""}140%)` }}
        onMouseEnter={() => reveal.hold(true)}
        onMouseLeave={leave}
      >
        {previewItem && (
          <div className="absolute bottom-[calc(100%+0.7rem)] left-1/2 z-10 flex -translate-x-1/2 gap-3 whitespace-nowrap" onMouseEnter={() => { window.clearTimeout(hoverTimer.current); }} onMouseLeave={leave}>
            {previewItem.wins.map((w) => (
              <div key={w.id} onClick={() => act(w, "focus")}
                className={cn("pop glass-pop w-[13.9rem] cursor-default overflow-hidden p-2 !rounded-[0.8rem]", w.focused ? "!border-[rgb(var(--accent-rgb)/.7)] shadow-[0_0_0_1px_rgb(var(--accent-rgb)/.35),0_18px_48px_rgba(0,0,0,.55)]" : "")}>
                <div className="mb-1.5 flex items-center gap-1.5 text-[0.72rem]">
                  <AppIcon iconKey={previewItem.app.iconKey} iconData={previewItem.app.iconData} category={previewItem.app.category} size={15} />
                  <span className="flex-1 truncate">{w.title}</span>
                  <button className="rounded p-0.5 hover:bg-white/15" onClick={(e) => { e.stopPropagation(); act(w, "close"); }}><X size={13} /></button>
                </div>
                <div className="grid h-[5.7rem] place-items-center overflow-hidden rounded-md border border-white/[.06] bg-gradient-to-br from-[#161a2c] to-[#0b0d19]">
                  {w.thumb ? <img src={w.thumb} alt="" className="h-full w-full object-cover" draggable={false} /> : (
                    <div className="flex flex-col items-center gap-1 text-[0.62rem] text-[var(--ink-mute)]">
                      <AppIcon iconKey={previewItem.app.iconKey} iconData={previewItem.app.iconData} category={previewItem.app.category} size={34} />
                      {w.minimized ? "Küçültülmüş" : w.elevated ? "Yönetici penceresi — önizleme yok" : "Önizleme yok"}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="glass flex h-[3.65rem] items-center gap-[0.55rem] !rounded-[1.05rem] border-white/[.09] !bg-[rgb(10_13_30/.72)] px-[0.9rem]">
          <button title="Başlat" onClick={() => ui.start()} className="grid h-[2.4rem] w-[2.4rem] place-items-center rounded-lg hover:bg-white/10"><WinLogo size={28} /></button>
          <button title="Masaüstüne dön" onClick={showDesktop} className="grid h-[2.4rem] w-[1.9rem] place-items-center rounded-lg text-[var(--ink-dim)] hover:bg-white/10 hover:text-white"><Monitor size={17} strokeWidth={1.6} /></button>
          {items.map((it) => {
            const running = it.wins.length > 0;
            const focused = it.wins.some((w) => w.focused && !w.minimized);
            return (
              <button
                key={it.app.id}
                title={it.app.name}
                onClick={() => clickItem(it)}
                onContextMenu={(e) => itemMenu(e, it)}
                onMouseEnter={() => running && enter(it.app.id)}
                onMouseLeave={leave}
                className={cn("relative grid h-[2.7rem] w-[2.7rem] shrink-0 place-items-center rounded-[0.7rem] transition-colors hover:bg-white/10", focused && "bg-[rgb(var(--accent-rgb)/.2)] ring-1 ring-[rgb(var(--accent-rgb)/.5)]")}
              >
                <AppIcon iconKey={it.app.iconKey} iconData={it.app.iconData} category={it.app.category} size={32 * (s.iconSize / 40)} name={it.app.name} />
                {running && <span className={cn("absolute bottom-[0.18rem] h-[0.18rem] rounded-full", focused ? "w-[1.1rem] bg-[var(--accent)]" : "w-[0.45rem] bg-white/60")} />}
                {it.wins.length > 1 && <span className="absolute right-0.5 top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-white/20 text-[0.55rem]">{it.wins.length}</span>}
              </button>
            );
          })}
          <button title="Gizli / tüm pencereler" onClick={() => ui.popover("hidden")} className="grid h-8 w-6 place-items-center text-[var(--ink-dim)] hover:text-white"><ChevronUp size={16} /></button>
          <button title="Geri Dönüşüm Kutusu" onClick={async () => {
            if (bridge.native) {
              const r = await bridge.openSettings("shell:RecycleBinFolder");
              if (!r.ok) pushNotice({ level: "warn", title: "Geri Dönüşüm Kutusu", body: r.error });
            } else { sessionStorage.setItem("mog.files.open", "trash"); go("files"); }
          }} className="grid h-8 w-8 place-items-center rounded-lg text-[var(--ink-dim)] hover:bg-white/10 hover:text-white"><Trash2 size={16} strokeWidth={1.6} /></button>

          {s.showMedia && (
            <>
              <span className="mx-1 h-8 w-px bg-white/10" />
              <div className="flex items-center gap-2.5">
                <div className="grid h-[2.5rem] w-[2.5rem] place-items-center rounded-[0.6rem] bg-gradient-to-br from-[#8b6cf0] to-[#4b3bb0] shadow-[inset_0_1px_0_rgba(255,255,255,.25)]"><Music2 size={19} /></div>
                <div className="w-[9.4rem] min-w-0">
                  <div className="truncate text-[0.74rem] leading-tight">{media?.title ?? "Medya yok"}</div>
                  <div className="mt-0.5 flex items-center gap-2.5 text-white">
                    {([["prev", SkipBack], ["playpause", media?.playing ? Pause : Play], ["next", SkipForward]] as const).map(([c, I]) => (
                      <button key={c} onClick={async () => { const r = await bridge.mediaCommand(c); if (!r.ok) pushNotice({ level: "warn", title: "Medya denetimi", body: r.error }); sources.media.refresh(); }} className="grid h-5 w-5 place-items-center rounded hover:bg-white/15"><I size={14} fill="currentColor" /></button>
                    ))}
                  </div>
                </div>
                <div className="flex h-5 items-end gap-[3px] pr-1.5">
                  {[0.5, 0.9, 0.6, 1, 0.7, 0.4, 0.8].map((h, i) => (
                    <span key={i} className={cn("w-[3px] rounded-sm bg-[#7c8cff]", media?.playing && "eq-bar")} style={{ height: `${h * 100}%`, opacity: media?.playing ? 1 : 0.35, animationDelay: `${i * 0.13}s`, animationDuration: `${0.7 + (i % 3) * 0.25}s` }} />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="pointer-events-none fixed bottom-[1.55rem] left-[1.7rem] flex items-baseline gap-2 text-[0.78rem] text-[var(--ink-dim)]" data-bar="label">
        <span className="grid h-[1.1rem] w-[1.1rem] place-items-center rounded-[0.3rem] bg-gradient-to-br from-[#6e7bff] to-[#a06bff] text-[0.6rem] font-bold text-white">M</span>
        <span>MOG</span>
        <span className="text-[0.62rem] text-[var(--ink-mute)]">v{APP_VERSION}</span>
      </div>
    </div>
  );
}
