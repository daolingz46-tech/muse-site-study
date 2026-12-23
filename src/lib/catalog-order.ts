export type DisplayOrder = Record<string, string[]>;

export function displaySection(key: string, category: string) {
  if (key === "codexPhone") return "GPT 接码";
  if (key === "gmailAccount") return "Gmail";
  if (key === "mailCom") return "Mail.com";
  if (category.toLowerCase() === "gemini") return "Gemini";
  if (category.toLowerCase() === "claude") return "Claude";
  if (category.toUpperCase() === "GPT") return "GPT";
  return category.trim() || "其他商品";
}

export function byDisplayOrder<T>(items: T[], keys: string[] | undefined, key: (item: T) => string) {
  if (!Array.isArray(keys)) return items;
  const rank = new Map(keys.map((id, index) => [id, index]));
  return [...items].sort((a, b) => (rank.get(key(a)) ?? keys.length) - (rank.get(key(b)) ?? keys.length));
}
