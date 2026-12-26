# 卡密大王 · Muse 商店

[正式商店](https://musetoken.store/) · [店主工作台](https://musetoken.store/admin/)

本仓库包含商品选购、订单查询、支付核对、交付和店主管理功能。前端由 Next.js 静态导出，正式站由 Cloudflare Workers 提供页面与 API，订单数据保存在 D1。

## 商品与价格

商品、售价和销售状态以商店当前展示为准。店主可以在工作台调整日常售价、设置限时优惠价和截止时间，也可以提前结束优惠。活动结束后恢复日常售价，已创建的订单沿用下单时的金额。

## 付款与交付

1. 买家选择商品和支付方式，按页面提示填写交付信息，确认购买须知和应付金额。
2. 支付宝直连可用且金额匹配时，手机端可跳转支付宝，电脑端可扫码。返回商店后，订单页会查询付款结果。系统确认到账后显示已付款提示。
3. 使用普通微信或支付宝收款码时，按订单页显示的总额付款，保留分位，无需备注。系统为区分订单可分配 0 至 9 分的尾数。付款后点击“我已付款，提交确认”，待核实到账后订单状态才会更新。
4. 保存私密订单链接以查询进度。订单完成且有可展示的交付内容时，订单页会弹窗展示账号或卡密，支持一键复制。配置邮件交付后，买家也可在下单邮箱查收。

请妥善保管订单链接和交付内容。遇到支付状态延迟时，先查询原订单，避免重复付款。

## 本地运行

使用 Node.js 24 和 npm。首次运行可按以下顺序初始化本地环境。

```sh
npm ci
npm run setup:admin
npm run build:store
npm run db:local
npm run dev:store
```

打开[本地商店](http://127.0.0.1:8787/)或[本地工作台](http://127.0.0.1:8787/admin/)。修改前端代码后，重新运行 `npm run build:store` 更新静态资源。

- 首次初始化管理密码时，脚本会生成 `.dev.vars` 和 `admin-access.local.txt`。已有本地配置时，请先核对配置。
- 本地 D1 数据保存在 `.wrangler/`。测试使用本地数据和模拟服务，避免接入真实支付、采购及发信服务。
- 请勿将本地凭据、生产配置、订单链接或客户资料提交到仓库。

## 校验

```sh
npm run lint
npm run typecheck
npm run build:store
npm run test:orders
npm run test:delivery
npm run test:vibepay
```

## 发布与配置

合并到 `main` 会触发 GitHub Actions 检查和独立的 GitHub Pages 发布。正式站使用 Cloudflare Workers，发布前请单独核对生产配置和 D1 迁移记录。`npm run deploy:store` 会应用远程数据库迁移，并将本地 `.dev.vars` 中的密钥上传至生产环境，不要将它用于本地验证。

- [支付宝直连配置](docs/vibe-pay-setup.md)
- [买家邮件交付](docs/buyer-delivery-setup.md)
- [Gmail 邮件提醒](docs/email-gmail-setup.md)
