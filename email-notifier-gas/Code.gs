function ownerEmail_() {
  return String(PropertiesService.getScriptProperties().getProperty("OWNER_NOTIFICATION_EMAIL") || Session.getEffectiveUser().getEmail() || "").trim().toLowerCase();
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const input = JSON.parse(e.postData.contents || "{}");
    const expected = PropertiesService.getScriptProperties().getProperty("BRIDGE_TOKEN") || "";
    const supplied = String(input.token || "");
    if (!expected || !constantTimeEqual_(expected, supplied)) return json_({ ok: false, message: "unauthorized" });
    if (input.purpose === "customer_threads") return customerThreads_(input);
    if (input.purpose === "customer_reply") return customerReply_(input);
    if (input.purpose === "capability_probe") return json_({ ok: true, buyerDelivery: true, attachments: true });
    if (!/^[A-Za-z0-9:_-]{12,120}$/.test(String(input.id || ""))) return json_({ ok: false, message: "invalid_id" });
    const to = String(input.to || "").trim();
    const purpose = String(input.purpose || "owner_notice");
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) || to.length > 254) return json_({ ok: false, message: "invalid_recipient" });
    if (purpose === "owner_notice" && to !== ownerEmail_()) return json_({ ok: false, message: "invalid_recipient" });
    if (purpose !== "owner_notice" && purpose !== "buyer_delivery") return json_({ ok: false, message: "invalid_purpose" });

    lock.waitLock(10000);
    const cache = CacheService.getScriptCache();
    const cacheKey = "sent_" + input.id;
    if (cache.get(cacheKey)) return json_({ ok: true, duplicate: true });
    const subject = String(input.subject || "Muse 商店通知").slice(0, 180);
    const text = String(input.text || "").slice(0, 12000);
    const html = String(input.html || "").slice(0, 20000);
    if (!subject || (!text && !html)) return json_({ ok: false, message: "empty_message" });
    const files = Array.isArray(input.attachments) ? input.attachments : [];
    if (files.length > 4 || (purpose !== "buyer_delivery" && files.length)) return json_({ ok: false, message: "invalid_attachments" });
    const attachments = [];
    let totalBytes = 0;
    for (const file of files) {
      const url = String(file.url || "");
      const name = String(file.name || "").replace(/[\\/\x00-\x1f]/g, "_").slice(0, 120);
      if (!name || !/^https:\/\/musetoken\.store\/api\/delivery-files\/[a-f0-9-]{36}\?signature=[a-f0-9]{64}$/.test(url)) return json_({ ok: false, message: "invalid_attachment_url" });
      const response = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true });
      if (response.getResponseCode() !== 200) return json_({ ok: false, message: "attachment_download_failed" });
      const blob = response.getBlob().setName(name);
      totalBytes += blob.getBytes().length;
      if (totalBytes > 20000000) return json_({ ok: false, message: "attachments_too_large" });
      attachments.push(blob);
    }
    MailApp.sendEmail({
      to: to,
      subject: subject,
      body: text || "请使用支持 HTML 邮件的邮箱查看此通知。",
      htmlBody: html || undefined,
      name: "Muse 商店",
      attachments: attachments,
    });
    cache.put(cacheKey, "1", 21600);
    return json_({ ok: true });
  } catch (error) {
    return json_({ ok: false, message: "send_failed" });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function constantTimeEqual_(a, b) {
  let diff = a.length ^ b.length;
  const size = Math.max(a.length, b.length);
  for (let i = 0; i < size; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function emailAddress_(value) {
  // A display name may itself look like an address. Accept only one mailbox.
  const header = String(value || "");
  if (/[\r\n]/.test(header)) return "";
  const address = header.trim();
  const named = /^(?:"(?:[^"\\]|\\.)*"|[^<>,;:"@()\\]*)\s*<([^<>]+)>$/.exec(address);
  const mailbox = named ? named[1] : address;
  return /^[A-Za-z0-9.!#$%&'*+\/=?^_{\x60|}~-]+@[A-Za-z0-9.-]+$/.test(mailbox)
    ? mailbox.toLowerCase() : "";
}

function recipientAddresses_(header) {
  // A comma inside a quoted name does not separate recipients.
  const tokens = String(header || "").match(/"(?:[^"\\]|\\.)*"|[^",]+|,|"/g) || [];
  const recipients = [""];
  for (const token of tokens) {
    if (token === '"') return [];
    if (token === ",") recipients.push("");
    else recipients[recipients.length-1] += token;
  }
  return recipients.map(emailAddress_);
}
function customerThreads_(input) {
  const email = emailAddress_(input.email);
  if (!email || email !== String(input.email || "").trim().toLowerCase()) return json_({ok:false,message:"invalid_email"});
  const threads = GmailApp.search(`{from:${email} to:${email}}`, 0, 30);
  const messages = [];
  for (const thread of threads) for (const m of thread.getMessages()) {
    if (m.isDraft()) continue;
    const from = emailAddress_(m.getFrom());
    const recipients = recipientAddresses_(m.getTo());
    if (from !== email && !(from === ownerEmail_() && recipients.includes(email))) continue;
    messages.push({id:m.getId(), threadId:thread.getId(), direction:from===email?"received":"sent", subject:m.getSubject().slice(0,250), text:m.getPlainBody().slice(0,8000), date:m.getDate().getTime(), canReply:from===email && emailAddress_(m.getReplyTo() || m.getFrom())===email});
  }
  messages.sort((a,b)=>a.date-b.date);
  return json_({ok:true,messages:messages.slice(-100)});
}
function customerReply_(input) {
  const email = emailAddress_(input.email), messageId = String(input.messageId || ""), text = String(input.text || "").trim(), id = String(input.id || "");
  if (!email || email !== String(input.email || "").trim().toLowerCase() || !/^[A-Za-z0-9_-]{1,128}$/.test(messageId) || !/^[A-Za-z0-9:_-]{12,120}$/.test(id) || !text || text.length>3000) return json_({ok:false,message:"invalid_input"});
  const lock=LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const cache=CacheService.getScriptCache(), key="reply_"+id;
    if (cache.get(key)) return json_({ok:true,duplicate:true});
    const m=GmailApp.getMessageById(messageId);
    if (!m || m.isDraft() || emailAddress_(m.getFrom())!==email || emailAddress_(m.getReplyTo() || m.getFrom())!==email) return json_({ok:false,message:"recipient_mismatch"});
    m.reply(text); cache.put(key,"1",21600); return json_({ok:true});
  } finally { lock.releaseLock(); }
}
