"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { publicPages } from "@/lib/seo";

export function SearchContent({ path: initialPath = "/" }: { path?: keyof typeof publicPages }) {
  const pathname = usePathname().replace(/\/?$/, "/");
  const path = Object.hasOwn(publicPages, pathname) ? pathname as keyof typeof publicPages : initialPath;
  return <section className="muse-search-content" aria-label="商品介绍与使用教程">
    <h2>{path === "/" ? "卡密大王 Muse 账号与充值服务" : publicPages[path].title.split("｜")[0]}</h2>
    <p>{publicPages[path].description}</p>
    {["/", "/account/", "/token/"].includes(path) ? <p>购买 Muse AI 账号适合尚未准备账号的用户；Muse Token 充值面向已有账号的用户，不包含账号。账号资料和使用教程通过邮箱交付；充值前请核对目标账号的邀请码。商品价格、额度及质保范围以所选方案与购买须知为准。</p> : path === "/gmail/" ? <p>收到交付邮件后，请尽快通过手机 Gmail App 添加账号并完成首次登录检查。如有手机端登录问题，请凭订单号联系售后。</p> : path === "/mail/" ? <p>Mail.com 邮箱商品交付邮箱与密码，请先确认你会使用该邮箱服务。核实收款后通过邮件交付；库存不足时交付可能延迟，可联系售后查询进度。</p> : path.startsWith("/gemini") ? <p>使用符合条件的 Google 个人账号兑换。激活后请在收码起 24 小时内检查 Gemini Pro 和 Antigravity 权益。遇到排队、维护或兑换失败，请凭订单号联系店主。</p> : <p>GPT 资格账号不含 Plus 订阅。Plus 成品账号和代充的交付方式不同，代充须满足对应账号条件。请逐项核对当前方案、交付说明、首次登录时限及质保范围。</p>}
    <nav aria-label="商品与教程"><Link href="/">商店首页</Link><Link href="/account/">Muse AI 账号</Link><Link href="/token/">Muse Token 充值</Link><Link href="/gpt/">GPT 商品</Link><Link href="/mail/">Mail.com 邮箱</Link><Link href="/gmail/">Gmail 邮箱</Link><Link href="/gemini/">Gemini</Link><Link href="/guides/muse-account/">账号购买与首次登录教程</Link><Link href="/guides/muse-token/">Token 充值教程</Link></nav>
    <p>卡密大王为独立商店，商品名称用于说明交易内容，不代表相关平台官方。遇到交付或使用问题，请通过站内支持入口联系售后，勿公开订单私密链接或账号凭据。</p>
  </section>;
}
