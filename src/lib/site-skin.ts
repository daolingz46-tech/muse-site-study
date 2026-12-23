export type SiteSkin = "classic" | "goat";
export type SkinSetting = { skin: SiteSkin; revision: number };

export function isSiteSkin(value: unknown): value is SiteSkin {
  return value === "classic" || value === "goat";
}
