import {
  Activity, Archive, Box, Braces, Calculator, Clapperboard, Code2, Container, Cog, Gamepad2, Globe, Image as ImageIcon,
  Mail, MessageCircle, NotebookPen, Palette, Presentation, Scissors, Send, Settings, Sheet, Sparkles, StickyNote,
  Smartphone, Swords, Terminal, Triangle, Users, FileText, Flame, Wrench, Play, Layers, GitBranch,
  type LucideIcon,
} from "lucide-react";

interface Glyph { Icon: LucideIcon; color: string; bg: string }
const G = (Icon: LucideIcon, color: string, bg: string): Glyph => ({ Icon, color, bg });

const GLYPHS: Record<string, Glyph> = {
  blender: G(Box, "#fff", "linear-gradient(135deg,#f5792a,#c4510b)"),
  capcut: G(Scissors, "#fff", "linear-gradient(135deg,#222,#000)"),
  docker: G(Container, "#fff", "linear-gradient(135deg,#2a9df4,#1470c9)"),
  github: G(GitBranch, "#fff", "linear-gradient(135deg,#2b3137,#0d1117)"),
  firefox: G(Flame, "#fff", "linear-gradient(135deg,#ff9f1c,#e4402f 60%,#7c3aed)"),
  vs: G(Code2, "#fff", "linear-gradient(135deg,#9b5de5,#5c2d91)"),
  idea: G(Braces, "#fff", "linear-gradient(135deg,#fe315d,#7a3cff 55%,#000 100%)"),
  android: G(Smartphone, "#fff", "linear-gradient(135deg,#3ddc84,#12805a)"),
  photoshop: G(ImageIcon, "#9fd9ff", "linear-gradient(135deg,#10224a,#001e36)"),
  aftereffects: G(Sparkles, "#d9b8ff", "linear-gradient(135deg,#2a1257,#0b0030)"),
  vlc: G(Triangle, "#fff", "linear-gradient(135deg,#ff9a1f,#ee6c00)"),
  epic: G(Gamepad2, "#fff", "linear-gradient(135deg,#2c2f3a,#111)"),
  riot: G(Swords, "#fff", "linear-gradient(135deg,#f0374f,#c1121f)"),
  whatsapp: G(MessageCircle, "#fff", "linear-gradient(135deg,#3be07d,#12a150)"),
  teams: G(Users, "#fff", "linear-gradient(135deg,#7b83eb,#464eb8)"),
  outlook: G(Mail, "#fff", "linear-gradient(135deg,#2b8de0,#0a5cb8)"),
  word: G(FileText, "#fff", "linear-gradient(135deg,#3b86e8,#1a4fad)"),
  excel: G(Sheet, "#fff", "linear-gradient(135deg,#2eb66a,#107c41)"),
  powerpoint: G(Presentation, "#fff", "linear-gradient(135deg,#f0693c,#c43e1c)"),
  onenote: G(NotebookPen, "#fff", "linear-gradient(135deg,#9b4fd6,#6a2a9c)"),
  photos: G(ImageIcon, "#fff", "linear-gradient(135deg,#5ab4ff,#2b6fd8)"),
  movies: G(Clapperboard, "#fff", "linear-gradient(135deg,#3b82d6,#1d3f8f)"),
  taskmgr: G(Activity, "#8fe0ff", "linear-gradient(135deg,#1c3a5a,#0b1d33)"),
  settings: G(Settings, "#e6ebf5", "linear-gradient(135deg,#556071,#2c3441)"),
  terminal: G(Terminal, "#e6ebf5", "linear-gradient(135deg,#3a3f4a,#16181d)"),
  calc: G(Calculator, "#fff", "linear-gradient(135deg,#5f6b7a,#2f3744)"),
  notepad: G(StickyNote, "#fff", "linear-gradient(135deg,#4aa3df,#2166a8)"),
  paint: G(Palette, "#fff", "linear-gradient(135deg,#f5a623,#d4478b)"),
  archive: G(Archive, "#fff", "linear-gradient(135deg,#c9a227,#7a5c00)"),
  postman: G(Send, "#fff", "linear-gradient(135deg,#ff7a3d,#e0501b)"),
  mog: G(Layers, "#fff", "linear-gradient(135deg,#6b7cff,#9a6bff)"),
};

const CATEGORY: Record<string, Glyph> = {
  Geliştirme: G(Code2, "#fff", "linear-gradient(135deg,#3b82f6,#1d4ed8)"),
  Tarayıcı: G(Globe, "#fff", "linear-gradient(135deg,#38bdf8,#2563eb)"),
  İletişim: G(MessageCircle, "#fff", "linear-gradient(135deg,#6d7bff,#4338ca)"),
  Ofis: G(FileText, "#fff", "linear-gradient(135deg,#3b86e8,#1a4fad)"),
  Medya: G(Play, "#fff", "linear-gradient(135deg,#f472b6,#a21caf)"),
  Sistem: G(Cog, "#fff", "linear-gradient(135deg,#64748b,#334155)"),
  Araçlar: G(Wrench, "#fff", "linear-gradient(135deg,#f59e0b,#b45309)"),
  Oyun: G(Gamepad2, "#fff", "linear-gradient(135deg,#34d399,#047857)"),
};
const GENERIC = G(Box, "#fff", "linear-gradient(135deg,#6b7280,#374151)");

function Brand({ k }: { k: string }) {
  const id = `g-${k}`;
  switch (k) {
    case "edge":
      return (
        <svg viewBox="0 0 48 48"><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4bd0ff" /><stop offset=".55" stopColor="#1b7ee0" /><stop offset="1" stopColor="#1fc27a" /></linearGradient></defs>
          <circle cx="24" cy="24" r="21" fill={`url(#${id})`} />
          <path d="M9 27c0-8.5 6.5-15 15-15 7.5 0 12.5 4.5 13.5 11H18c0 5 3.5 8 8.5 8 3.5 0 6.3-1.2 8.7-3.4l3 4.2C34.5 35.5 30 37.5 25 37.5 15.5 37.5 9 33 9 27z" fill="#0b3d91" opacity=".5" />
          <path d="M14 19c2-5 6.5-8 11-8 6 0 10 3.5 11.5 8.5H14z" fill="#fff" opacity=".18" /></svg>
      );
    case "chrome":
      return (
        <svg viewBox="0 0 48 48">
          <path d="M5.8 13.5A21 21 0 0 1 42.2 13.5L33.1 18.75A10.5 10.5 0 0 0 14.9 18.75Z" fill="#ea4335" />
          <path d="M42.2 13.5A21 21 0 0 1 24 45L24 34.5A10.5 10.5 0 0 0 33.1 18.75Z" fill="#fbbc05" />
          <path d="M24 45A21 21 0 0 1 5.8 13.5L14.9 18.75A10.5 10.5 0 0 0 24 34.5Z" fill="#34a853" />
          <circle cx="24" cy="24" r="8.6" fill="#4285f4" stroke="#fff" strokeWidth="2.2" /></svg>
      );
    case "vscode":
      return (
        <svg viewBox="0 0 48 48"><polygon points="34,5 43,9.5 43,38.5 34,43 17.5,28.5 9,35 5,33 5,15 9,13 17.5,19.5" fill="#1f8ad2" />
          <polygon points="34,15.5 34,32.5 21.5,24" fill="#07182b" /><polygon points="34,5 43,9.5 43,38.5 34,43" fill="#35a9f5" opacity=".45" /></svg>
      );
    case "discord":
      return (
        <svg viewBox="0 0 48 48"><rect x="2" y="2" width="44" height="44" rx="12" fill="#5865f2" />
          <path d="M14 15.5c2.6-1.9 5.2-2.5 5.2-2.5l.8 1.6c2.6-.4 5.4-.4 8 0l.8-1.6s2.6.6 5.2 2.5c3 4.8 3.6 9.6 3 14.7-2.2 1.6-4.4 2.4-6.2 3l-1.5-2.4c.8-.3 1.6-.7 2.3-1.2-4.4 1.8-12.4 1.8-16.8 0 .7.5 1.5.9 2.3 1.2l-1.5 2.4c-1.8-.6-4-1.4-6.2-3-.6-5.100 0-9.900 2.900-14.700z" fill="#fff" />
          <circle cx="19" cy="25" r="2.2" fill="#5865f2" /><circle cx="29" cy="25" r="2.2" fill="#5865f2" /></svg>
      );
    case "steam":
      return (
        <svg viewBox="0 0 48 48"><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a475e" /><stop offset="1" stopColor="#0e1a26" /></linearGradient></defs>
          <circle cx="24" cy="24" r="21" fill={`url(#${id})`} stroke="#4d6b85" strokeWidth="1" />
          <circle cx="30.5" cy="19" r="6" fill="none" stroke="#fff" strokeWidth="2.4" /><circle cx="30.5" cy="19" r="2.6" fill="#fff" />
          <path d="M9 28.5l8 3.2" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <circle cx="18" cy="32.2" r="4.4" fill="none" stroke="#fff" strokeWidth="2.6" /></svg>
      );
    case "spotify":
      return (
        <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#1ed760" />
          <path d="M12 18.5c8-2.500 17-1.800 24 2.200M13.500 25.500c6.500-1.800 14-1.200 19.500 1.800M15 32c5-1.300 10.500-.8 15 1.500" fill="none" stroke="#0b1f12" strokeWidth="3.200" strokeLinecap="round" /></svg>
      );
    case "notion":
      return (
        <svg viewBox="0 0 48 48"><rect x="5" y="4" width="38" height="40" rx="7" fill="#f7f7f5" />
          <path d="M16 14.500h6.500l10.500 15V14.500M16 14.500v20" fill="none" stroke="#111" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M33 14.500v19.500h-3.500L16 15" fill="none" stroke="#111" strokeWidth="0" /></svg>
      );
    case "figma":
      return (
        <svg viewBox="0 0 48 48"><path d="M24 4h-4a6.500 6.500 0 0 0 0 13H24z" fill="#f24e1e" /><path d="M24 4h4a6.500 6.500 0 0 1 0 13h-4z" fill="#ff7262" />
          <path d="M24 17h-4a6.500 6.500 0 0 0 0 13H24z" fill="#a259ff" /><circle cx="27.500" cy="23.500" r="6.500" fill="#1abcfe" />
          <path d="M20 30h4v4.500A6.500 6.500 0 1 1 20 30z" fill="#0acf83" /></svg>
      );
    case "explorer":
      return (
        <svg viewBox="0 0 48 48"><path d="M4 12a3 3 0 0 1 3-3h11l4 4h19a3 3 0 0 1 3 3v21a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#e0a526" />
          <path d="M4 19a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#ffd45a" /><rect x="4" y="30" width="40" height="4" fill="#4aa8ff" opacity=".0" /></svg>
      );
    default:
      return null;
  }
}

const BRAND = new Set(["edge", "chrome", "vscode", "discord", "steam", "spotify", "notion", "figma", "explorer"]);

export function AppIcon({
  iconKey, iconData, category, size = 40, name,
}: { iconKey?: string; iconData?: string; category?: string; size?: number; name?: string }) {
  const style = { width: size, height: size };
  if (iconData) return <img src={iconData} alt={name ?? ""} draggable={false} style={style} className="object-contain" />;
  if (iconKey && BRAND.has(iconKey)) return <div style={style} className="shrink-0 [&>svg]:h-full [&>svg]:w-full drop-shadow-[0_3px_6px_rgba(0,0,0,.35)]"><Brand k={iconKey} /></div>;
  const g = (iconKey && GLYPHS[iconKey]) || (category && CATEGORY[category]) || GENERIC;
  const { Icon } = g;
  return (
    <div style={{ ...style, background: g.bg, borderRadius: size * 0.26 }} className="grid shrink-0 place-items-center shadow-[0_3px_8px_rgba(0,0,0,.35)]">
      <Icon size={size * 0.54} color={g.color} strokeWidth={2} />
    </div>
  );
}

export function FolderIcon({ size = 40, tone = "#f2b53a" }: { size?: number; tone?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <path d="M4 12a3 3 0 0 1 3-3h11l4 4h19a3 3 0 0 1 3 3v21a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill={tone} opacity=".78" />
      <path d="M4 19a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill={tone} />
      <path d="M4 19a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v2H4z" fill="#fff" opacity=".18" />
    </svg>
  );
}
