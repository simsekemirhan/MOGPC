import { Archive, FileAudio, FileCode, FileText, FileVideo, Film, Image as ImageIcon, Music, PackageOpen, File as FileGeneric, Box } from "lucide-react";
import { isNative } from "../lib/bridge";
import type { Classified, GameItem } from "../lib/types";
import { FolderIcon } from "./AppIcon";

const TILE = (bg: string, children: React.ReactNode, size: number, badge?: string) => (
  <div style={{ width: size, height: size * 1.0, background: bg, borderRadius: size * 0.2 }} className="relative grid shrink-0 place-items-center shadow-[0_2px_6px_rgba(0,0,0,.35)]">
    {children}
    {badge && <span className="absolute bottom-[8%] text-[0.5rem] font-bold tracking-wide text-white/95" style={{ fontSize: size * 0.2 }}>{badge}</span>}
  </div>
);

export function thumbOf(e: { thumb?: string; path: string; ext: string }): string | undefined {
  if (e.thumb) return e.thumb;
  if (isNative && /^(jpe?g|png|gif|webp|bmp|svg|avif)$/i.test(e.ext)) return `file:///${encodeURI(e.path.replace(/\\/g, "/"))}`;
  return undefined;
}

export function FileGlyph({ e, size = 36 }: { e: Classified; size?: number }) {
  if (e.icon && e.kind !== "image") return <img src={e.icon} width={size} height={size} alt="" draggable={false} className="shrink-0 object-contain" />;
  const ico = size * 0.5;
  switch (e.kind) {
    case "folder":
      return <FolderIcon size={size} />;
    case "project":
      return <FolderIcon size={size} tone="#f2b53a" />;
    case "archive": {
      const tone = e.ext === "rar" ? "#9b6fe0" : e.ext === "7z" ? "#3fb6a8" : "#f2b53a";
      return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <FolderIcon size={size} tone={tone} />
          <div className="absolute left-1/2 top-[22%] h-[60%] w-[8%] -translate-x-1/2 rounded-sm" style={{ background: "repeating-linear-gradient(#0000 0 2px,#3b2a00aa 2px 4px)" }} />
        </div>
      );
    }
    case "installer":
      return TILE("linear-gradient(135deg,#8d9ab8,#4d5a78)", <PackageOpen size={ico} color="#fff" />, size);
    case "app":
      return TILE("linear-gradient(135deg,#6b7280,#374151)", <Box size={ico} color="#fff" />, size);
    case "document": {
      if (e.ext === "pdf") return TILE("linear-gradient(135deg,#ef4444,#b91c1c)", <FileText size={ico} color="#fff" />, size, "PDF");
      if (/^docx?$/.test(e.ext)) return TILE("linear-gradient(135deg,#3b86e8,#1a4fad)", <FileText size={ico} color="#fff" />, size);
      if (/^xlsx?$|csv/.test(e.ext)) return TILE("linear-gradient(135deg,#2eb66a,#107c41)", <FileText size={ico} color="#fff" />, size);
      if (/^pptx?$/.test(e.ext)) return TILE("linear-gradient(135deg,#f0693c,#c43e1c)", <FileText size={ico} color="#fff" />, size);
      return TILE("linear-gradient(135deg,#64748b,#334155)", <FileText size={ico} color="#fff" />, size);
    }
    case "source":
      return TILE("linear-gradient(135deg,#3b82f6,#1e3a8a)", <FileCode size={ico} color="#fff" />, size);
    case "image": {
      const t = thumbOf(e);
      return t ? <img src={t} alt="" draggable={false} style={{ width: size, height: size }} className="shrink-0 rounded-lg object-cover" /> : TILE("linear-gradient(135deg,#5ab4ff,#2b6fd8)", <ImageIcon size={ico} color="#fff" />, size);
    }
    case "video":
      return TILE("linear-gradient(135deg,#a855f7,#6d28d9)", <Film size={ico} color="#fff" />, size);
    case "audio":
      return TILE("linear-gradient(135deg,#ec4899,#9d174d)", <Music size={ico} color="#fff" />, size);
    default:
      return TILE("linear-gradient(135deg,#6b7280,#374151)", <FileGeneric size={ico} color="#fff" />, size);
  }
}

export { Archive, FileAudio, FileVideo };

export function GameCover({ g, className = "", style }: { g: GameItem; className?: string; style?: React.CSSProperties }) {
  if (g.coverUrl)
    return <img src={g.coverUrl} alt={g.name} draggable={false} className={`object-cover ${className}`} style={style} />;
  return (
    <div className={`relative grid place-items-end overflow-hidden ${className}`} style={{ background: `linear-gradient(160deg,hsl(${g.hue} 70% 42%),hsl(${(g.hue + 40) % 360} 60% 14%) 70%,#0a0b14)`, ...style }}>
      {g.iconData && <img src={g.iconData} alt="" className="absolute left-1/2 top-[34%] h-[44%] w-[44%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg" draggable={false} />}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,.22),transparent_55%)]" />
      <span className="relative z-10 w-full px-1.5 pb-1.5 text-center text-[0.58rem] font-bold uppercase leading-[1.05] tracking-wide text-white drop-shadow">{g.name}</span>
    </div>
  );
}
