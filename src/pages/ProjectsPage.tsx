import { Archive, FolderOpen, GitBranch, Search, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FileGlyph } from "../components/FileIcon";
import { Chip, Empty, Panel } from "../components/ui";
import { send } from "../lib/agent";
import { bridge } from "../lib/bridge";
import { buildProjects, classify, fmtSize, relTime } from "../lib/classify";
import { pushNotice } from "../lib/store";
import type { Classified } from "../lib/types";
import { go } from "../lib/ui";

export function ProjectsPage() {
  const [all, setAll] = useState<Classified[] | null>(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState("Tümü");
  useEffect(() => {
    let dead = false;
    const load = async () => {
      const roots = await bridge.fs.roots();
      const lists = await Promise.all(roots.map((r) => bridge.fs.list(r.path).catch(() => [])));
      const recent = await bridge.fs.recent(400);
      const map = new Map<string, Classified>();
      [...lists.flat(), ...recent].forEach((e) => map.set(e.path, classify(e)));
      if (!dead) setAll([...map.values()]);
    };
    load();
    const off = bridge.fs.onChange(load);
    return () => { dead = true; off(); };
  }, []);
  const groups = useMemo(() => buildProjects(all ?? []), [all]);
  const types = [...new Set(groups.map((g) => g.type))];
  const list = groups.filter((g) => (type === "Tümü" || g.type === type) && (!q || g.name.toLowerCase().includes(q.toLowerCase())));
  const open = async (p: string) => { const r = await bridge.fs.open(p); if (!r.ok) pushNotice({ level: "warn", title: "Açılamadı", body: r.error }); };

  return (
    <div className="absolute inset-0 px-[2.2rem] pt-[5.9rem] pb-[9.5rem]">
      <Panel className="flex h-full flex-col px-[1.3rem] py-[1.1rem]">
        <div className="flex items-center gap-3">
          <GitBranch size={26} strokeWidth={1.4} className="text-[var(--ink-dim)]" /><h2 className="text-[1.45rem] font-medium leading-none">Projeler</h2><span className="text-[0.9rem] text-[var(--ink-dim)]">{list.length}</span>
          <div className="field ml-6 flex h-[2.1rem] w-[18rem] items-center gap-2 px-3"><Search size={15} className="text-[var(--ink-dim)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Proje ara..." className="min-w-0 flex-1 bg-transparent text-[0.82rem] outline-none placeholder:text-[var(--ink-dim)]" /></div>
          <div className="ml-4 flex flex-wrap gap-1.5"><Chip active={type === "Tümü"} onClick={() => setType("Tümü")}>Tümü</Chip>{types.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}</div>
        </div>
        <p className="mt-2 text-[0.72rem] text-[var(--ink-mute)]">Aynı projeye ait klasörler, arşivler ve sürümler ad benzerliğiyle ilişkilendirilir. Dosyalar taşınmaz veya silinmez.</p>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {!all && <Empty icon={GitBranch} text="Projeler taranıyor…" />}
          {all && list.length === 0 && <Empty icon={GitBranch} text="Proje bulunamadı" sub="package.json, .git, *.sln, pubspec.yaml gibi proje işaretçileri olan klasörler burada listelenir." />}
          <div className="grid [grid-template-columns:repeat(auto-fill,minmax(22rem,1fr))] gap-3">
            {list.map((g) => (
              <div key={g.key} className="rounded-xl border border-white/[.08] bg-white/[.03] p-4">
                <div className="flex items-center gap-3">
                  {g.folder ? <FileGlyph e={g.folder} size={42} /> : <Archive size={34} className="text-amber-300" />}
                  <div className="min-w-0 flex-1"><div className="truncate text-[1rem] font-semibold">{g.name}</div><div className="text-[0.72rem] text-[var(--ink-dim)]">{g.type} • {g.members.length} ilişkili öğe • {relTime(g.latest)}</div></div>
                </div>
                <div className="mt-3 space-y-1">
                  {g.members.slice(0, 5).map((m) => (
                    <button key={m.path} onDoubleClick={() => open(m.path)} className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left hover:bg-white/5">
                      <FileGlyph e={m} size={22} /><span className="min-w-0 flex-1 truncate text-[0.76rem]">{m.name}</span><span className="text-[0.66rem] text-[var(--ink-mute)]">{m.isDir ? "Klasör" : fmtSize(m.size)}</span>
                    </button>
                  ))}
                  {g.members.length > 5 && <div className="px-1.5 text-[0.68rem] text-[var(--ink-mute)]">+{g.members.length - 5} öğe daha</div>}
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="btn" disabled={!g.folder} onClick={() => g.folder && open(g.folder.path)}><FolderOpen size={13} />Klasörü aç</button>
                  <button className="btn" onClick={() => { send(`“${g.name}” projesini analiz et. İlişkili öğeler: ${g.members.map((m) => m.name).join(", ")}`); go("ai"); }}><Sparkles size={13} />Gemini ile incele</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
