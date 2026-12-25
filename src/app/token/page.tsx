import { MuseStorefront } from "@/components/sites/muse/MuseStorefront";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata("/token/");
export default function Page() { return <MuseStorefront initialProduct="muse-token" />; }
