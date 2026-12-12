import { EyeOff, Eye, Gamepad2, ImagePlus, Pin, Play, Search, Square, SquareCheck, Tag, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { askText } from "../components/Dialog";
import { GameCover } from "../components/FileIcon";
import { openMenu } from "../components/Menu";
import { Chip, Empty, Panel } from "../components/ui";
import { launchGame } from "../lib/agent";
import { bridge } from "../lib/bridge";
import { useGames } from "../lib/data";
import { patchSettings, pushNotice, useSettings } from "../lib/store";
import type { GameItem } from "../lib/types";
import { cn } from "../utils/cn";

export function GamesPage() {
  const games = useGames();
  const s = useSettings();
  const [q, setQ] = useState("");
  const [plat, setPlat] = useState("Tümü");
  const [col, setCol] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [multi, setMulti] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [lastErr, setLastErr] = useState<{ name: string; msg: string } | null>(null);

  const all = useMemo(() => (games ?? []).map((g) => ({ ...g, coverUrl: s.iconOverride[g.id] ?? g.coverUrl })), [games, s.iconOverride]);
  const plats = [...new Set(all.map((g) => g.platform))];
  const list = all
    .filter((g) => showHidden ? s.hiddenGames.includes(g.id) : !s.hiddenGames.includes(g.id))
    .filter((g) => plat === "Tümü" || g.platform === plat)
    .filter((g) => !col || (s.collections[col] ?? []).includes(g.id))
    .filter((g) => !q || g.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(s.pinnedGames.includes(b.id)) - Number(s.pinnedGames.includes(a.id)) || a.name.localeCompare(b.name, "tr"));

  const play = async (g: GameItem) => {
    setBusy(g.id);
    const r = await launchGame(g);
    setBusy(null);
    setLastErr(r.ok ? null : { name: g.name, msg: r.error ?? "Bilinmeyen hata" });
  };
  const toggle = (arr: string[], id: string) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  const menu = (e: React.MouseEvent, g: GameItem) => openMenu(e, [
    { label: "Oyna", icon: Play, onClick: () => play(g) },
    { label: s.pinnedGames.includes(g.id) ? "Sabitlemeyi kaldır" : "Sabitle", icon: Pin, onClick: () => patchSettings({ pinnedGames: toggle(s.pinnedGames, g.id) }) },
    { label: s.hiddenGames.includes(g.id) ? "Göster" : "Gizle", icon: s.hiddenGames.includes(g.id) ? Eye : EyeOff, onClick: () => patchSettings({ hiddenGames: toggle(s.hiddenGames, g.id) }) },
    { divider: true },
    { label: "Kapak / simge değiştir", icon: ImagePlus, onClick: async () => { const d = await bridge.pickImage(); if (d) patchSettings({ iconOverride: { ...s.iconOverride, [g.id]: d } }); } },
    ...(s.iconOverride[g.id] ? [{ label: "Özgün kapağa dön", icon: X, onClick: () => { const { [g.id]: _, ...rest } = s.iconOverride; patchSettings({ iconOverride: rest }); } }] : []),
    { divider: true },
    { label: "Koleksiyona ekle", icon: Tag, sub: [...Object.keys(s.collections).map((c) => ({ label: c, checked: (s.collections[c] ?? []).includes(g.id), onClick: () => patchSettings({ collections: { ...s.collections, [c]: toggle(s.collections[c] ?? [], g.id) } }) })), { label: "Yeni koleksiyon…", icon: Plus, onClick: async () => { const n = await askText("Yeni koleksiyon", "Koleksiyon adı"); if (n) patchSettings({ collections: { ...s.collections, [n]: [g.id] } }); } }] },
  ]);
  const bulk = (e: React.MouseEvent) => {
    const ids = [...sel];
    if (!ids.length) return pushNotice({ level: "info", title: "Önce oyun seç" });
    openMenu(e, [
      { label: "Sabitle", icon: Pin, onClick: () => patchSettings({ pinnedGames: [...new Set([...s.pinnedGames, ...ids])] }) },
      { label: "Gizle", icon: EyeOff, onClick: () => { patchSettings({ hiddenGames: [...new Set([...s.hiddenGames, ...ids])] }); setSel(new Set()); } },
      { label: "Yeni koleksiyon oluştur…", icon: Plus, onClick: async () => { const n = await askText("Yeni koleksiyon", "Koleksiyon adı"); if (n) patchSettings({ collections: { ...s.collections, [n]: ids } }); } },
    ]);
  };

  return (
    <div className="absolute inset-0 px-[2.2rem] pt-[5.9rem] pb-[9.5rem]">
      <Panel className="flex h-full flex-col px-[1.3rem] py-[1.1rem]">
        <div className="flex items-center gap-3">
          <Gamepad2 size={26} strokeWidth={1.4} className="text-[var(--ink-dim)]" /><h2 className="text-[1.45rem] font-medium leading-none">Oyunlar</h2><span className="text-[0.9rem] text-[var(--ink-dim)]">{list.length}</span>
          <div className="field ml-6 flex h-[2.1rem] w-[18rem] items-center gap-2 px-3"><Search size={15} className="text-[var(--ink-dim)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Oyun ara..." className="min-w-0 flex-1 bg-transparent text-[0.82rem] outline-none placeholder:text-[var(--ink-dim)]" /></div>
          <div className="ml-auto flex items-center gap-2">
            {multi && <button className="btn" onClick={bulk}>Toplu işlem ({sel.size})</button>}
            <button className="btn" onClick={() => { setMulti(!multi); setSel(new Set()); }}>{multi ? <SquareCheck size={15} className="text-[var(--accent)]" /> : <Square size={15} />}Toplu seç</button>
            <button className="btn" onClick={() => setShowHidden(!showHidden)}>{showHidden ? <Eye size={14} /> : <EyeOff size={14} />}{showHidden ? "Görünenler" : `Gizlenenler (${s.hiddenGames.length})`}</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Chip active={plat === "Tümü"} onClick={() => setPlat("Tümü")}>Tümü</Chip>
          {plats.map((p) => <Chip key={p} active={plat === p} onClick={() => setPlat(p)}>{p}</Chip>)}
          {Object.keys(s.collections).length > 0 && <span className="mx-1 h-5 w-px bg-white/10" />}
          {Object.keys(s.collections).map((c) => <Chip key={c} active={col === c} onClick={() => setCol(col === c ? null : c)}><Tag size={11} className="mr-1 inline" />{c}</Chip>)}
        </div>
        {lastErr && (
          <div className="mt-3 flex items-start gap-3 rounded-lg border border-rose-400/30 bg-rose-500/[.08] px-3 py-2 text-[0.78rem]">
            <X size={16} className="mt-0.5 shrink-0 text-rose-400" /><div className="flex-1"><b>{lastErr.name} başlatılamadı.</b> <span className="text-rose-100/90">{lastErr.msg}</span></div>
            <button onClick={() => setLastErr(null)}><X size={14} /></button>
          </div>
        )}
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          {games && list.length === 0 && <Empty icon={Gamepad2} text="Oyun bulunamadı" sub="Steam, Epic Games, Riot, Xbox, EA, Ubisoft ve Battle.net kütüphaneleri taranır. Kurulu oyun yoksa liste boş kalır; oyun başlatıcıları oyun olarak listelenmez." />}
          {!games && <Empty icon={Gamepad2} text="Oyun kütüphanesi taranıyor…" />}
          <div className="grid [grid-template-columns:repeat(auto-fill,minmax(9.2rem,1fr))] gap-4">
            {list.map((g) => {
              const on = sel.has(g.id);
              return (
                <button key={g.id} onClick={() => (multi ? setSel((p) => { const n = new Set(p); n.has(g.id) ? n.delete(g.id) : n.add(g.id); return n; }) : play(g))} onContextMenu={(e) => menu(e, g)}
                  className={cn("group relative text-left transition-transform hover:-translate-y-0.5", on && "ring-2 ring-[var(--accent)] rounded-xl")}>
                  <GameCover g={g} className="aspect-[3/4] w-full rounded-xl ring-1 ring-white/10 shadow-lg" />
                  <div className="mt-1.5 truncate text-[0.82rem] font-medium">{g.name}</div>
                  <div className="flex items-center gap-1.5 text-[0.68rem] text-[var(--ink-mute)]">{g.platform}{g.playtime && ` • ${g.playtime}`}{s.pinnedGames.includes(g.id) && <Pin size={10} className="text-[var(--accent)]" />}</div>
                  {busy === g.id && <div className="absolute inset-0 grid place-items-center rounded-xl bg-black/55 text-[0.78rem]">Başlatılıyor…</div>}
                  <span className="absolute right-2 top-2 hidden h-8 w-8 place-items-center rounded-full bg-black/60 group-hover:grid"><Play size={14} fill="currentColor" /></span>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>
    </div>
  );
}
