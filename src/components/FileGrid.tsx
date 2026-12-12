import { useEffect, useMemo, useRef, useState } from "react";
import { backgroundMenu, fileOps, itemMenu } from "../lib/fileops";
import type { Classified } from "../lib/types";
import { cn } from "../utils/cn";
import { FileGlyph } from "./FileIcon";
import { openMenu } from "./Menu";

const SCALE = { small: { w: 4.6, i: 30 }, medium: { w: 5.5, i: 40 }, large: { w: 6.8, i: 54 } } as const;

export function FileGrid({
  entries, dir, scale = "medium", layout = "wrap", onOpen, reload, desktop, empty, groups, onSelect,
}: {
  entries: Classified[];
  dir: string;
  scale?: "small" | "medium" | "large";
  layout?: "wrap" | "column";
  onOpen: (e: Classified) => void;
  reload: () => void;
  desktop?: boolean;
  empty?: React.ReactNode;
  groups?: undefined;
  onSelect?: (sel: Classified[]) => void;
}) {
  void groups;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const last = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, HTMLElement>());
  const c = SCALE[scale];

  useEffect(() => setSel((s) => new Set([...s].filter((p) => entries.some((e) => e.path === p)))), [entries]);
  useEffect(() => onSelect?.(entries.filter((e) => sel.has(e.path))), [sel, entries]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = useMemo(() => entries.filter((e) => sel.has(e.path)), [entries, sel]);
  const hooks = { dir, refresh: reload, startRename: setRenaming, showDesktopOps: desktop };

  const click = (e: React.MouseEvent, it: Classified) => {
    e.stopPropagation();
    root.current?.focus();
    if (e.shiftKey && last.current) {
      const a = entries.findIndex((x) => x.path === last.current);
      const b = entries.findIndex((x) => x.path === it.path);
      setSel(new Set(entries.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.path)));
    } else if (e.ctrlKey || e.metaKey) {
      setSel((s) => {
        const n = new Set(s);
        n.has(it.path) ? n.delete(it.path) : n.add(it.path);
        return n;
      });
      last.current = it.path;
    } else {
      setSel(new Set([it.path]));
      last.current = it.path;
    }
  };

  const onKey = async (e: React.KeyboardEvent) => {
    if (renaming) return;
    const paths = selected.map((s) => s.path);
    if (e.key === "F2" && selected.length === 1) setRenaming(selected[0].path);
    else if (e.key === "Delete" && paths.length) { await fileOps.trash(paths); reload(); }
    else if (e.key === "Enter" && selected.length === 1) onOpen(selected[0]);
    else if (e.key === "Escape") setSel(new Set());
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); setSel(new Set(entries.map((x) => x.path))); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && paths.length) fileOps.copy(paths);
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x" && paths.length) fileOps.cut(paths);
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") { await fileOps.paste(dir); reload(); }
  };

  const startBox = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("[data-item]")) return;
    const r = root.current!.getBoundingClientRect();
    const x0 = e.clientX - r.left + root.current!.scrollLeft;
    const y0 = e.clientY - r.top + root.current!.scrollTop;
    if (!e.ctrlKey) setSel(new Set());
    root.current!.focus();
    const move = (m: PointerEvent) => {
      const x1 = m.clientX - r.left + root.current!.scrollLeft;
      const y1 = m.clientY - r.top + root.current!.scrollTop;
      setBox({ x0, y0, x1, y1 });
      const L = Math.min(x0, x1), R = Math.max(x0, x1), T = Math.min(y0, y1), B = Math.max(y0, y1);
      const hit = new Set<string>();
      refs.current.forEach((el, p) => {
        const b = el.getBoundingClientRect();
        const ex0 = b.left - r.left + root.current!.scrollLeft, ey0 = b.top - r.top + root.current!.scrollTop;
        if (ex0 < R && ex0 + b.width > L && ey0 < B && ey0 + b.height > T) hit.add(p);
      });
      setSel(hit);
    };
    const up = () => { setBox(null); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const dropOn = async (e: React.DragEvent, target: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDrop(null);
    try {
      const paths: string[] = JSON.parse(e.dataTransfer.getData("application/x-mog-paths") || "[]");
      const movable = paths.filter((p) => p !== target && p.slice(0, p.lastIndexOf("\\")) !== target);
      if (movable.length) { await fileOps.move(movable, target); reload(); }
    } catch { /* yoksay */ }
  };

  return (
    <div
      ref={root}
      tabIndex={0}
      onKeyDown={onKey}
      onPointerDown={startBox}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setSel(new Set()); openMenu(e, backgroundMenu(hooks)); }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-mog-paths")) e.preventDefault(); }}
      onDrop={(e) => dropOn(e, dir)}
      className={cn("relative h-full w-full outline-none", layout === "column" ? "grid content-start justify-start overflow-hidden" : "flex flex-wrap content-start gap-1 overflow-y-auto")}
      style={layout === "column" ? { gridAutoFlow: "column", gridTemplateRows: `repeat(auto-fill, ${c.i / 16 + 3.3}rem)`, gridAutoColumns: `${c.w}rem` } : undefined}
    >
      {entries.map((it) => {
        const on = sel.has(it.path);
        return (
          <div
            key={it.path}
            data-item
            ref={(el) => { el ? refs.current.set(it.path, el) : refs.current.delete(it.path); }}
            draggable={renaming !== it.path}
            onDragStart={(e) => {
              const paths = on ? [...sel] : [it.path];
              if (!on) setSel(new Set([it.path]));
              e.dataTransfer.setData("application/x-mog-paths", JSON.stringify(paths));
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => { if (it.isDir && e.dataTransfer.types.includes("application/x-mog-paths")) { e.preventDefault(); e.stopPropagation(); setDrop(it.path); } }}
            onDragLeave={() => setDrop((d) => (d === it.path ? null : d))}
            onDrop={(e) => it.isDir && dropOn(e, it.path)}
            onClick={(e) => click(e, it)}
            onDoubleClick={() => onOpen(it)}
            onContextMenu={(e) => {
              e.stopPropagation();
              const cur = on ? selected : [it];
              if (!on) setSel(new Set([it.path]));
              openMenu(e, itemMenu(cur, hooks));
            }}
            className={cn("flex flex-col items-center gap-1 rounded-lg border border-transparent px-1 py-1.5 text-center", on ? "border-[rgb(var(--accent-rgb)/.55)] bg-[rgb(var(--accent-rgb)/.22)]" : "hover:bg-white/[.07]", drop === it.path && "!border-[var(--accent)] bg-[rgb(var(--accent-rgb)/.3)]")}
            style={{ width: layout === "wrap" ? `${c.w}rem` : undefined }}
            title={`${it.name}\n${it.label}`}
          >
            <FileGlyph e={it} size={c.i} />
            {renaming === it.path ? (
              <input
                autoFocus
                defaultValue={it.name}
                onFocus={(e) => e.currentTarget.setSelectionRange(0, it.name.lastIndexOf(".") > 0 && !it.isDir ? it.name.lastIndexOf(".") : it.name.length)}
                onClick={(e) => e.stopPropagation()}
                onBlur={async (e) => { const v = e.currentTarget.value.trim(); setRenaming(null); await fileOps.rename(it.path, v); reload(); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = it.name; setRenaming(null); } e.stopPropagation(); }}
                className="field w-full px-1 text-center text-[0.7rem] outline-none"
              />
            ) : (
              <span className="line-clamp-2 w-full break-words text-[0.7rem] leading-[1.15] [text-shadow:0_1px_3px_rgba(0,0,0,.8)]">{it.name}</span>
            )}
          </div>
        );
      })}
      {entries.length === 0 && empty}
      {box && <div className="pointer-events-none absolute z-10 border border-[var(--accent)] bg-[rgb(var(--accent-rgb)/.18)]" style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }} />}
    </div>
  );
}
