import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Electron'da window.prompt/confirm güvenilir olmadığından uygulama içi diyaloglar. */
interface D { kind: "text" | "confirm"; title: string; body?: string; placeholder?: string; initial?: string; resolve: (v: any) => void }
let cur: D | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export function askText(title: string, placeholder = "", initial = ""): Promise<string | null> {
  return new Promise((resolve) => { cur = { kind: "text", title, placeholder, initial, resolve }; emit(); });
}
export function askConfirm(title: string, body?: string): Promise<boolean> {
  return new Promise((resolve) => { cur = { kind: "confirm", title, body, resolve }; emit(); });
}

export function DialogHost() {
  const d = useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => cur);
  const [v, setV] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setV(d?.initial ?? ""); setTimeout(() => ref.current?.focus(), 30); }, [d]);
  if (!d) return null;
  const close = (val: any) => { cur = null; emit(); d.resolve(val); };
  return (
    <div className="fixed inset-0 z-[300] grid place-items-center bg-black/45 fade" onMouseDown={() => close(d.kind === "text" ? null : false)}>
      <form className="glass-pop pop w-[24rem] p-5" onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); close(d.kind === "text" ? v.trim() || null : true); }}>
        <div className="text-[1rem] font-semibold">{d.title}</div>
        {d.body && <p className="mt-1.5 text-[0.8rem] leading-snug text-[var(--ink-dim)]">{d.body}</p>}
        {d.kind === "text" && <input ref={ref} value={v} onChange={(e) => setV(e.target.value)} placeholder={d.placeholder} className="field mt-3 h-[2.3rem] w-full px-3 text-[0.84rem] outline-none" onKeyDown={(e) => e.key === "Escape" && close(null)} />}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => close(d.kind === "text" ? null : false)}>İptal</button>
          <button type="submit" className="btn btn-primary" autoFocus={d.kind === "confirm"}>Tamam</button>
        </div>
      </form>
    </div>
  );
}
