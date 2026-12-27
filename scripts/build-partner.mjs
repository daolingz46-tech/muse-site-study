import { build } from "esbuild";

// The standalone static page shares the store's receipt storage and offline QR encoder.
await build({
  entryPoints: ["public/partner/plans.js"],
  outfile: "public/partner/checkout.js",
  bundle: true,
  platform: "browser",
  define: { "process.env.NEXT_PUBLIC_STORE_API_BASE_URL": JSON.stringify(""), "process.env.NEXT_PUBLIC_STORE_NAME": JSON.stringify(process.env.NEXT_PUBLIC_STORE_NAME ?? "") },
  minify: true,
});
