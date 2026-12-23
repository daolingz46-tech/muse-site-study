import type { Metadata } from "next";
import type { Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { storeName } from "@/components/sites/muse/catalog";

const geist = localFont({
  src: "../../public/sites/muse/geist-latin.woff2",
  variable: "--font-geist",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${storeName} · 账号与 Token 充值`,
  description: "Muse AI 成品账号含 10 亿 Token，另提供 Muse Token 充值。支持支付宝、微信支付，售后联系 QQ：3557785836。",
  metadataBase: new URL("https://musetoken.store"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const api = (process.env.NEXT_PUBLIC_STORE_API_BASE_URL || "").replace(/\/+$/, "");
  return <html lang="zh-CN" className={geist.variable} suppressHydrationWarning>
    <head>
      <link rel="stylesheet" href={base + "/sites/muse/spring/site.css"} />
      <script defer src={base + "/sites/muse/spring/skin.js"} data-api={api + "/api/skin"} />
    </head>
    <body>{children}</body>
  </html>;
}
