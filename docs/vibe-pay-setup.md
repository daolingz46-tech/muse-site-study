# 支付宝 Vibe Pay（即刻收直连买断模式）配置说明

当前代码支持将多个支付宝 Vibe Pay 买断商品分别绑定到店里的对应商品（支付宝单份下单免尾数、自动核款）：

- 默认已绑定：
  - 8 元 `Muse AI · 新号 + 10亿 Token`（`museWarranty`）→ `DIRECT_87696cda28513a8cbf696ba5a6e983d3`
  - 90 元 `GPT Plus 成品号 · 1 个月全程质保`（`vietnamPlus30`）→ `DIRECT_e99c088fcace39669224cc80cb23eec6`
- 合伙人首次购买仅支持单份支付宝直连，核款后永久开通。API 合伙人付款后需联系店主人工对接。已有账号不能用全价商品补差升级。
  - 标准合伙人 19.90 元（`partner-basic`）→ `DIRECT_9c684f954e963e718b41791096d973c9`
  - 高级合伙人 59.90 元（`partner-pro`）→ `DIRECT_a304dcd5739e30fe989ad582090fc3b9`
  - 旗舰合伙人 99.00 元（`partner-max`）→ `DIRECT_15406e1a16b830caab3e9f7d03fb1c76`
- API 标准、高级、旗舰使用 `VIBE_PAY_PRODUCTS` 中的 `api-basic`、`api-pro`、`api-max`，单价分别为 26、78、129 元。未配置或金额不匹配时仅允许免费预约，记录进入后台 API 接入列表。
- 也支持通过 `VIBE_PAY_PRODUCTS`（JSON 映射）额外扩展更多商品。
- 服务端接口前缀：`alipay.aipay.nowpaydirect.`
  - 查询商品能力：`alipay.aipay.nowpaydirect.charge.query`
  - 查询用户购买权益 / 获取支付入口：`alipay.aipay.nowpaydirect.purchase.consult`
- `externalBuyerId`：使用本商店每笔订单的唯一订单号（`order.id`，如 `M...`），这样同一个顾客之后复购也不会误复用之前的买断记录。

> **安全保护机制**：在尚未配置以下支付宝凭证时，商店不会报错，会自动沿用原来的静态支付宝收款码（0～9 分尾数）流程；只有凭证齐备、商品状态为 `ENABLED` 且支付宝后台价格与商店当前售价一致（如 90.00 元）时，单份支付宝订单才会启用 Vibe Pay 自动核款。

---

## 第一步：在支付宝开放平台准备 3 个信息

登录 [支付宝开放平台](https://open.alipay.com/)，进入已开通「AI 付 / 即刻收直连」能力的应用，记录下面 3 项（注意**不要**发到公开群聊，也**不要**写进代码仓库）：

1. **`VIBE_PAY_APP_ID`**：应用的 `APPID`（一串数字，如 `202100xxxxxxxxxx`）。
2. **`VIBE_PAY_PRIVATE_KEY`**：**应用私钥**（RSA2 / PKCS8 格式，可直接粘贴单行 Base64 或完整 PEM）。
3. **`VIBE_PAY_ALIPAY_PUBLIC_KEY`**：**支付宝公钥**（注意是「支付宝公钥」，不是你自己生成的应用公钥；用于验证支付宝返回结果确实来自支付宝官方）。

可选环境变量（不填则使用默认值）：

- `VIBE_PAY_OUT_PRODUCT_ID`：默认 `DIRECT_87696cda28513a8cbf696ba5a6e983d3`
- `VIBE_PAY_PRODUCT_KEY`：默认 `museWarranty`（8 元 Muse AI 新号）

---

## 第二步：同步数据库迁移并写入 Cloudflare Worker 密钥

在项目根目录执行：

```powershell
# 1. 应用数据库迁移（新增 order_vibe_pay 表）
npx wrangler d1 migrations apply muse-orders --remote

# 2. 分别写入 3 个加密环境变量（按提示粘贴即可，不会写入 Git）
npx wrangler secret put VIBE_PAY_APP_ID
npx wrangler secret put VIBE_PAY_PRIVATE_KEY
npx wrangler secret put VIBE_PAY_ALIPAY_PUBLIC_KEY
```

如果是本地调试（`npm run dev:store`），可以把这 3 项写进已被 `.gitignore` 忽略的 `.dev.vars` 文件里，并先执行 `npm run db:local`。

---

## 第三步：验证是否生效

1. 打开 `https://musetoken.store/api/vibe-pay/product`：
   - 配置完成且支付宝商品已上架为 90.00 元买断时，返回中的 `configured` 和 `enabled` 都会是 `true`。
2. 也可以在已登录店主工作台后调用 `POST /api/admin/vibe-pay/check`：
   - 不传 `orderId`：实时调用 `charge.query` 检查商品状态和价格匹配情况。
   - 传入 `{"orderId": "M..."}`：立即调用 `purchase.consult` 核验该笔订单的支付宝收款状态。

---

## 顾客端体验变化

- 下单 1 份 90 元 GPT Plus 成品号且选择「支付宝」时：
  - 不再叠加 0～9 分订单尾数，实付精准为 **¥90.00**。
  - 支付弹窗会展示支付宝直连付款码，以及「打开支付宝收银台」按钮。
  - 顾客付款后返回页面（或保持页面打开，每 3 秒自动同步，且服务端定时任务每 5 分钟兜底同步），验签通过且 `decision === "ALLOW"` 后自动确认收款并进入「系统已确认收款（待发货）」状态。
- 购买数量 ≥ 2 份、选择微信支付、或你在工作台临时修改了售价导致与支付宝买断价不一致时，系统会自动回退为普通收款码流程，确保下单不中断。
