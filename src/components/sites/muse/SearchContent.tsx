import Link from "next/link";
import { publicPages } from "@/lib/seo";

const guides=[
  ["/guides/order-help/","付款与查单"],["/guides/muse-account/","账号首次登录"],
  ["/guides/muse-token/","Token 充值"],["/guides/partners/","合伙人说明"],
] as const;
const categories=[
  ["/account/","Muse AI 账号"],["/token/","Muse Token"],["/gpt/","GPT"],["/claude/","Claude"],
  ["/gmail/","Gmail"],["/mail/","Mail.com"],["/gemini/","Gemini"],
] as const;

export function SearchContent({path}:{path:keyof typeof publicPages}) {
  return <section className="store-help" aria-label="选购与订单帮助">
    <nav aria-label="购买指南">{guides.map(([href,label])=>
      <Link key={href} href={href} referrerPolicy="origin" prefetch={false}>{label}</Link>
    )}</nav>
    <details>
      <summary>选购说明与商品目录</summary>
      <h2>{publicPages[path].title.split(/[｜·]/)[0]}</h2>
      <p>{publicPages[path].description}</p>
      {["/","/account/","/token/"].includes(path) && <p>想要新账号可查看 Muse AI 账号。已有账号需要增加额度，可选 Muse Token 充值。30 亿兑换码通过邮箱发放，其他档位按商品页提示核对邀请码。</p>}
      <nav aria-label="商品目录">{categories.map(([href,label])=>
        <Link key={href} href={href} referrerPolicy="origin" prefetch={false}>{label}</Link>
      )}</nav>
      <p>卡密大王是独立商店。价格、库存、交付方式和售后范围请在下单前核对。查询订单请使用站内入口，勿公开订单链接和账号凭据。</p>
    </details>
  </section>;
}
