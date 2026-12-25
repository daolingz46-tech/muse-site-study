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

export function tierOrderRank(title: string): [number, number] | null {
  if (/(?:^|[^a-z])ultra(?![a-z])/i.test(title)) {
    const match = /(\d+)\s*x(?![a-z])/i.exec(title);
    return [3, match ? Number(match[1]) : 0];
  }
  if (/(?:^|[^a-z])pro(?![a-z])/i.test(title)) {
    return [2, 0];
  }
  if (/(?:^|[^a-z])plus(?![a-z])/i.test(title)) {
    return [1, 0];
  }
  return null;
}

export function tierLabel(title: string): string | null {
  const rank = tierOrderRank(title);
  if (!rank) return null;
  if (rank[0] === 1) return "Plus";
  if (rank[0] === 2) return "Pro";
  return rank[1] > 0 ? `Ultra ${rank[1]}X` : "Ultra";
}

export function hasTierProducts<T>(items: T[], title: (item: T) => string) {
  return items.length > 1 && items.some(item => tierOrderRank(title(item)) !== null);
}

export function byTierOrder<T>(items: T[], title: (item: T) => string) {
  return items
    .map((item, index) => ({ item, index, rank: tierOrderRank(title(item)) }))
    .sort((a, b) => {
      if (a.rank && b.rank) {
        if (a.rank[0] !== b.rank[0]) return a.rank[0] - b.rank[0];
        if (a.rank[1] !== b.rank[1]) return a.rank[1] - b.rank[1];
        return a.index - b.index;
      }
      if (a.rank) return -1;
      if (b.rank) return 1;
      return a.index - b.index;
    })
    .map(entry => entry.item);
}

export function byDisplayOrder<T>(items: T[], keys: string[] | undefined, key: (item: T) => string) {
  if (!Array.isArray(keys)) return items;
  const rank = new Map(keys.map((id, index) => [id, index]));
  return [...items].sort((a, b) => (rank.get(key(a)) ?? keys.length) - (rank.get(key(b)) ?? keys.length));
}
