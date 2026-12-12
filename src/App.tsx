import { Component, useEffect, useRef, type ReactNode } from "react";
import { DialogHost } from "./components/Dialog";
import { MenuHost } from "./components/Menu";
import { Switcher, SearchOverlay, StartMenu } from "./components/Overlays";
import { Popovers, Toasts } from "./components/Popovers";
import { SettingsPanel } from "./components/SettingsPanel";
import { Taskbar, useReveal } from "./components/Taskbar";
import { TopBar } from "./components/TopBar";
import { bridge, isNative } from "./lib/bridge";
import { hexToRgb, patchSettings, resolveWallpaper, useSettings } from "./lib/store";
import { go, role, step, ui, useUI } from "./lib/ui";
import { AIPage } from "./pages/AIPage";
import { AppsPage } from "./pages/AppsPage";
import { DesktopPage } from "./pages/DesktopPage";
import { FilesPage } from "./pages/FilesPage";
import { GamesPage } from "./pages/GamesPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { cn } from "./utils/cn";

/** Çökme olduğunda siyah ekran yerine kurtarma ekranı gösterir ve hatayı günlüğe yazar. */
class Boundary extends Component<{ children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {};
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { window.mogNative?.invoke("log:write", `renderer: ${err.stack ?? err.message}`).catch(() => {}); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="grid h-full place-items-center bg-[#07091a] p-8 text-center">
        <div className="max-w-md">
          <div className="text-[1.2rem] font-semibold">MOG bir hatayla karşılaştı</div>
          <p className="mt-2 break-words text-[0.85rem] text-[var(--ink-dim)]">{this.state.err.message}</p>
          <div className="mt-5 flex justify-center gap-2">
            <button className="btn btn-primary" onClick={() => location.reload()}>Yeniden yükle</button>
            <button className="btn" onClick={() => { localStorage.removeItem("mog.settings.v1"); location.reload(); }}>Ayarları sıfırla</button>
            <button className="btn" onClick={() => bridge.restoreClassic()}>Klasik masaüstü</button>
          </div>
        </div>
      </div>
    );
  }
}

const THEME_RGB = { navy: "16 20 44", graphite: "22 24 31", violet: "26 18 48" } as const;

function useTheme() {
  const s = useSettings();
  useEffect(() => {
    const r = document.documentElement;
    r.style.setProperty("--accent", s.accent);
    r.style.setProperty("--accent-rgb", hexToRgb(s.accent));
    r.style.setProperty("--panel-rgb", THEME_RGB[s.theme]);
    r.style.setProperty("--panel-a", String(s.panelOpacity));
    r.style.setProperty("--blur", `${s.blur}px`);
    r.style.setProperty("--r", `${s.radius}px`);
    r.style.setProperty("--icon", `${s.iconSize}px`);
  }, [s.accent, s.theme, s.panelOpacity, s.blur, s.radius, s.iconSize]);

  // 1080p, 2K, 4K ve ultrawide için ölçek: tasarım 1672×941 referansına göre.
  useEffect(() => {
    const apply = () => {
      const w = role === "all" ? innerWidth : screen.width;
      const h = role === "all" ? innerHeight : screen.height;
      const k = Math.max(0.55, Math.min(3.2, Math.min(w / 1672, h / 941))) * s.uiScale;
      document.documentElement.style.fontSize = `${16 * k}px`;
    };
    apply();
    addEventListener("resize", apply);
    return () => removeEventListener("resize", apply);
  }, [s.uiScale]);
}

function Pages() {
  const u = useUI();
  const zone = useRef<HTMLDivElement>(null);
  const acc = useRef(0);
  const drag = useRef<{ x: number; y: number } | null>(null);

  // Alt alandan kaydırarak sayfa değiştirme (tekerlek / dokunmatik / sürükleme)
  const onWheel = (e: React.WheelEvent) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    acc.current += d;
    if (Math.abs(acc.current) > 90) { step(acc.current > 0 ? 1 : -1); acc.current = 0; }
  };
  const down = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(e.clientY - d.y) * 1.4) step(dx < 0 ? 1 : -1);
  };
  // Yatay izleme paneli kaydırması
  useEffect(() => {
    const h = (e: WheelEvent) => { if (Math.abs(e.deltaX) > 60 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 2) { e.preventDefault(); step(e.deltaX > 0 ? 1 : -1); } };
    window.addEventListener("wheel", h, { passive: false });
    return () => window.removeEventListener("wheel", h);
  }, []);

  const Page = { desktop: DesktopPage, files: FilesPage, apps: AppsPage, games: GamesPage, projects: ProjectsPage, ai: AIPage }[u.page];
  return (
    <>
      <div key={u.page} className={cn("absolute inset-0 top-[3rem]", u.dir === 1 ? "page-r" : "page-l")}><div className="absolute inset-x-0 -top-[3rem] bottom-0"><Page /></div></div>
      <div ref={zone} onWheel={onWheel} onPointerDown={down} onPointerUp={up} className="absolute inset-x-0 bottom-0 z-[5] h-[7.5rem] touch-pan-y" title="Sayfalar arasında kaydır" />
    </>
  );
}

function TopBarWrap() {
  const s = useSettings();
  const r = useReveal(s.topbarAutoHide, "top");
  return (
    <div className="fixed inset-x-0 top-0 z-40" onMouseEnter={() => r.hold(true)} onMouseLeave={() => r.hold(false)} style={{ transform: r.shown ? "none" : "translateY(-102%)", transition: "transform .25s ease" }}>
      <TopBar />
    </div>
  );
}

function Overlays() {
  return (<><Popovers /><SearchOverlay /><StartMenu /><SettingsPanel /><Switcher /><Toasts /></>);
}

export default function App() {
  useTheme();
  const s = useSettings();
  const u = useUI();

  // İlk kurulumda mevcut uygulamalarla kullanılabilir varsayılan düzen
  useEffect(() => {
    if (!s.onboarded && isNative) patchSettings({ onboarded: true, topbarAutoHide: true, taskbarAutoHide: true });
    else if (!s.onboarded) patchSettings({ onboarded: true });
  }, []); // eslint-disable-line

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ui.search(true); }
      else if (e.key === "Escape") { ui.closePopover(); }
    };
    window.addEventListener("keydown", k);
    window.addEventListener("contextmenu", (e) => e.preventDefault());
    const offs = [bridge.onEvent("nav", (p: any) => go(p)), bridge.onEvent("game:active", (on: boolean) => document.documentElement.classList.toggle("game-mode", !!on && getGameMode()))];
    return () => { window.removeEventListener("keydown", k); offs.forEach((o) => o()); };
  }, []);

  // Çubuk pencereleri: boş (saydam) alanlarda tıklamaları alttaki pencerelere geçir; yer paneli açıkken pencereyi genişlet
  useEffect(() => {
    if (!isNative || (role !== "topbar" && role !== "taskbar")) return;
    let ignoring: boolean | null = null;
    const mv = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      const hit = !!t?.closest("[data-bar], .fixed:not([data-pass]), [data-hit]");
      if (ignoring !== !hit) { ignoring = !hit; window.mogNative!.invoke("bar:ignore", !hit); }
    };
    window.addEventListener("mousemove", mv);
    return () => window.removeEventListener("mousemove", mv);
  }, []);
  useEffect(() => {
    if (isNative) window.mogNative!.invoke("sys:config", { gameMode: s.gameMode, customAltTab: s.customAltTab, taskbarPosition: s.taskbarPosition });
  }, [s.gameMode, s.customAltTab, s.taskbarPosition]);
  const overlayOpen = u.popover || u.search || u.start || u.settings || u.switcher;
  useEffect(() => { if (isNative && role === "topbar") window.mogNative!.invoke("bar:expand", !!overlayOpen); }, [overlayOpen]);

  const wallpaper = resolveWallpaper(s);
  const showBg = role === "all" || role === "desktop";
  return (
    <Boundary>
      <div className="relative h-full w-full overflow-hidden text-[var(--ink)]" style={{ background: showBg ? wallpaper : "transparent" }}>
        {showBg && <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(4,5,14,.62),rgba(4,5,14,.38)_55%,rgba(4,5,14,.2))]" />}
        {showBg && <Pages />}
        {(role === "all" || role === "topbar") && <TopBarWrap />}
        {(role === "all" || role === "taskbar") && <Taskbar />}
        {(role === "all" || role === "topbar") && <Overlays />}
        <MenuHost />
        <DialogHost />
      </div>
    </Boundary>
  );
}

function getGameMode() {
  try { return JSON.parse(localStorage.getItem("mog.settings.v1") ?? "{}").gameMode !== false; } catch { return true; }
}
