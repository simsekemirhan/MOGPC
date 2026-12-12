import type { Classified, FileEntry, FileKind } from "./types";

const EXT = {
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "iso"],
  source: ["js", "jsx", "ts", "tsx", "py", "cs", "cpp", "c", "h", "hpp", "java", "kt", "go", "rs", "php", "rb", "swift", "dart", "html", "css", "scss", "vue", "sh", "ps1", "bat", "lua", "sql"],
  document: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "odt", "rtf", "csv", "json", "xml", "yml", "yaml"],
  image: ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "heic", "avif", "ico"],
  video: ["mp4", "mkv", "avi", "mov", "webm", "wmv"],
  audio: ["mp3", "wav", "flac", "ogg", "m4a", "aac"],
  installerExt: ["msi", "msix", "msixbundle", "appx", "appxbundle"],
};

const DOC_LABEL: Record<string, string> = {
  pdf: "PDF belgesi",
  doc: "Word belgesi",
  docx: "Word belgesi",
  xls: "Excel çalışma kitabı",
  xlsx: "Excel çalışma kitabı",
  ppt: "Sunum",
  pptx: "Sunum",
  txt: "Metin belgesi",
  md: "Markdown",
  csv: "CSV tablosu",
  json: "JSON verisi",
};

const PROJECT_MARKERS: { test: (n: string) => boolean; type: string }[] = [
  { test: (n) => n === "package.json", type: "Node.js" },
  { test: (n) => n === "pubspec.yaml", type: "Flutter" },
  { test: (n) => n === "wp-config.php" || n === "wp-content", type: "WordPress" },
  { test: (n) => n.endsWith(".sln") || n.endsWith(".csproj"), type: ".NET" },
  { test: (n) => n === "pom.xml" || n === "build.gradle" || n === "build.gradle.kts", type: "Java / Gradle" },
  { test: (n) => n === "cargo.toml", type: "Rust" },
  { test: (n) => n === "go.mod", type: "Go" },
  { test: (n) => n === "requirements.txt" || n === "pyproject.toml", type: "Python" },
  { test: (n) => n === "cmakelists.txt", type: "C / C++" },
  { test: (n) => n === "composer.json", type: "PHP" },
  { test: (n) => n === "electron-builder.yml", type: "Electron" },
  { test: (n) => n === ".git", type: "Git deposu" },
];

export const KIND_LABEL: Record<FileKind, string> = {
  installer: "Kurulum dosyası",
  archive: "Sıkıştırılmış",
  source: "Kaynak kod",
  project: "Proje klasörü",
  document: "Belge",
  image: "Resim",
  video: "Video",
  audio: "Ses",
  app: "Uygulama",
  folder: "Klasör",
  other: "Dosya",
};

export function classify(e: FileEntry): Classified {
  if (e.isDir) {
    const names = (e.children ?? []).map((c) => c.toLowerCase());
    const hits = PROJECT_MARKERS.filter((m) => names.some(m.test));
    if (hits.length) {
      const primary = hits.find((h) => h.type !== "Git deposu") ?? hits[0];
      return { ...e, kind: "project", label: "Proje klasörü", projectType: primary.type, projectKey: projectKey(e.name) };
    }
    return { ...e, kind: "folder", label: "Klasör" };
  }
  const ext = e.ext.toLowerCase();
  const base = e.name.toLowerCase();
  let kind: FileKind = "other";
  let label = "Dosya";
  if (EXT.installerExt.includes(ext) || (ext === "exe" && /(setup|install|kurulum|installer|redist)/.test(base))) {
    kind = "installer";
    label = "Kurulum dosyası";
    if (ext === "exe" && /^mog-setup/.test(base)) label = "Uygulama";
  } else if (ext === "exe" || ext === "lnk") {
    kind = "app";
    label = "Uygulama";
  } else if (EXT.archive.includes(ext)) {
    kind = "archive";
    label = "Sıkıştırılmış";
  } else if (EXT.source.includes(ext)) {
    kind = "source";
    label = "Kaynak kod";
  } else if (EXT.document.includes(ext)) {
    kind = "document";
    label = DOC_LABEL[ext] ?? "Belge";
  } else if (EXT.image.includes(ext)) {
    kind = "image";
    label = "Resim";
  } else if (EXT.video.includes(ext)) {
    kind = "video";
    label = "Video";
  } else if (EXT.audio.includes(ext)) {
    kind = "audio";
    label = "Ses";
  }
  const pk = kind === "archive" || kind === "installer" ? projectKey(e.name) : undefined;
  return { ...e, kind, label, projectKey: pk };
}

const NOISE =
  /(^|[-_. ])(v?\d+(\.\d+)*[a-z]?|x64|x86|win64|win32|windows|setup|system|source|src|release|final|build|backup|copy|kopya|portable|latest|dist|installer|\(\d+\))(?=$|[-_. ])/gi;

export function projectKey(name: string): string {
  let n = name.replace(/\.(tar\.gz|[a-z0-9]{1,5})$/i, "");
  for (let i = 0; i < 3; i++) n = n.replace(NOISE, "");
  n = n.replace(/[-_. ]+$/g, "").replace(/^[-_. ]+/g, "");
  return (n || name).toLowerCase();
}

export interface ProjectGroup {
  key: string;
  name: string;
  folder?: Classified;
  archives: Classified[];
  others: Classified[];
  type: string;
  latest: number;
  members: Classified[];
}

export function buildProjects(items: Classified[]): ProjectGroup[] {
  const map = new Map<string, Classified[]>();
  for (const it of items) {
    if (it.kind === "project" || it.kind === "archive" || (it.kind === "folder" && it.projectKey)) {
      const k = it.projectKey ?? projectKey(it.name);
      if (!k) continue;
      map.set(k, [...(map.get(k) ?? []), it]);
    }
  }
  const groups: ProjectGroup[] = [];
  for (const [key, members] of map) {
    const folder = members.find((m) => m.kind === "project");
    const archives = members.filter((m) => m.kind === "archive");
    if (!folder && members.length < 2) continue;
    groups.push({
      key,
      name: folder?.name ?? key,
      folder,
      archives,
      others: members.filter((m) => m !== folder && m.kind !== "archive"),
      type: folder?.projectType ?? "Arşiv sürümleri",
      latest: Math.max(...members.map((m) => m.mtime)),
      members,
    });
  }
  return groups.sort((a, b) => b.latest - a.latest);
}

/* ---------- Biçimlendirme ---------- */
export function fmtSize(b: number): string {
  if (b <= 0) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  const s = v >= 100 || i === 0 ? Math.round(v).toString() : v.toFixed(1).replace(".", ",").replace(/,0$/, "");
  return `${s} ${u[i]}`;
}

export function relTime(ts: number, now = Date.now()): string {
  const d = Math.max(0, now - ts);
  const m = Math.floor(d / 60000);
  if (m < 1) return "Az önce";
  if (m < 60) return `${m} dk önce`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} sa önce`;
  const days = Math.floor(h / 24);
  if (days === 1) return "Dün";
  if (days < 30) return `${days} gün önce`;
  return new Date(ts).toLocaleDateString("tr-TR");
}

const SENSITIVE = /(\.env(\..*)?$|id_rsa|id_ed25519|\.pem$|\.pfx$|\.key$|\.kdbx$|password|parola|şifre|sifre|secret|credential|wallet|\.ppk$|token)/i;
export function isSensitive(pathOrName: string): boolean {
  return SENSITIVE.test(pathOrName);
}

export function redactSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_\-]{20,}/g, "[GİZLİ]")
    .replace(/AQ\.[0-9A-Za-z_\-.]{20,}/g, "[GİZLİ]")
    .replace(/(password|parola|secret|token|api[_-]?key)\s*[:=]\s*\S+/gi, "$1=[GİZLİ]");
}
