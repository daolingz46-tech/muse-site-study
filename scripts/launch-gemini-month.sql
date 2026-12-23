INSERT OR IGNORE INTO custom_products
  (id,title,category,description,priceCents,goodsNo,instructions,active,createdAt,updatedAt)
VALUES (
  '30d53e32-6c85-46cf-bc02-524b1e367008','Gemini Pro · 独享月卡','Gemini',
  '自助兑换 · 非家庭组 · 订阅质保 30 天',12800,'',
  '请按随卡教程在没有有效订阅的个人 Google 账号上兑换，不可叠加。请勿向他人提供密码或验证码。订阅质保 30 天，期间掉订阅按剩余天数退差价，不保封号。售后请保留订单号。',
  1,unixepoch()*1000,unixepoch()*1000
);
