import { ArrowRight, type LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../utils/cn";

export function Panel({ className, children, style, onContextMenu }: { className?: string; children: ReactNode; style?: CSSProperties; onContextMenu?: (e: React.MouseEvent) => void }) {
  return <section onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu?.(e); }} style={style} className={cn("glass min-w-0 overflow-hidden", className)}>{children}</section>;
}

export function PanelHead({ icon: Icon, title, count, right, className }: { icon?: LucideIcon; title: string; count?: number | string; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      {Icon && <Icon size={19} strokeWidth={1.7} className="text-[var(--ink-dim)]" />}
      <h2 className="text-[1.05rem] font-semibold leading-none tracking-[-0.005em]">{title}</h2>
      {count !== undefined && <span className="text-[0.82rem] text-[var(--ink-dim)]">{count}</span>}
      <div className="ml-auto flex items-center gap-2">{right}</div>
    </div>
  );
}

export function SeeAll({ onClick, label = "Tümünü Gör" }: { onClick?: () => void; label?: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 whitespace-nowrap text-[0.72rem] text-[var(--ink-dim)] hover:text-white">
      {label} <ArrowRight size={13} />
    </button>
  );
}

export function Chip({ active, children, onClick, className }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-[1.75rem] rounded-full border px-3.5 text-[0.76rem] transition-colors",
        active
          ? "border-[rgb(var(--accent-rgb)/.75)] bg-[rgb(var(--accent-rgb)/.38)] text-white"
          : "border-white/10 bg-white/[.035] text-[var(--ink)] hover:bg-white/[.08]",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn("relative h-[1.35rem] w-[2.4rem] shrink-0 rounded-full transition-colors disabled:opacity-40", on ? "bg-[var(--accent)]" : "bg-white/15")}
    >
      <span className={cn("absolute top-[0.15rem] h-[1.05rem] w-[1.05rem] rounded-full bg-white shadow transition-all", on ? "left-[1.2rem]" : "left-[0.15rem]")} />
    </button>
  );
}

export function Bar({ value, className, from, to }: { value: number; className?: string; from: string; to: string }) {
  return (
    <div className={cn("h-[0.38rem] overflow-hidden rounded-full bg-white/10", className)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: `linear-gradient(90deg,${from},${to})` }} />
    </div>
  );
}

export function Empty({ icon: Icon, text, sub }: { icon: LucideIcon; text: string; sub?: string }) {
  return (
    <div className="flex h-full min-h-[4rem] flex-col items-center justify-center gap-1.5 py-4 text-center text-[var(--ink-mute)]">
      <Icon size={22} strokeWidth={1.5} />
      <div className="text-[0.8rem] text-[var(--ink-dim)]">{text}</div>
      {sub && <div className="max-w-[22rem] text-[0.7rem] leading-snug">{sub}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-[1px] text-[0.65rem] text-[var(--ink-dim)]">{children}</kbd>;
}
