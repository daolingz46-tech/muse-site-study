import { MuseStorefront } from "@/components/sites/muse/MuseStorefront";
import { SearchContent } from "@/components/sites/muse/SearchContent";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/gemini-antigravity/");

export default function Page() {
  return <><MuseStorefront initialProduct="antigravity" /><SearchContent path="/gemini-antigravity/" /></>;
}
