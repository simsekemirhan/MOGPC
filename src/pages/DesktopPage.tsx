import { Activity, Bluetooth, Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Cpu, Download, FileText, FolderOpen, Gamepad2, GitBranch, HardDrive, Image as ImageIcon, LayoutGrid, MemoryStick, Moon, Plus, ScanLine, Send, Settings, Settings2, Sparkles, Sun, Wifi, Monitor, Code2, BarChart3, ChevronDown, MoreHorizontal, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppIcon, FolderIcon } from "../components/AppIcon";
import { FileGlyph, GameCover, thumbOf } from "../components/FileIcon";
import { FileGrid } from "../components/FileGrid";
import { openMenu } from "../components/Menu";
import { useClock } from "../components/TopBar";
import { Bar, Chip, Empty, Panel, PanelHead, SeeAll } from "../components/ui";
import { launchApp, launchGame, send } from "../lib/agent";
import { appMenu } from "../lib/appmenu";
import { bridge } from "../lib/bridge";
import { buildProjects, fmtSize, relTime } from "../lib/classify";
import { sources, useAppModel, useGames, useSource } from "../lib/data";
import { backgroundMenu, itemMenu } from "../lib/fileops";
import { patchSettings, pushNotice, useSettings } from "../lib/store";
import type { AppItem, Classified } from "../lib/types";
import { go, ui } from "../lib/ui";
import { sortEntries, useDir, useRoots } from "../lib/useDir";
import { cn } from "../utils/cn";

/* ---------------- Hava durumu (Open-Meteo, anahtarsız) ---------------- */
interface Wx { city: string; t: number; temp: number; code: number }
function useWeather(city: string) {
  const [wx, setWx] = useState<Wx | null>(() => {
    try { const w = JSON.parse(localStorage.getItem("mog.wx") ?? "null") as Wx | null; return w && w.city === city ? w : null; } catch { return null; }
  });
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!city) return;
    if (wx && wx.city === city && Date.now() - wx.t < 30 * 60_000) return;
    let dead = false;
    (async () => {
      try {
        const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=tr`)).json();
        const p = g.results?.[0];
        if (!p) throw new Error("Şehir bulunamadı");
        const f = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code`)).json();
        const w: Wx = { city, t: Date.now(), temp: Math.round(f.current.temperature_2m), code: f.current.weather_code };
        localStorage.setItem("mog.wx", JSON.stringify(w));
        if (!dead) { setWx(w); setErr(null); }
      } catch (e) {
        if (!dead) setErr((e as Error).message === "Failed to fetch" ? "Ağ yok" : (e as Error).message);
      }
    })();
    return () => { dead = true; };
  }, [city]); // eslint-disable-line react-hooks/exhaustive-deps
  return { wx: wx && wx.city === city ? wx : null, err };
}
function wxIcon(code: number): LucideIcon {
  if (code === 0) return Sun;
  if (code <= 2) return CloudSun;
  if (code === 3) return Cloud;
  if (code >= 45 && code <= 48) return CloudFog;
  if (code >= 71 && code <= 77) return CloudSnow;
  if (code >= 95) return CloudLightning;
  return CloudRain;
}

function ClockCard() {
  const now = useClock();
  const s = useSettings();
  const { wx, err } = useWeather(s.weatherCity);
  const [edit, setEdit] = useState(false);
  const WI = wx ? wxIcon(wx.code) : CloudSun;
  return (
    <Panel className="flex h-[10.9rem] flex-col px-[1.5rem] pt-[1.15rem]">
      <div className="text-[2.75rem] font-medium leading-none tracking-tight">{now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</div>
      <div className="mt-1.5 text-[1.12rem] leading-tight">{now.getDate()} {now.toLocaleDateString("tr-TR", { month: "long" })} {now.toLocaleDateString("tr-TR", { weekday: "long" })}</div>
      <div className="mt-2.5 border-t border-white/10" />
      <div className="mt-3 flex items-center gap-3.5">
        <WI size={40} strokeWidth={1.3} className="text-amber-300" />
        <div className="leading-none">
          <div className="text-[1.65rem] font-medium">{wx ? `${wx.temp}°C` : "—"}</div>
          {edit ? (
            <input autoFocus defaultValue={s.weatherCity} className="field mt-1 w-28 px-1.5 py-0.5 text-[0.8rem] outline-none"
              onBlur={(e) => { patchSettings({ weatherCity: e.currentTarget.value.trim() }); setEdit(false); }}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          ) : (
            <button className="mt-1 text-[0.88rem] text-[var(--ink-dim)] hover:text-white" title="Şehri değiştir" onClick={() => setEdit(true)}>
              {s.weatherCity || "Şehir seç"}{err && !wx ? ` • ${err}` : ""}
            </button>
          )}
        </div>
      </div>
    </Panel>
  );
}

function StatusCard() {
  const st = useSource(sources.stats);
  const gb = (b: number) => (b / 1024 ** 3).toFixed(1).replace(".", ",");
  const rows: { Icon: LucideIcon; label: string; right: string; v: number; from: string; to: string }[] = [
    { Icon: Cpu, label: "CPU", right: st ? `%${Math.round(st.cpu)}` : "—", v: st?.cpu ?? 0, from: "#2dd4bf", to: "#34d399" },
    { Icon: MemoryStick, label: "RAM", right: st ? `${gb(st.ramUsed)} / ${gb(st.ramTotal)} GB` : "—", v: st ? (st.ramUsed / st.ramTotal) * 100 : 0, from: "#7c5cf0", to: "#a78bfa" },
    { Icon: HardDrive, label: `Disk (${st?.diskLabel ?? "C:"})`, right: st ? `${Math.round(st.diskUsed / 1024 ** 3)} / ${Math.round(st.diskTotal / 1024 ** 3)} GB` : "—", v: st ? (st.diskUsed / st.diskTotal) * 100 : 0, from: "#3b82f6", to: "#38bdf8" },
  ];
  return (
    <Panel className="h-[12rem] px-[1.35rem] pt-[1.1rem]">
      <PanelHead icon={Activity} title="Sistem Durumu" right={st && <span title="MOG'un kendi kaynak kullanımı" className="text-[0.62rem] text-[var(--ink-mute)]">MOG {st.mogMemMB} MB · %{st.mogCpu.toFixed(1).replace(".", ",")}</span>} />
      <div className="mt-[0.95rem] space-y-[0.7rem]">
        {rows.map(({ Icon, label, right, v, from, to }) => (
          <div key={label} className="flex items-center gap-3.5">
            <Icon size={26} strokeWidth={1.3} className="shrink-0 text-[var(--ink-dim)]" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex justify-between text-[0.76rem]"><span>{label}</span><span className="tabular-nums">{right}</span></div>
              <Bar value={v} from={from} to={to} />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function GeminiCard() {
  const [q, setQ] = useState("");
  const run = (text: string) => { if (!text.trim()) return; send(text); go("ai"); setQ(""); };
  return (
    <Panel className="h-[12.1rem] px-[1.35rem] pt-[1.05rem]">
      <PanelHead icon={Sparkles} title="Gemini" />
      <p className="mt-2.5 text-[0.84rem] text-[var(--ink)]">Günlük işlerinde sana yardımcı olabilirim.</p>
      <form className="field mt-3 flex h-[2.6rem] items-center px-3" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Bir şey sor, oluştur veya analiz et..." className="min-w-0 flex-1 bg-transparent text-[0.78rem] outline-none placeholder:text-[var(--ink-dim)]" />
        <button type="submit" className="text-[var(--ink-dim)] hover:text-white"><Send size={15} /></button>
      </form>
      <div className="mt-3 flex gap-2">
        {([["Özetle", FileText, "Masaüstümdeki ve İndirilenler klasöründeki son dosyaları özetle."], ["Kod yaz", Code2, "Bana bir kod yazmanda yardımcı ol."], ["Analiz et", BarChart3, "İndirilenler klasörünü sınıflandır ve analiz et."]] as const).map(([l, I, p]) => (
          <button key={l} onClick={() => run(p)} className="btn !h-[2.1rem] flex-1 !rounded-lg text-[0.74rem]"><I size={14} strokeWidth={1.6} />{l}</button>
        ))}
      </div>
    </Panel>
  );
}

export function AppTile({ app, size = 44, onClick, onContext, label = true }: { app: AppItem; size?: number; onClick: () => void; onContext?: (e: React.MouseEvent) => void; label?: boolean }) {
  return (
    <button onClick={onClick} onContextMenu={onContext} title={app.name} className="group flex w-[4.3rem] flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-white/[.06]">
      <AppIcon iconKey={app.iconKey} iconData={app.iconData} category={app.category} size={size} name={app.name} />
      {label && <span className="w-full truncate text-center text-[0.72rem] text-[var(--ink)]">{app.name}</span>}
    </button>
  );
}

function AppsPanel() {
  const m = useAppModel();
  const s = useSettings();
  const mons = useSource(sources.monitors) ?? [];
  const [tab, setTab] = useState<"all" | "pinned" | "recent">("all");
  const recent = s.recentApps.map((i) => m.byId.get(i)).filter(Boolean) as AppItem[];
  const list = tab === "recent" ? recent : tab === "pinned" ? m.homePins : [...m.homePins, ...recent.filter((r) => !m.homePins.includes(r))].slice(0, 8);
  const ctx = () => ({ homePins: m.homePins.map((x) => x.id), allIds: m.apps.map((x) => x.id), monitors: mons, categories: m.categories.map((c) => c.name) });
  const add = (e: React.MouseEvent) => {
    const rest = m.apps.filter((a) => !m.homePins.includes(a));
    openMenu(e, [
      ...rest.slice(0, 12).map((a) => ({ label: a.name, onClick: () => patchSettings({ homePinned: [...m.homePins.map((x) => x.id), a.id] }) })),
      { divider: true },
      { label: "Tüm uygulamalar…", icon: LayoutGrid, onClick: () => go("apps") },
    ]);
  };
  return (
    <Panel className="h-[9.6rem] px-[1.3rem] pt-[1rem]">
      <div className="flex items-center gap-2.5">
        <LayoutGrid size={19} strokeWidth={1.7} className="text-[var(--ink-dim)]" />
        <h2 className="text-[1.05rem] font-semibold leading-none">Uygulamalar</h2>
        <div className="ml-[1.1rem] flex gap-2">
          <Chip active={tab === "all"} onClick={() => setTab("all")}>Tümü</Chip>
          <Chip active={tab === "pinned"} onClick={() => setTab("pinned")}>Sabitlenenler</Chip>
          <Chip active={tab === "recent"} onClick={() => setTab("recent")}>Son Kullanılanlar</Chip>
        </div>
        <button onClick={() => go("apps")} className="btn ml-auto !h-[1.85rem]"><Settings2 size={14} />Yönet</button>
      </div>
      <div className="mt-[1.1rem] flex items-start gap-[0.2rem]">
        {list.length === 0 && <div className="py-3 pl-1 text-[0.78rem] text-[var(--ink-mute)]">{tab === "recent" ? "Henüz uygulama başlatılmadı." : "Sabitlenmiş uygulama yok."}</div>}
        {list.map((a) => <AppTile key={a.id} app={a} onClick={() => launchApp(a)} onContext={(e) => openMenu(e, appMenu(a, ctx()))} />)}
        <button onClick={add} className="group flex w-[4.3rem] flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-white/[.06]">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[.04]"><Plus size={20} /></span>
          <span className="text-[0.72rem]">Ekle</span>
        </button>
      </div>
    </Panel>
  );
}

function ProjectsPanel() {
  const recent = useSource(sources.recent) ?? [];
  const roots = useRoots();
  const projRoot = roots.find((r) => r.name === "Projeler")?.path;
  const { entries } = useDir(projRoot);
  const groups = useMemo(() => buildProjects([...entries, ...recent]), [entries, recent]).filter((g) => g.folder);
  return (
    <Panel className="h-[9.9rem] px-[1.3rem] pt-[1rem]">
      <PanelHead icon={FolderOpen} title="Projeler" right={<SeeAll onClick={() => go("projects")} />} />
      <div className="mt-[1.15rem] flex items-start gap-[0.25rem]">
        {groups.length === 0 && <Empty icon={GitBranch} text="Proje klasörü bulunamadı" />}
        {groups.slice(0, 4).map((g) => (
          <button key={g.key} onClick={() => bridge.fs.open(g.folder!.path).then((r) => !r.ok && pushNotice({ level: "warn", title: "Klasör açılamadı", body: r.error }))} className="flex w-[4.4rem] flex-col items-center gap-1 rounded-lg py-1 hover:bg-white/[.06]" title={`${g.type} • ${g.members.length} ilişkili öğe`}>
            <FolderIcon size={40} />
            <span className="w-full truncate text-center text-[0.7rem]">{g.name}</span>
          </button>
        ))}
        {groups.length > 4 && <button onClick={() => go("projects")} className="ml-1 mt-2 grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20"><MoreHorizontal size={15} /></button>}
      </div>
    </Panel>
  );
}

function GamesPanel() {
  const games = useGames();
  const s = useSettings();
  const list = (games ?? []).filter((g) => !s.hiddenGames.includes(g.id));
  return (
    <Panel className="h-[9.9rem] px-[1.1rem] pt-[1rem]">
      <PanelHead icon={Gamepad2} title="Oyunlar" right={<SeeAll onClick={() => go("games")} />} />
      <div className="mt-3 flex gap-[0.55rem]">
        {games && list.length === 0 && <Empty icon={Gamepad2} text="Kurulu oyun bulunamadı" sub="Steam, Epic, Riot, Xbox, EA, Ubisoft ve Battle.net kütüphaneleri taranır." />}
        {list.slice(0, 4).map((g) => (
          <button key={g.id} onClick={async () => { const r = await launchGame(g); if (!r.ok) return; }} title={`${g.name} • ${g.platform}`} className="overflow-hidden rounded-lg ring-1 ring-white/10 transition-transform hover:scale-[1.04]">
            <GameCover g={g} className="h-[5.75rem] w-[4.2rem]" />
          </button>
        ))}
      </div>
    </Panel>
  );
}

function DocsPanel() {
  const recent = useSource(sources.recent) ?? [];
  const docs = recent.filter((r) => r.kind === "document").slice(0, 3);
  const dirName = (p: string) => p.split("\\").slice(-2, -1)[0];
  return (
    <Panel className="h-[12.2rem] px-[1.3rem] pt-[1.05rem]">
      <PanelHead icon={FileText} title="Belgeler" right={<SeeAll onClick={() => go("files")} />} />
      <div className="mt-2.5 space-y-0.5">
        {docs.length === 0 && <Empty icon={FileText} text="Son belge yok" />}
        {docs.map((d) => (
          <button key={d.path} onClick={() => bridge.fs.open(d.path).then((r) => !r.ok && pushNotice({ level: "warn", title: `${d.name} açılamadı`, body: r.error }))}
            onContextMenu={(e) => openMenu(e, itemMenu([d], { dir: d.path.slice(0, d.path.lastIndexOf("\\")), refresh: sources.recent.refresh }))}
            className="flex w-full items-center gap-3 rounded-lg px-1 py-[0.3rem] text-left hover:bg-white/[.06]">
            <FileGlyph e={d} size={30} />
            <div className="min-w-0 flex-1"><div className="truncate text-[0.8rem] font-medium">{d.name}</div><div className="text-[0.68rem] text-[var(--ink-mute)]">{dirName(d.path)} • {relTime(d.mtime)}</div></div>
            <span className="text-[0.74rem] text-[var(--ink-dim)]">{fmtSize(d.size)}</span>
          </button>
        ))}
      </div>
    </Panel>
  );
}

function MediaPanel() {
  const recent = useSource(sources.recent) ?? [];
  const media = recent.filter((r) => r.kind === "image" || r.kind === "video").slice(0, 3);
  return (
    <Panel className="h-[12.2rem] px-[1.1rem] pt-[1.05rem]">
      <PanelHead icon={ImageIcon} title="Medya" right={<SeeAll onClick={() => go("files")} />} />
      <div className="mt-3.5 flex items-center gap-[0.55rem]">
        {media.length === 0 && <Empty icon={ImageIcon} text="Yeni medya yok" />}
        {media.map((m) => {
          const t = thumbOf(m);
          return (
            <button key={m.path} title={m.name} onClick={() => bridge.fs.open(m.path)} className="h-[5.8rem] w-[5.3rem] shrink-0 overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition-transform hover:scale-[1.03]">
              {t ? <img src={t} alt={m.name} draggable={false} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><FileGlyph e={m} size={36} /></div>}
            </button>
          );
        })}
        {media.length > 0 && <button onClick={() => go("files")} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20"><MoreHorizontal size={15} /></button>}
      </div>
    </Panel>
  );
}

function NewArrivals() {
  const recent = useSource(sources.recent) ?? [];
  const list = recent.filter((r) => r.kind !== "image" || true).slice(0, 5);
  const sub = (e: Classified) => `${e.kind === "project" ? "Proje klasörü" : e.label}${e.isDir ? (e.children ? ` • ${e.children.length} öğe` : "") : ` • ${fmtSize(e.size)}`}`;
  return (
    <Panel className="h-[19.9rem] px-[1.3rem] pt-[1.05rem]">
      <div className="flex items-center gap-2.5">
        <Download size={19} strokeWidth={1.7} className="text-[var(--ink-dim)]" />
        <h2 className="text-[1.05rem] font-semibold leading-none">Yeni Gelenler</h2>
        <span className="grid h-[1.3rem] min-w-[1.3rem] place-items-center rounded-full bg-[rgb(var(--accent-rgb)/.5)] px-1.5 text-[0.7rem] font-medium">{recent.length}</span>
        <div className="ml-auto"><SeeAll onClick={() => go("files")} /></div>
      </div>
      <div className="mt-[0.9rem] space-y-[0.15rem]">
        {list.length === 0 && <Empty icon={Download} text="Yeni dosya yok" />}
        {list.map((e) => (
          <div key={e.path} onDoubleClick={() => bridge.fs.open(e.path)} onContextMenu={(ev) => openMenu(ev, itemMenu([e], { dir: e.path.slice(0, e.path.lastIndexOf("\\")), refresh: sources.recent.refresh }))} className="group flex items-center gap-3 rounded-lg px-1 py-[0.4rem] hover:bg-white/[.05]">
            <FileGlyph e={e} size={34} />
            <div className="min-w-0 flex-1"><div className="truncate text-[0.8rem] font-medium">{e.name}</div><div className="text-[0.68rem] text-[var(--ink-mute)]">{sub(e)}</div></div>
            <span className="whitespace-nowrap text-[0.7rem] text-[var(--ink-dim)]">{relTime(e.mtime)}</span>
            <button onClick={(ev) => { ev.stopPropagation(); const r = ev.currentTarget.getBoundingClientRect(); openMenu({ clientX: r.left, clientY: r.bottom }, itemMenu([e], { dir: e.path.slice(0, e.path.lastIndexOf("\\")), refresh: sources.recent.refresh })); }} className="text-[var(--ink-dim)] hover:text-white"><MoreHorizontal size={15} /></button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function QuickAccess() {
  const [open, setOpen] = useState(true);
  const st = useSource(sources.status);
  const err = (title: string) => (r: { ok: boolean; error?: string }) => { if (!r.ok) pushNotice({ level: "warn", title, body: r.error }); sources.status.refresh(); };
  const toggles: { Icon: LucideIcon; on: boolean; title: string; run: () => void; accent?: boolean }[] = [
    { Icon: Wifi, on: !!st?.wifi?.on, title: "Wi-Fi", accent: true, run: async () => { const r = await bridge.toggleRadio("wifi"); err("Wi-Fi")(r); if (!r.ok) bridge.openSettings("ms-settings:network-wifi"); } },
    { Icon: Bluetooth, on: !!st?.bluetooth?.on, title: "Bluetooth", run: async () => { const r = await bridge.toggleRadio("bluetooth"); err("Bluetooth")(r); if (!r.ok) bridge.openSettings("ms-settings:bluetooth"); } },
    { Icon: Moon, on: !!st?.dnd, title: "Rahatsız etme", run: async () => { err("Rahatsız etme")(await bridge.setDnd(!st?.dnd)); } },
    { Icon: ScanLine, on: false, title: "Ekran alıntısı", run: async () => err("Ekran alıntısı")(await bridge.openSettings("ms-screenclip:")) },
  ];
  const showDesk = async () => { const l = (await bridge.windows()).filter((w) => !w.minimized); await Promise.all(l.map((w) => bridge.windowAction(w.id, "minimize"))); sources.windows.refresh(); };
  return (
    <Panel className={cn("px-[1.3rem] pt-[1.05rem] transition-[height]", open ? "h-[13.1rem]" : "h-[3.4rem]")}>
      <PanelHead icon={LayoutGrid} title="Hızlı Erişim" right={<button onClick={() => setOpen(!open)} className="text-[var(--ink-dim)] hover:text-white"><ChevronDown size={18} className={cn("transition-transform", !open && "-rotate-90")} /></button>} />
      {open && (
        <div className="mt-3 space-y-[0.6rem]">
          <button onClick={showDesk} className="btn !h-[2.55rem] w-full !justify-start gap-3 !rounded-lg px-3.5 text-[0.82rem]"><Monitor size={19} strokeWidth={1.5} />Masaüstüne dön</button>
          <button onClick={() => ui.settings(true, "sistem")} className="btn !h-[2.55rem] w-full !justify-start gap-3 !rounded-lg px-3.5 text-[0.82rem]"><Settings size={19} strokeWidth={1.5} />MOG ayarları</button>
          <div className="grid grid-cols-4 gap-[0.6rem] pt-0.5">
            {toggles.map(({ Icon, on, title, run, accent }) => (
              <button key={title} title={title} onClick={run} className={cn("grid h-[2.75rem] place-items-center rounded-lg border transition-colors", on && accent ? "border-[rgb(var(--accent-rgb)/.8)] bg-[rgb(var(--accent-rgb)/.75)]" : on ? "border-[rgb(var(--accent-rgb)/.6)] bg-[rgb(var(--accent-rgb)/.35)]" : "border-white/10 bg-white/[.05] hover:bg-white/10")}>
                <Icon size={19} strokeWidth={1.6} />
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

export function DesktopPage() {
  const s = useSettings();
  const roots = useRoots();
  const dir = roots[0]?.path;
  const { entries, reload } = useDir(dir);
  const sorted = useMemo(() => sortEntries(entries, s.desktopSort), [entries, s.desktopSort]);
  return (
    <div className="absolute inset-0 flex pl-[2.6rem] pt-[8.85rem]" onContextMenu={(e) => { e.preventDefault(); if (dir) openMenu(e, backgroundMenu({ dir, refresh: reload, showDesktopOps: true })); }}>
      <div className="flex shrink-0 gap-[1rem]" style={{ width: "87.75rem" }}>
        <div className="flex w-[20.2rem] shrink-0 flex-col gap-[0.95rem]">
          <ClockCard />
          <StatusCard />
          <GeminiCard />
        </div>
        <div className="flex w-[44rem] shrink-0 flex-col gap-[1rem]">
          <AppsPanel />
          <div className="mt-[0.4rem] grid grid-cols-[21.7rem_1fr] gap-[1rem]"><ProjectsPanel /><GamesPanel /></div>
          <div className="grid grid-cols-[21.7rem_1fr] gap-[1rem]"><DocsPanel /><MediaPanel /></div>
        </div>
        <div className="flex w-[21.4rem] shrink-0 flex-col gap-[1.05rem]">
          <NewArrivals />
          <QuickAccess />
        </div>
      </div>
      <div className="min-w-0 flex-1 pb-[9rem] pl-[1rem] pt-0 pr-2" style={{ marginTop: "-5.5rem" }}>
        {dir && s.showDesktopIcons && (
          <FileGrid entries={sorted} dir={dir} scale={s.desktopIconScale} layout="column" desktop reload={reload}
            onOpen={(e) => { void import("../lib/fileops").then((m) => m.fileOps.open(e)); }} />
        )}
      </div>
    </div>
  );
}
