import { notFound } from "next/navigation";
import Link from "next/link";
import { VisitSourceQuestion } from "@/components/sites/muse/VisitSourceQuestion";
import { pageMetadata } from "@/lib/seo";
import { partnerMemberships,partnerUpgradePlans } from "@/lib/products";
import { PublicSchema } from "@/components/sites/muse/PublicSchema";
import { GuideVisit } from "@/components/sites/muse/GuideVisit";
import "@/components/sites/muse/muse.css";

const guides = {
  "order-help":{title:"付款后怎么查订单和交付邮件？",questions:[
    ["本机怎么找回订单？","在商店顶部打开「邮箱查订单」，先查看本机订单。使用创建订单时的浏览器，可以通过已保存的订单记录或四位订单码打开对应订单。清除浏览器数据可能会删除本机记录。"],
    ["换手机后还能查单吗？","可以。输入下单时填写的收件邮箱，获取验证码并在商店里验证。也可以打开自己保存的完整订单链接。单独输入完整订单编号只能查看状态摘要。"],
    ["付款后仍显示待付款怎么办？","请先核对付款记录和订单实付金额，回到订单页刷新状态。使用支付宝自动核款时等待系统确认。手动核款订单如有「我已付款」按钮，付款后按提示提交一次，等待店主核对。请勿重复支付。"],
    ["核款后什么时候发货？","支持自动发货的现货商品在支付宝自动核款成功、库存足够时由系统发货。GPT Plus 成品号需要店主完成充值并核对后交付。手动核款的订单也由店主处理。看到「处理中」时请保留订单，在原订单查看进度。"],
    ["圣诞礼物的付款窗口关掉了怎么办？","在原标签页重新点 GPT 礼物，可继续查看上次订单。也可以用「邮箱查订单」找回。如果已经付款，请在原订单提交核款或联系店主核对，避免重复付款。标准合伙人礼物免费开通。"],
    ["显示已完成，邮箱却没有收到邮件怎么办？","先核对收件地址，查看垃圾邮件和邮件分类。通过邮箱验证查单，查看已发出的交付内容。若所选商品是直接充值，请按商品说明检查目标账号的额度。"],
    ["需要售后时提供哪些信息？","通过商店内的联系入口提供订单编号、支付时间和遇到的问题。截图请先遮盖个人信息、验证码、私密链接及卡密。不要向他人发送验证码或密码。"],
  ]},
  "partners":{title:"推广合伙人与 API 合伙人有什么区别？",questions:[
    ["分享链接还是使用 API？","推广合伙人分享专属链接，顾客在卡密大王下单，平台收款并交付。API 合伙人面向已有独立网站或应用、需要与店主对接的商家。"],
    ["什么时候可以使用 API？","页面显示「预约」时可以免费登记意向，不收款，也不会自动开通接口。正式开放付款后，仍需联系店主完成对接。"],
    ["推广合伙人怎么开通或升级？","标准合伙人限时 0 元，验证邮箱即可开通。每个邮箱限开通一次。已有合伙人登录代理工作台，选择「升级合伙人」，核对目标档位和补差金额。升级成功后，新订单适用新比例。"],
    ["标准合伙人礼物怎么领？","在商店点击「合伙人 ¥0」礼盒，填写称呼、推广渠道、渠道简介和联系邮箱。输入最新的 8 位邮箱验证码，点击「确认免费开通」。看到「已开通」后即可进入代理工作台复制推广链接。全程无需扫码付款。"],
    ["已经开通过标准合伙人，还要重新领取吗？","不用重新领取。用原邮箱登录代理工作台即可查看自己的档位和分成比例。以前已经购买的档位保留原有权益。"],
    ["分成比例怎么理解？","按符合条件的推广订单正毛利计算。自购、退款和开通合伙人的订单不计推广佣金。实际结算以工作台记录为准，分成比例不代表收益承诺。"],
    ["消费满额后如何领取标准版？","符合条件的非合伙人商品单笔金额超过 100 元时，系统向收件邮箱发送领取邀请。付款识别尾数不计入门槛。验证邮箱后即可免费领取标准版。原订单撤销或登记退款后，赠送资格会暂停。"],
  ]},
  "muse-account": { title: "Muse AI 账号购买与首次登录教程", steps: [
    "先确认需要的是成品账号。账号商品包含所标注的 Token；已有账号只需补充额度时，请查看 Token 充值商品。",
    "进入 Muse AI 账号页面，选择当前方案，阅读对应的首次登录时限和质保范围。不同方案的售后条件可能不同。",
    "填写可以正常收信的邮箱并仔细核对。按页面流程创建订单、完成付款，并保留订单编号与私密查询链接。",
    "支付宝自动核款订单付款后回到订单页查看结果。手动核款订单如有「我已付款」按钮，请按提示提交一次。收款确认后，再查看订单进度和收件箱。",
    "收到账号后，按交付邮件中的使用链接和说明登录，在所购方案要求的时间内检查账号与额度。按照该方案指引处理邮箱和安全设置。",
    "如有登录或交付问题，保留订单号、报错时间及截图，通过站内支持入口联系售后。不要在公开评论中发送密码或订单私密链接。",
  ] },
  "muse-token": { title: "Muse Token 充值教程", steps: [
    "准备已有的 Muse 账号。本商品只补充 Token，不提供新账号；没有账号时，请先查看 Muse AI 账号商品。",
    "在需要充值的账号内找到邀请码。复制后核对目标账号，避免使用其他账号的邀请码；不确定时先联系站内支持。",
    "进入 Muse Token 充值页面，选择所需额度，核对当前售价并阅读购买须知。购买 30 亿兑换码只需填写收件邮箱，其他档位按页面提示填写邀请码。",
    "创建订单后按页面提示付款并保留订单信息。30 亿档确认收款后自动发卡，请从订单页或邮件打开兑换链接，输入兑换码和 6 位大写邀请码，自选充值次数并提交。",
    "在原浏览器使用订单查询入口查看进度，并登录目标 Muse 账号检查 Token 变化。若状态或额度有疑问，请提供订单号联系售后，避免重复下单。",
    "不要把支付成功截图当作充值完成凭证，也不要公开邀请码、订单链接或账号登录信息。",
  ] },
} as const;
export function generateStaticParams() { return Object.keys(guides).map(slug => ({ slug })); }
export const dynamicParams = false;
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!Object.hasOwn(guides,slug)) notFound();
  return pageMetadata(`/guides/${slug as keyof typeof guides}/`);
}
export default async function Guide({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!Object.hasOwn(guides,slug)) notFound();
  const key=slug as keyof typeof guides;
  const guide=guides[key];
  const questions="questions" in guide ? guide.questions : undefined;
  return <main className="muse-search-content guide-page">
    <style href="guide-navigation" precedence="high">{"@view-transition{navigation:auto}@media(prefers-reduced-motion:reduce){::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none!important}}"}</style>
    <PublicSchema path={`/guides/${key}/`} questions={questions}/>
    <GuideVisit/>
    <p className="guide-category"><Link href="/" referrerPolicy="origin">卡密大王</Link>　/　使用指南</p>
    <h1>{guide.title}</h1>
    {"steps" in guide ? <>
      <p>本教程说明卡密大王站内购买流程。具体价格、额度及售后范围以所选方案的商品说明为准。</p>
      <ol>{guide.steps.map(step=><li key={step}>{step}</li>)}</ol>
    </> : <>
      {key==="partners" && <PartnerTable/>}
      {guide.questions.map(([title,answer])=><section key={title}><h2>{title}</h2><p>{answer}</p></section>)}
    </>}
    <nav aria-label="相关指南与商品">
      <Link href="/" referrerPolicy="origin">返回商店</Link>
      {key==="partners" ? <a href="/partner/" referrerPolicy="origin">查看合伙人计划</a> : <>
        <Link href="/account/" referrerPolicy="origin">查看 Muse AI 账号</Link>
        <Link href="/token/" referrerPolicy="origin">查看 Muse Token 充值</Link>
      </>}
      {key!=="order-help" && <Link href="/guides/order-help/" referrerPolicy="origin">付款与查单帮助</Link>}
      {key!=="muse-account" && <Link href="/guides/muse-account/" referrerPolicy="origin">首次登录教程</Link>}
      {key!=="muse-token" && <Link href="/guides/muse-token/" referrerPolicy="origin">充值教程</Link>}
    </nav>
    <VisitSourceQuestion/>
  </main>;
}

function PartnerTable() {
  const amount=(cents:number)=>"¥"+Number((cents/100).toFixed(2));
  return <>
    <p>三档合伙人均为一次开通、永久有效。下表列出当前开通费及利润分成比例，实际开放状态和活动优惠以合伙人计划页为准。</p>
    <table aria-label="推广与 API 合伙人档位比较">
      <thead><tr><th scope="col">档位</th><th scope="col">推广</th><th scope="col">API</th></tr></thead>
      <tbody>{partnerMemberships.filter(plan=>plan.id.startsWith("partner-")).map(plan=>{
        const api=partnerMemberships.find(item=>item.id===plan.id.replace("partner-","api-"));
        return <tr key={plan.id}><th scope="row">{plan.label.replace("合伙人","")}</th>
          <td>{plan.priceCents ? amount(plan.priceCents) : "限时 ¥0"} · {plan.shareBps/100}%</td>
          <td>{api?amount(api.priceCents)+" · "+api.shareBps/100+"%":"—"}</td>
        </tr>;
      })}</tbody>
    </table>
    <p>推广合伙人升级补差为{partnerUpgradePlans.map(plan=>plan.label+" "+amount(plan.priceCents)).join("、")}。</p>
  </>;

}
