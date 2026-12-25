export { tokenPlans, accountPriceCents, accountTitle } from "@/lib/products";

export const orderHandlingTime = "确认收款后 10 分钟内处理完毕";

export const tokenTerms = [
  { title: "邀请上限", body: "新号最多邀请 3 人，最高 30 亿 Token。老号最多邀请 30 人，最高 300 亿 Token。请先核对剩余邀请名额。" },
  { title: "不包含账号", body: "本商品仅提供 Token 充值，请先准备已有的 Muse 账号。" },
  { title: "填写账号邀请码", body: "请填写需要充值的账号邀请码，提交前仔细核对。" },
  { title: "处理时间", body: `${orderHandlingTime}。` },
];

export type OrderDetails = {
  title: string;
  amountCents: number;
  feeCents: number;
} & ({ product: "muse" | "gpt"; email: string } | { product: "muse-token"; inviteCode: string });

export function formatMoney(cents: number) {
  return (cents / 100).toFixed(2);
}
export const supportQQ = "3557785836";
export const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "卡密大王";

export const geminiTerms = [
  {
    title: "商品内容与反重力",
    body: "每份交付一张 CDK，用于给自己的 Google 个人账号开通 3 个月 Gemini Pro。符合条件的账号开通后也可使用反重力（Google Antigravity）。可用模型、功能和额度以激活后的账号页面为准。核实收款后，兑换码和使用说明通过邮件发送。",
  },
  {
    title: "下单前确认能接受排队和维护",
    body: "高峰期可能排队。换站、系统维护或队列满时，兑换入口可能暂时打不开或暂停接单，恢复时间以页面为准。首次提交也可能失败。如果不能接受等待或重试，请先不要下单。",
  },
  {
    title: "检查账号条件和地区",
    body: "请使用已注册一段时间、在常用设备或网络登录过的 Google 个人账号。用 QQ、163 等邮箱注册的个人 Google 账号也可按相同条件核对。该渠道暂不支持 Google Workspace 企业或学校账号，以及中国大陆、中国香港、俄罗斯地区的账号。请确认能通过 Google 官方身份验证。",
  },
  {
    title: "检查订阅、家庭组和付款资料",
    body: "账号需要没有生效中的 Gemini 或 Google One 订阅。已有订阅请等到期后再兑换。兑换前请确认家庭组和付款资料是否符合条件。调整这些设置可能影响其他 Google 服务。激活后如需更改相关付款资料，请先核对是否会影响订阅。",
  },
  {
    title: "兑换、查进度与验收",
    body: "收到邮件后请尽快核对卡密和使用说明。排队时可用同一张 CDK 查询任务进度。失败后如卡密仍显示可用，可按提示调整并重试，或换一个符合条件的个人账号。显示订阅完成后，请登录 Gemini 并打开 Antigravity，确认两边权益是否正常。",
  },
  {
    title: "第三方兑换与账号安全",
    body: "部分第三方兑换入口会要求 Google 登录凭据。提交这些资料可能让第三方登录你的账号，也可能触发 Google 安全验证。请只在 Google 官方页面登录。若第三方页面索要密码、两步验证码、验证器密钥或备用码，请停止操作并联系售后核查。",
  },
  {
    title: "24 小时质保与售后",
    body: "请在收到卡密后 24 小时内完成验收并反馈问题。遇到排队、维护、兑换失败或权益未到账，请在质保期内凭订单号联系订单页售后。退款按订单和兑换状态核查处理。账号封禁、账号条件不符或自行更改相关付款资料导致的订阅故障不在商品质保范围内。",
  },
] as const;

