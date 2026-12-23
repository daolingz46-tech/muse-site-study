// Dedicated preview Worker. Only public pages and fixed, read-only data are available.
const catalogPaths = new Set(["/api/catalog/custom", "/api/navigation", "/api/catalog/gemini", "/api/catalog/sales"]);
const previewWorker = {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405});
    if (pathname === "/api/service-estimate") {
      const row = await env.DB.prepare(
        "SELECT CAST(COALESCE(SUM(amountCents),0)/800 AS INTEGER) AS estimate FROM orders WHERE paidAt IS NOT NULL"
      ).first();
      return Response.json({estimate:row.estimate},{headers:{"Cache-Control":"public, max-age=10"}});
    }
    if (catalogPaths.has(pathname)) {
      const result = await fetch("https://musetoken.store"+pathname);
      return Response.json(await result.json(),{status:result.status});
    }
    if (pathname === "/api/announcement") return Response.json({announcement:{
      enabled:true,badge:"效果预览",message:"每 8 元折算 1 人次 · 含模拟增长",
      theme:"muse-blue",dismissible:true,updatedAt:1
    }});
    if (pathname.startsWith("/api/")) return Response.json({stock:{},items:[]});
    if (!/^\/(?:_next\/static\/|sites\/muse\/|images\/|favicon\.ico$|__next[\w.]+\.txt$|(?:account|gemini|gpt|claude|gmail|mail|token)?\/?$)/.test(pathname))
      return new Response(null,{status:404});
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    headers.set("X-Robots-Tag","noindex, nofollow");
    headers.set("Content-Security-Policy","connect-src 'self'; form-action 'none'");
    return new Response(asset.body,{status:asset.status,headers});
  }
};

export default previewWorker;
