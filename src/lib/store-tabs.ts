export const storeTabs = [
  { id: "muse", label: "Muse", logo: "muse-logo.svg" },
  { id: "gpt", label: "ChatGPT", logo: "openai-mark.svg" },
  { id: "gemini", label: "Gemini", logo: "gemini.svg" },
  { id: "claude", label: "Claude", logo: "claude.svg" },
  { id: "mail", label: "Mail", logo: "mail-com.svg" },
  { id: "gmail", label: "Gmail", logo: "gmail-mark.png" },
] as const;

export function orderedTabs(ids: unknown) {
  if (!Array.isArray(ids) || ids.length !== storeTabs.length || new Set(ids).size !== ids.length ||
      !storeTabs.every(tab => ids.includes(tab.id))) return null;
  return [...storeTabs].sort((a,b) => ids.indexOf(a.id)-ids.indexOf(b.id));
}
