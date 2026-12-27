import { publicPages,siteUrl } from "@/lib/seo";

type Path = keyof typeof publicPages;
export function PublicSchema({path,questions}:{path:Path;questions?:readonly (readonly [string,string])[]}) {
  const page=publicPages[path], url=siteUrl+path;
  const store=siteUrl+"/#store",website=siteUrl+"/#website";
  const graph=[
    {"@type":"Organization","@id":store,name:"卡密大王",url:siteUrl+"/",logo:siteUrl+"/sites/muse/store-logo.png"},
    {"@type":"WebSite","@id":website,name:"卡密大王",url:siteUrl+"/",inLanguage:"zh-CN",publisher:{"@id":store}},
    {"@type":questions?"FAQPage":"WebPage","@id":url+"#page",url,name:page.title,description:page.description,
      inLanguage:"zh-CN",isPartOf:{"@id":website},
      ...(questions ? {mainEntity:questions.map(([name,text])=>({"@type":"Question",name,acceptedAnswer:{"@type":"Answer",text}}))} : {}),
      ...(path!=="/" ? {breadcrumb:{"@id":url+"#breadcrumb"}} : {}),
    },
    ...(path!=="/"?[{"@type":"BreadcrumbList","@id":url+"#breadcrumb",itemListElement:[
      {"@type":"ListItem",position:1,name:"卡密大王",item:siteUrl+"/"},
      {"@type":"ListItem",position:2,name:page.title.split(/[｜·]/)[0].trim(),item:url},
    ]}]:[]),
  ];
  const json=JSON.stringify({"@context":"https://schema.org","@graph":graph}).replace(/</g,"\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:json}}/>;
}
