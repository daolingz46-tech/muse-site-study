import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
export const dynamic = "force-static";
export default function robots(): MetadataRoute.Robots {
  // Private pages remain crawlable so search engines can observe noindex.
  // Allow the search crawlers to read public guides, without inviting API
  // crawling or training use. Authentication and noindex are enforced separately.
  return {
    rules:[
      {userAgent:"*",allow:"/",disallow:"/api/"},
      {userAgent:["OAI-SearchBot","bingbot"],allow:"/",disallow:"/api/"},
      {userAgent:"GPTBot",disallow:"/"},
    ],
    sitemap:siteUrl+"/sitemap.xml",
  };
}
