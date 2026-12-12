import { ArrowDownUp, Braces, Check, ChevronDown, ChevronUp, Clock, Download, Eye, EyeOff, FileText, Filter, Globe, Grid2x2, History, LayoutGrid, List, MessageCircle, MoreHorizontal, Pin, Play, Plus, Cog, Settings, Square, SquareCheck, Star, Tag, Trash2, Wrench, Gamepad2, Monitor, Layers, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { AppIcon } from "../components/AppIcon";
import { askText } from "../components/Dialog";
import { FileGlyph } from "../components/FileIcon";
import { openMenu } from "../components/Menu";
import { Chip, Empty, Panel, PanelHead, SeeAll } from "../components/ui";
import { launchApp } from "../lib/agent";
import { appMenu } from "../lib/appmenu";
import { bridge } from "../lib/bridge";
import { fmtSize, relTime } from "../lib/classify";
import { sources, useAppModel, useSource } from "../lib/data";
import { monitorId, patchMonitor, patchSettings, pushNotice, useSettings } from "../lib/store";
import type { AppItem } from "../lib/types";
import { go, ui, useUI } from "../lib/ui";
import { cn } from "../utils/cn";

const CAT_ICON: Record<string, LucideIcon> = { Geliştirme: Braces, Tarayıcı: Globe, İletişim: MessageCircle, Ofis: FileText, Medya: Play, Sistem: Cog, Araçlar: Wrench, Oyun: Gamepad2 };
type Sort = "name" | "name-desc" | "recent" | "category";
const SORT_LABEL: Record<Sort, string> = { name: "Ad (A-Z)", "name-desc": "Ad (Z-A)", recent: "Son kullanılan", category: "Kategori" };

export function AppsPage() {
  const m = useAppModel();
  const s = useSettings();
  const u = useUI();
  const mons = useSource(sources.monitors) ?? [];
  const stats = useSource(sources.stats);
  const recentFiles = useSource(sources.recent) ?? [];
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"screen" | "all">("all");
  const [sort, setSort] = useState<Sort>("name");
  const [cat, setCat] = useState<string>("Tümü");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [unused, setUnused] = useState(false);
  const [open, setOpen] = useState(true);

  const screenIds = s.monitors[monitorId]?.appIds;
  const hiddenApps = m.allApps.filter((a) => s.hidden.includes(a.id));
  const base = showHidden || cat === "Gizlenenler" ? hiddenApps : m.apps;

  const filtered = useMemo(() => {
    let l = base;
    if (scope === "screen" && screenIds) l = l.filter((a) => screenIds.includes(a.id));
    if (cat === "Sabitlenenler") l = l.filter((a) => m.homePins.some((p) => p.id === a.id));
    else if (cat !== "Tümü" && cat !== "Gizlenenler") l = l.filter((a) => a.category === cat);
    if (unused) l = l.filter((a) => !s.recentApps.includes(a.id));
    if (q.trim()) l = l.filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()));
    const rank = (id: string) => { const i = s.recentApps.indexOf(id); return i < 0 ? 999 : i; };
    return [...l].sort((a, b) => sort === "name-desc" ? b.name.localeCompare(a.name, "tr") : sort === "recent" ? rank(a.id) - rank(b.id) : sort === "category" ? a.category.localeCompare(b.category, "tr") || a.name.localeCompare(b.name, "tr") : a.name.localeCompare(b.name, "tr"));
  }, [base, scope, screenIds, cat, q, sort, unused, m.homePins, s.recentApps]);

  const ctx = { homePins: m.homePins.map((x) => x.id), allIds: m.apps.map((x) => x.id), monitors: mons, categories: m.categories.map((c) => c.name) };
  const toggleSel = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const click = (a: AppItem, e: React.MouseEvent) => (u.selectMode || e.ctrlKey ? toggleSel(a.id) : launchApp(a));
  const selApps = m.allApps.filter((a) => sel.has(a.id));

  const frequent = s.recentApps.slice(0, 8).map((i) => m.byId.get(i)).filter(Boolean) as AppItem[];
  const lastUsed = s.recentApps.slice(0, 6).map((i) => m.byId.get(i)).filter(Boolean) as AppItem[];

  const Tile = ({ a, size = 44, label = true, boxed = false }: { a: AppItem; size?: number; label?: boolean; boxed?: boolean }) => {
    const on = sel.has(a.id);
    return (
      <button onClick={(e) => click(a, e)} onContextMenu={(e) => openMenu(e, appMenu(a, ctx))} title={a.name}
        className={cn("relative flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 hover:bg-white/[.06]", on && "bg-[rgb(var(--accent-rgb)/.18)] ring-1 ring-[rgb(var(--accent-rgb)/.7)]", boxed && "w-[4.9rem]")}>
        <AppIcon iconKey={a.iconKey} iconData={a.iconData} category={a.category} size={size * (s.iconSize / 40)} name={a.name} />
        {label && <span className="w-full truncate text-center text-[0.72rem]">{a.name}</span>}
        {on && <span className="absolute right-1.5 top-1 grid h-[1.1rem] w-[1.1rem] place-items-center rounded-full bg-[var(--accent)]"><Check size={11} strokeWidth={3} /></span>}
      </button>
    );
  };

  const bulk = (e: React.MouseEvent) => {
    if (!selApps.length) return pushNotice({ level: "info", title: "Önce uygulama seç", body: "Çoklu seç modunda uygulamalara tıklayarak seçim yapabilirsin." });
    const ids = selApps.map((a) => a.id);
    openMenu(e, [
      { label: "Hepsini sabitle", icon: Pin, onClick: () => patchSettings({ homePinned: [...new Set([...ctx.homePins, ...ids])] }) },
      { label: "Sabitlemeyi kaldır", icon: Pin, onClick: () => patchSettings({ homePinned: ctx.homePins.filter((i) => !ids.includes(i)) }) },
      { label: "Gizle", icon: EyeOff, onClick: () => { patchSettings({ hidden: [...new Set([...s.hidden, ...ids])] }); setSel(new Set()); } },
      { label: "Gizlemeyi kaldır", icon: Eye, onClick: () => patchSettings({ hidden: s.hidden.filter((i) => !ids.includes(i)) }) },
      { label: "Kategori ata", icon: Tag, sub: [...new Set([...Object.keys(CAT_ICON), ...m.categories.map((c) => c.name)])].map((c) => ({ label: c, onClick: () => patchSettings({ categoryOverride: { ...s.categoryOverride, ...Object.fromEntries(ids.map((i) => [i, c])) } }) })) },
      { label: "Yeni kategoriye taşı…", icon: Plus, onClick: async () => { const n = (await askText("Yeni kategori", "Kategori adı")) ?? ""; if (n.trim()) patchSettings({ categoryOverride: { ...s.categoryOverride, ...Object.fromEntries(ids.map((i) => [i, n.trim()])) } }); } },
      ...(mons.length > 1 ? [{ divider: true } as const, ...mons.map((mo) => ({ label: `${mo.label} ekranına taşı`, icon: Monitor, onClick: () => { const t = s.monitors[mo.id]?.appIds ?? m.apps.map((a) => a.id); patchMonitor(mo.id, { appIds: [...new Set([...t, ...ids])] }); } }))] : []),
      { divider: true },
      { label: "Seçimi temizle", onClick: () => setSel(new Set()) },
    ]);
  };

  const editScreen = (e: React.MouseEvent) => {
    const cur = screenIds ?? m.apps.map((a) => a.id);
    openMenu(e, [
      { label: "Bu ekranda tüm uygulamaları göster", icon: Layers, checked: !screenIds, onClick: () => patchMonitor(monitorId, { appIds: undefined }) },
      { label: "Yalnızca seçili uygulamaları bu ekrana ata", icon: SquareCheck, disabled: !sel.size, onClick: () => patchMonitor(monitorId, { appIds: [...sel] }) },
      { label: "Seçili uygulamaları bu ekrana ekle", icon: Plus, disabled: !sel.size, onClick: () => patchMonitor(monitorId, { appIds: [...new Set([...cur, ...sel])] }) },
      { label: "Seçili uygulamaları bu ekrandan çıkar", icon: Square, disabled: !sel.size || !screenIds, onClick: () => patchMonitor(monitorId, { appIds: cur.filter((i) => !sel.has(i)) }) },
    ]);
  };

  const catRows: { name: string; count: number; Icon: LucideIcon }[] = [
    { name: "Tümü", count: m.apps.length, Icon: LayoutGrid },
    { name: "Sabitlenenler", count: m.homePins.length, Icon: Pin },
    ...m.categories.map((c) => ({ ...c, Icon: CAT_ICON[c.name] ?? Tag })),
    ...(hiddenApps.length ? [{ name: "Gizlenenler", count: hiddenApps.length, Icon: EyeOff }] : []),
  ];

  const toolBtn = "btn !h-[2.1rem] !rounded-[0.6rem] !bg-[rgb(8_10_26/.55)] text-[0.78rem]";
  const newest = recentFiles.slice(0, 5);

  return (
    <div className="absolute inset-0 flex gap-[1rem] px-[0.9rem] pt-[5.9rem] pb-[9.5rem]">
      {/* Sol: kategoriler */}
      <Panel className="flex w-[16.4rem] shrink-0 flex-col px-[0.85rem] pt-[1.1rem]">
        <div className="flex items-center gap-3 px-1.5 pb-3">
          <LayoutGrid size={26} strokeWidth={1.4} className="text-[var(--ink-dim)]" />
          <h2 className="text-[1.45rem] font-medium leading-none">Uygulamalar</h2>
          <span className="ml-auto text-[0.9rem] text-[var(--ink-dim)]">{m.apps.length}</span>
        </div>
        <div className="flex-1 space-y-[0.2rem] overflow-y-auto pr-0.5">
          {catRows.map(({ name, count, Icon }) => (
            <button key={name} onClick={() => { setCat(name); setUnused(false); }} className={cn("flex h-[2.2rem] w-full items-center gap-3 rounded-[0.6rem] border px-3 text-[0.85rem]", cat === name ? "border-[rgb(var(--accent-rgb)/.6)] bg-[rgb(var(--accent-rgb)/.2)]" : "border-transparent hover:bg-white/[.06]")}>
              <Icon size={17} strokeWidth={1.6} className="text-[var(--ink-dim)]" /><span>{name}</span><span className="ml-auto text-[0.8rem] text-[var(--ink-dim)]">{count}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-xl border border-white/[.08] bg-white/[.03] p-3">
          <div className="flex items-center gap-3"><Layers size={22} strokeWidth={1.4} className="text-[var(--ink-dim)]" /><div><div className="text-[0.82rem] font-medium">Sistem Diski</div><div className="text-[0.72rem] text-[var(--ink-dim)]">{stats ? `${fmtSize(stats.diskUsed)} / ${fmtSize(stats.diskTotal)}` : "—"}</div></div></div>
          <div className="mt-2.5 h-[0.35rem] overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#7c5cf0] to-[#a78bfa]" style={{ width: `${stats ? (stats.diskUsed / stats.diskTotal) * 100 : 0}%` }} /></div>
        </div>
        <button onClick={(e) => openMenu(e, [
          { label: "Microsoft Store'u aç", icon: Download, onClick: async () => { const r = await bridge.openSettings("ms-windows-store://home"); if (!r.ok) pushNotice({ level: "warn", title: "Microsoft Store", body: r.error }); } },
          { label: "Uygulamalar ve özellikler", icon: Settings, onClick: async () => { const r = await bridge.openSettings("ms-settings:appsfeatures"); if (!r.ok) pushNotice({ level: "warn", title: "Windows ayarları", body: r.error }); } },
        ])} className="btn mb-3 mt-3 !h-[2.6rem] w-full !rounded-xl text-[0.85rem]"><Plus size={17} />Uygulama Ekle / Yükle</button>
      </Panel>

      {/* Orta */}
      <div className="flex min-w-0 flex-1 flex-col gap-[0.8rem] overflow-hidden">
        <div className="flex items-center gap-[0.55rem] pl-[0.8rem] pt-[0.05rem]">
          <div className="field flex h-[2.1rem] w-[20.2rem] items-center gap-2 px-3"><LayoutGrid size={0} className="hidden" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Uygulama ara..." className="min-w-0 flex-1 bg-transparent text-[0.82rem] outline-none placeholder:text-[var(--ink-dim)]" />
          </div>
          <Chip active={scope === "screen"} onClick={() => setScope("screen")} className="!h-[2.1rem] !px-4">Bu ekran</Chip>
          <Chip active={scope === "all"} onClick={() => setScope("all")} className="!h-[2.1rem] !px-4">Tümü</Chip>
          <button className={cn(toolBtn, "ml-3 min-w-[12.3rem] justify-between")} onClick={(e) => openMenu(e, (Object.keys(SORT_LABEL) as Sort[]).map((k) => ({ label: SORT_LABEL[k], checked: sort === k, onClick: () => setSort(k) })))}>
            <span className="flex items-center gap-2"><ArrowDownUp size={14} />Sırala: {SORT_LABEL[sort]}</span><ChevronDown size={14} />
          </button>
          <button className={cn(toolBtn, "min-w-[8.2rem] justify-between")} onClick={(e) => openMenu(e, [
            { label: "Tüm kategoriler", checked: cat === "Tümü", onClick: () => setCat("Tümü") },
            ...m.categories.map((c) => ({ label: c.name, checked: cat === c.name, onClick: () => setCat(c.name) })),
            { divider: true },
            { label: "Hiç başlatılmayanlar", icon: History, checked: unused, onClick: () => setUnused(!unused) },
          ])}><span className="flex items-center gap-2"><Filter size={14} />Filtre</span><ChevronDown size={14} /></button>
          <button className={cn(toolBtn, "!px-3")} onClick={() => { ui.selectMode(!u.selectMode); if (u.selectMode) setSel(new Set()); }}>
            {u.selectMode ? <SquareCheck size={15} className="text-[var(--accent)]" /> : <Square size={15} />}Çoklu seç
          </button>
          <div className="ml-auto flex overflow-hidden rounded-[0.6rem] border border-white/10">
            {([["grid", Grid2x2], ["list", List]] as const).map(([v, I]) => (
              <button key={v} onClick={() => setView(v)} className={cn("grid h-[2.1rem] w-[2.3rem] place-items-center", view === v ? "bg-[rgb(var(--accent-rgb)/.35)]" : "bg-[rgb(8_10_26/.55)] hover:bg-white/10")}><I size={16} /></button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-[0.85rem] overflow-y-auto pr-1">
          {cat === "Tümü" && !q && (
            <>
              <Panel className="px-[1.1rem] py-[0.95rem]">
                <PanelHead icon={Pin} title="Sabitlenen Uygulamalar" count={m.homePins.length} right={<SeeAll onClick={() => setCat("Sabitlenenler")} />} />
                <div className="mt-2 flex flex-wrap gap-x-1 gap-y-1">
                  {m.homePins.length === 0 && <span className="py-3 text-[0.78rem] text-[var(--ink-mute)]">Sabitlenmiş uygulama yok. Bir uygulamaya sağ tıklayıp “Sabitle” seç.</span>}
                  {m.homePins.slice(0, 11).map((a) => <Tile key={a.id} a={a} boxed />)}
                  {m.homePins.length > 11 && <button onClick={() => setCat("Sabitlenenler")} className="mt-3 grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-white/20"><MoreHorizontal size={16} /></button>}
                </div>
              </Panel>
              <div className="grid grid-cols-[1.2fr_1fr] gap-[0.85rem]">
                <Panel className="px-[1.1rem] py-[0.95rem]">
                  <PanelHead icon={Clock} title="Sık Kullanılanlar" count={frequent.length} />
                  <div className="mt-2 flex flex-wrap">{frequent.length === 0 ? <span className="py-3 text-[0.78rem] text-[var(--ink-mute)]">MOG üzerinden başlattıkça burada görünür.</span> : frequent.map((a) => <Tile key={a.id} a={a} boxed />)}</div>
                </Panel>
                <Panel className="px-[1.1rem] py-[0.95rem]">
                  <PanelHead icon={History} title="Son Kullanılanlar" count={lastUsed.length} />
                  <div className="mt-2 flex flex-wrap">{lastUsed.length === 0 ? <span className="py-3 text-[0.78rem] text-[var(--ink-mute)]">Henüz uygulama başlatılmadı.</span> : lastUsed.map((a) => <Tile key={a.id} a={a} boxed />)}</div>
                </Panel>
              </div>
            </>
          )}
          <Panel className="px-[1.1rem] py-[0.95rem]">
            <PanelHead icon={LayoutGrid} title={cat === "Tümü" ? "Tüm Uygulamalar" : cat} count={filtered.length} right={<button onClick={() => setOpen(!open)} className="text-[var(--ink-dim)] hover:text-white">{open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</button>} />
            {open && (
              <div className={cn("mt-3", view === "grid" ? "grid [grid-template-columns:repeat(auto-fill,minmax(5.3rem,1fr))] gap-y-1" : "space-y-0.5")}>
                {!m.ready && <Empty icon={LayoutGrid} text="Uygulamalar yükleniyor…" />}
                {m.ready && filtered.length === 0 && <div className="col-span-full"><Empty icon={LayoutGrid} text="Gösterilecek uygulama yok" sub={cat === "Gizlenenler" ? "Gizlenen uygulama yok." : "Arama veya filtreyi değiştir."} /></div>}
                {view === "grid"
                  ? filtered.map((a) => <Tile key={a.id} a={a} size={46} />)
                  : filtered.map((a) => (
                    <button key={a.id} onClick={(e) => click(a, e)} onContextMenu={(e) => openMenu(e, appMenu(a, ctx))} className={cn("flex h-[2.6rem] w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-white/[.06]", sel.has(a.id) && "bg-[rgb(var(--accent-rgb)/.2)]")}>
                      <AppIcon iconKey={a.iconKey} iconData={a.iconData} category={a.category} size={28} />
                      <span className="flex-1 text-[0.84rem]">{a.name}</span><span className="text-[0.74rem] text-[var(--ink-mute)]">{a.category}</span>
                    </button>
                  ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* Sağ */}
      <div className="flex w-[20.3rem] shrink-0 flex-col gap-[0.85rem]">
        <Panel className="px-[1.1rem] py-[0.95rem]">
          <PanelHead icon={Download} title="Yeni Gelenler" right={<SeeAll onClick={() => go("files")} />} />
          <div className="mt-2 space-y-0.5">
            {newest.length === 0 && <Empty icon={Download} text="Yeni dosya yok" />}
            {newest.map((e) => (
              <div key={e.path} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:bg-white/[.05]">
                <FileGlyph e={e} size={30} />
                <div className="min-w-0 flex-1"><div className="truncate text-[0.76rem] font-medium">{e.name}</div><div className="text-[0.64rem] text-[var(--ink-mute)]">{e.label}{!e.isDir && ` • ${fmtSize(e.size)}`}</div></div>
                <span className="text-[0.66rem] text-[var(--ink-dim)]">{relTime(e.mtime)}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="px-[1.1rem] py-[0.95rem]">
          <PanelHead icon={Layers} title="Yönetim & Hızlı İşlemler" />
          <div className="mt-3 space-y-[0.5rem]">
            {([
              [SquareCheck, `Toplu İşlem (Seçili: ${sel.size})`, bulk],
              [Monitor, "Bu Ekranın Uygulamalarını Düzenle", editScreen],
              [Tag, "Kategorileri Yönet", (e: React.MouseEvent) => openMenu(e, [...m.categories.map((c) => ({ label: `${c.name} (${c.count})`, icon: Tag, onClick: () => setCat(c.name) })), { divider: true }, { label: "Kategori ata/oluştur (seçili uygulamalar)", icon: Plus, disabled: !sel.size, onClick: async () => { const n = (await askText("Kategori ata / oluştur", "Kategori adı")) ?? ""; if (n.trim()) patchSettings({ categoryOverride: { ...s.categoryOverride, ...Object.fromEntries([...sel].map((i) => [i, n.trim()])) } }); } }])],
              [showHidden ? EyeOff : Eye, showHidden ? "Gizlenenleri Sakla" : "Gizlenen Uygulamaları Göster", () => { setShowHidden(!showHidden); setCat("Tümü"); }],
              [Trash2, "Kullanılmayanları Listele", () => { setUnused(!unused); setCat("Tümü"); }],
              [Settings, "Uygulama Ayarları", async () => { const r = await bridge.openSettings("ms-settings:appsfeatures"); if (!r.ok) pushNotice({ level: "warn", title: "Windows ayarları", body: r.error }); }],
            ] as [LucideIcon, string, (e: React.MouseEvent) => void][]).map(([I, l, f]) => (
              <button key={l} onClick={f} className="btn !h-[2.45rem] w-full !justify-start gap-3 !rounded-lg px-3.5 text-[0.8rem]"><I size={17} strokeWidth={1.5} />{l}</button>
            ))}
          </div>
        </Panel>
        <span className="hidden"><Star /></span>
      </div>
    </div>
  );
}
