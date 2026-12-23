INSERT OR IGNORE INTO custom_products
  (id,title,category,description,priceCents,goodsNo,instructions,active,createdAt,updatedAt)
VALUES (
  'cf572146-b9ed-4143-856a-1130a43db68c','Gemini Ultra 5X · 独享月卡','Gemini',
  '仅限无订阅账号 · 非家庭组 · 订阅质保 30 天',64800,'',
  '请尽快按随卡说明前往专属页面兑换 Google AI Ultra 5X 个人订阅 1 个月。请先确认原订阅已到期，不可叠加。请勿向他人发送密码或验证码。订阅质保 30 天，不含封号及账号风控导致的登录问题。请保留订单号。',
  1,unixepoch()*1000,unixepoch()*1000
);
