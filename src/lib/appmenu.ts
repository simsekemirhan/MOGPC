import { Eye, EyeOff, ExternalLink, FolderInput, Monitor, Pin, PinOff, Settings2, Tag, Trash2, MonitorUp, type LucideIcon } from "lucide-react";
import type { MenuItem } from "../components/Menu";
import { launchApp } from "./agent";
import { bridge } from "./bridge";
import { getSettings, monitorId, patchMonitor, patchSettings, pushNotice } from "./store";
import type { AppItem, MonitorInfo } from "./types";

const CATEGORIES = ["Geliştirme", "Tarayıcı", "İletişim", "Ofis", "Medya", "Sistem", "Araçlar", "Oyun"];

export function appMenu(app: AppItem, ctx: { homePins: string[]; allIds: string[]; monitors: MonitorInfo[]; categories: string[]; onDone?: () => void }): MenuItem[] {
  const s = getSettings();
  const pinned = ctx.homePins.includes(app.id);
  const I = (label: string, icon: LucideIcon, onClick: () => void, extra: Partial<MenuItem> = {}): MenuItem => ({ label, icon, onClick, ...extra });
  const cats = [...new Set([...CATEGORIES, ...ctx.categories])];
  const here = s.monitors[monitorId]?.appIds ?? ctx.allIds;
  const moveTo = (m: MonitorInfo, remove: boolean) => {
    const target = s.monitors[m.id]?.appIds;
    if (target) patchMonitor(m.id, { appIds: [...new Set([...target, app.id])] });
    if (remove) patchMonitor(monitorId, { appIds: here.filter((i) => i !== app.id) });
  };
  return [
    I("Aç", ExternalLink, () => launchApp(app)),
    ...(ctx.monitors.length > 1 ? ctx.monitors.map((m, i) => I(`${m.label} üzerinde aç`, MonitorUp, () => launchApp(app, i + 1))) : []),
    pinned
      ? I("Sabitlemeyi kaldır", PinOff, () => patchSettings({ homePinned: ctx.homePins.filter((i) => i !== app.id) }))
      : I("Sabitle", Pin, () => patchSettings({ homePinned: [...ctx.homePins, app.id] })),
    s.hidden.includes(app.id)
      ? I("Gizlemeyi kaldır", Eye, () => patchSettings({ hidden: s.hidden.filter((i) => i !== app.id) }))
      : I("Gizle", EyeOff, () => patchSettings({ hidden: [...s.hidden, app.id] })),
    { divider: true },
    I("Bu ekrana taşı", Monitor, () => patchMonitor(monitorId, { appIds: [...new Set([...here, app.id])] })),
    {
      label: "Başka ekrana taşı", icon: FolderInput,
      disabled: ctx.monitors.length < 2,
      sub: ctx.monitors.filter((m) => m.id !== monitorId).map((m) => I(m.label, Monitor, () => moveTo(m, true))),
    },
    { label: "Kategoriyi değiştir", icon: Tag, sub: cats.map((c) => ({ label: c, checked: app.category === c, onClick: () => patchSettings({ categoryOverride: { ...s.categoryOverride, [app.id]: c } }) })) },
    { divider: true },
    I("Uygulama ayarları", Settings2, async () => { const r = await bridge.openSettings("ms-settings:appsfeatures"); if (!r.ok) pushNotice({ level: "warn", title: "Uygulama ayarları", body: r.error }); }),
    I("Kaldır (Windows Ayarları)", Trash2, async () => { const r = await bridge.openSettings("ms-settings:appsfeatures"); if (!r.ok) pushNotice({ level: "warn", title: "Kaldırma", body: r.error }); }, { danger: true }),
  ];
}
