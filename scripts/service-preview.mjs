// Dedicated preview Worker. Only public pages and fixed, read-only data are available.
const catalogPaths = new Set(["/api/catalog/custom", "/api/navigation", "/api/catalog/gemini", "/api/catalog/sales"]);
const previewWorker = {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405});
    if (catalogPaths.has(pathname)) {
      const result = await fetch("https://musetoken.store"+pathname);
      return Response.json(await result.json(),{status:result.status});
    }
    if (pathname === "/api/announcement") return Response.json({announcement:{
      enabled:true,badge:"效果预览",message:"服务人数为展示样例，仅供预览",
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
