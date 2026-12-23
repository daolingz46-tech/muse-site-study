-- One-time launch settings. Product edits and sale controls are managed in the owner desk afterwards.
INSERT OR IGNORE INTO custom_products(id,title,category,description,priceCents,instructions,active,createdAt,updatedAt) VALUES
('81f6452e-7f58-4d34-a22b-9be3a361ba03','Claude KYC 门户验证','Claude','核款后邮件发送验证入口链接，请本人按页面指引完成验证。验证结果由平台决定。',14000,'请本人在验证入口操作，不要向店铺发送证件、密码或验证码。',1,unixepoch()*1000+1,unixepoch()*1000),
('3c4a29b5-b51f-4710-8693-aac846e27370','Claude Pro 代充 · 1 个月','Claude','为你的 Claude 账号代充 1 个月 Pro。核款后由店主通过邮件联系，安排充值。',15900,'请留意收件邮箱，不要通过邮件发送密码或验证码。',1,unixepoch()*1000,unixepoch()*1000);
INSERT OR IGNORE INTO product_sale_holds VALUES('geminiPro3m','soldOut',unixepoch()*1000);
INSERT OR REPLACE INTO store_navigation(id,tabs) VALUES(1,'["muse","gpt","gemini","claude","mail","gmail"]');
