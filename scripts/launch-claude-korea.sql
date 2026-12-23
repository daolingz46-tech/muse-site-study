INSERT OR IGNORE INTO product_sale_holds(productKey,state,updatedAt) VALUES
('custom:81f6452e-7f58-4d34-a22b-9be3a361ba03','paused',unixepoch()*1000),
('custom:cf307ea5-e657-4124-8a26-22334b378020','paused',unixepoch()*1000);
UPDATE custom_products SET priceCents=14000,updatedAt=unixepoch()*1000
WHERE id='81f6452e-7f58-4d34-a22b-9be3a361ba03' AND priceCents=9000;
INSERT OR IGNORE INTO custom_products(id,title,category,description,priceCents,instructions,active,createdAt,updatedAt)
VALUES ('cf307ea5-e657-4124-8a26-22334b378020','Claude KYC · 韩国 Persona','Claude',
'店主邮件提供韩国 Persona 操作指引。请本人在官方页面完成验证，结果由平台决定。',9000,
'请本人在官方页面按提示完成韩国 Persona 验证。不要向店铺发送身份资料、验证链接、密码或验证码。',1,unixepoch()*1000,unixepoch()*1000);
