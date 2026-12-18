import { MuseStorefront } from "@/components/sites/muse/MuseStorefront";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/gemini/");

export default function Page() {
  return <MuseStorefront initialProduct="gemini" />;
}
