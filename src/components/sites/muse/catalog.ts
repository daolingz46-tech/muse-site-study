export { tokenPlans, accountPriceCents, accountTitle } from "@/lib/products";

export const orderHandlingTime = "确认收款后 10 分钟内处理完毕";

export const tokenTerms = [
  { title: "邀请上限", body: "新号最多邀请 3 人，最高 30 亿 Token。老号最多邀请 30 人，最高 300 亿 Token。请先核对剩余邀请名额。" },
  { title: "不包含账号", body: "本商品仅提供 Token 充值，请先准备已有的 Muse 账号。" },
  { title: "填写账号邀请码", body: "请填写需要充值的账号邀请码，提交前仔细核对。" },
  { title: "处理时间", body: `${orderHandlingTime}。` },
];

export const token30Terms = [
  { title: "① 购买前请注意", body: "每份含 30 亿 Token，不含 Muse 账号。新号累计上限为 30 亿，老号累计上限为 300 亿。下单前请查看账号当前 Token 数量和剩余额度，以账号实际可充额度为准。" },
  { title: "② 自动发货｜兑换码自助充值", body: "店主确认到账后，系统自动将兑换码和兑换地址发到收件邮箱，商城订单页也可查看卡密。\n1. 打开发货邮件中的兑换链接。\n2. 输入兑换码。\n3. 填写 Muse 账号的 6 位大写邀请码，选择充值次数。\n4. 核对后提交，系统自动处理充值。\n5. 在兑换平台的订单页查询充值结果。" },
  { title: "③ 邀请码填写须知", body: "请在兑换时填写 6 位大写邀请码，提交前逐位核对。若因填写错误导致充值异常，请及时联系客服核实。" },
  { title: "④ 充值额度说明", body: "1 份 = 1 张兑换码，共 30 亿 Token。可在兑换页面自定义充值次数，分配给多个邀请码。每个邀请码的累计充值量不得超过对应账号的上限。" },
  { title: "⑤ 售后保障说明", body: "本商品为虚拟充值消耗品，仅保障 Token 成功到账。系统充值失败或未到账，请联系客服核实。到账后不支持无理由退款。账号封禁、风控、使用限制、Token 消耗及其他非充值原因造成的问题不在保障范围内。" },
  { title: "温馨提示", body: "请确认商品规则和账号情况后再下单。妥善保管兑换码和订单链接，避免泄露或被他人使用。" },
];

export type OrderDetails = {
  title: string;
  amountCents: number;
  feeCents: number;
} & ({ product: "muse" | "gpt" | "muse-token" | "partner"; email: string; inviteCode?: never }
  | { product: "muse-token"; inviteCode: string; email?: never });

export function formatMoney(cents: number) {
  return (cents / 100).toFixed(2);
}
export const supportQQ = "3557785836";
export const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "卡密大王";

export const plusTerms = [
  { title: "商品内容", body: "个人独享成品号，已开通 1 个月 GPT Plus，无需绑定付款卡，可换绑邮箱。" },
  { title: "1 个月全程质保", body: "店铺提供 1 个月全程质保。出现问题请凭订单号联系售后。" },
  { title: "首次使用", body: "核实收款后发送账号、密码和 2FA 资料。请妥善保管，登录时如需验证请按邮件操作。" },
];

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

