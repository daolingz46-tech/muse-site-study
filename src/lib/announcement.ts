export const announcementThemes = [
  { id: "muse-blue", label: "品牌电光蓝", description: "高饱和度 Muse 品牌蓝竖向渐变，适合主推活动与上新" },
  { id: "deep-cobalt", label: "深海科技蓝", description: "沉稳高对比钴蓝渐变，适合重要改动与系统公告" },
  { id: "cyan-pulse", label: "炫彩青蓝", description: "高明度青蓝活力渐变，适合限时福利与促销" },
  { id: "amber-alert", label: "紧急公告橙", description: "醒目警示橙渐变，适合维护、排队或紧急提醒" },
] as const;

export type AnnouncementTheme = typeof announcementThemes[number]["id"];

export type SiteAnnouncement = {
  enabled: boolean;
  badge: string;
  message: string;
  ctaLabel: string;
  ctaHref: string;
  theme: AnnouncementTheme;
  dismissible: boolean;
  updatedAt: number;
};

export const defaultAnnouncement: SiteAnnouncement = {
  enabled: true,
  badge: "正规保障",
  message: "薄利经营所以价格实在，正规渠道非黑充；支持单份试单，质保期内有真人售后全程保障",
  ctaLabel: "先试一单",
  ctaHref: "/account/",
  theme: "muse-blue",
  dismissible: true,
  updatedAt: 3,
};

export function isAnnouncementTheme(value: unknown): value is AnnouncementTheme {
  return typeof value === "string" && announcementThemes.some(theme => theme.id === value);
}

export function isSafeAnnouncementHref(href: string): boolean {
  if (!href) return true;
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeAnnouncement(row: Partial<Record<keyof SiteAnnouncement, unknown>> | null | undefined): SiteAnnouncement | null {
  if (!row || typeof row !== "object") return null;
  const enabled = Boolean(row.enabled);
  const badge = typeof row.badge === "string" ? row.badge.trim().slice(0, 24) : "";
  const message = typeof row.message === "string" ? row.message.trim().slice(0, 180) : "";
  const ctaLabel = typeof row.ctaLabel === "string" ? row.ctaLabel.trim().slice(0, 24) : "";
  const rawHref = typeof row.ctaHref === "string" ? row.ctaHref.trim().slice(0, 300) : "";
  const ctaHref = isSafeAnnouncementHref(rawHref) ? rawHref : "";
  const theme: AnnouncementTheme = isAnnouncementTheme(row.theme) ? row.theme : "muse-blue";
  const dismissible = row.dismissible === undefined ? true : Boolean(row.dismissible);
  const updatedAt = typeof row.updatedAt === "number" && Number.isFinite(row.updatedAt) ? row.updatedAt : 1;
  return { enabled, badge, message, ctaLabel, ctaHref, theme, dismissible, updatedAt };
}
