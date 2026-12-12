import { Check, ChevronRight, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "../utils/cn";

export interface MenuItem {
  label?: string;
  icon?: LucideIcon;
  onClick?: () => void;
  sub?: MenuItem[];
  divider?: boolean;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  hint?: string;
}

interface MenuState { x: number; y: number; items: MenuItem[] | null }
let st: MenuState = { x: 0, y: 0, items: null };
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export function openMenu(e: { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }, items: MenuItem[]) {
  e.preventDefault?.();
  e.stopPropagation?.();
  st = { x: e.clientX, y: e.clientY, items: items.filter((i, idx, a) => !(i.divider && (idx === 0 || a[idx - 1]?.divider))) };
  emit();
}
export function closeMenu() {
  if (st.items) {
    st = { ...st, items: null };
    emit();
  }
}

function List({ items, depth = 0 }: { items: MenuItem[]; depth?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="glass-pop pop min-w-[11.6rem] p-1.5 text-[0.8rem]" onContextMenu={(e) => e.preventDefault()}>
      {items.map((it, i) =>
        it.divider ? (
          <div key={i} className="mx-1 my-1 h-px bg-white/10" />
        ) : (
          <div key={i} className="relative" onMouseEnter={() => setOpen(it.sub ? i : null)}>
            <button
              disabled={it.disabled}
              onClick={() => {
                if (it.sub) return setOpen(i);
                it.onClick?.();
                closeMenu();
              }}
              className={cn(
                "flex h-[2rem] w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-white/10 disabled:opacity-40",
                open === i && "bg-white/10",
                it.danger && "text-rose-300",
              )}
            >
              <span className="grid w-4 place-items-center text-[var(--ink-dim)]">{it.icon ? <it.icon size={15} strokeWidth={1.7} /> : it.checked ? <Check size={14} /> : null}</span>
              <span className="flex-1 whitespace-nowrap">{it.label}</span>
              {it.hint && <span className="text-[0.68rem] text-[var(--ink-mute)]">{it.hint}</span>}
              {it.checked && it.icon && <Check size={13} className="text-[var(--accent)]" />}
              {it.sub && <ChevronRight size={14} className="text-[var(--ink-dim)]" />}
            </button>
            {it.sub && open === i && <SubMenu items={it.sub} depth={depth + 1} />}
          </div>
        ),
      )}
    </div>
  );
}

function SubMenu({ items, depth }: { items: MenuItem[]; depth: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: string; top: number }>({ left: "calc(100% - 4px)", top: -6 });
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const left = r.right > innerWidth - 8 ? "auto" : "calc(100% - 4px)";
    const top = r.bottom > innerHeight - 8 ? -6 - (r.bottom - innerHeight + 12) : -6;
    setPos({ left, top });
    if (left === "auto" && ref.current) ref.current.style.right = "calc(100% - 4px)";
  }, []);
  return (
    <div ref={ref} className="absolute z-10" style={{ left: pos.left, top: pos.top }}>
      <List items={items} depth={depth} />
    </div>
  );
}

export function MenuHost() {
  const s = useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => st);
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    if (!s.items) return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setP({ x: Math.max(6, Math.min(s.x, innerWidth - r.width - 6)), y: Math.max(6, Math.min(s.y, innerHeight - r.height - 6)) });
  }, [s]);
  useEffect(() => {
    if (!s.items) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeMenu();
    window.addEventListener("keydown", k);
    window.addEventListener("blur", closeMenu);
    return () => {
      window.removeEventListener("keydown", k);
      window.removeEventListener("blur", closeMenu);
    };
  }, [s.items]);
  if (!s.items) return null;
  return (
    <div className="fixed inset-0 z-[200]" onMouseDown={closeMenu} onContextMenu={(e) => { e.preventDefault(); closeMenu(); }}>
      <div ref={ref} className="absolute" style={{ left: p.x, top: p.y }} onMouseDown={(e) => e.stopPropagation()}>
        <List items={s.items} />
      </div>
    </div>
  );
}
