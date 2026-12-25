export function isMuseAccount(key: string) {
  return key === "museOld" || key === "muse310" || key === "museWarranty";
}

const accountLabel = /^(?:登录邮箱|登录账号|账号邮箱|邮箱(?:地址|账号)?|账号|帐号|e-?mail)\s*[:：=]\s*/i;
const linkLabel = /^(?:(?:邮箱)?(?:接码|取码|验证码(?:获取)?)(?:网址|地址|链接|URL)?|网址|链接|url)\s*[:：=]\s*/i;
const divider = /^[\s|,，;；:：=—–_-]+/;
const emailPattern = /^([^\s@,，;；|:：<>]+@[a-z0-9](?:[a-z0-9.-]*?[a-z0-9])?\.[a-z]{2,})(?=$|[\s|,，;；:：=—–_-])/i;

export function parseStockCards(key: string, raw: string) {
  const muse = isMuseAccount(key);
  const limit = muse ? 500 : 50;
  const lines = raw.split(/\r\n?|\n/);
  const cards: string[] = [];
  const seen = new Map<string,string>();
  let count = 0;
  let pending: { email: string; line: number } | null = null;
  const result = (error = "") => ({ cards, count, limit, error });
  for (let i=0; i<lines.length; i++) {
    let value=lines[i].trim();
    if (!value) continue;
    const line=i+1;
    if (muse) {
      value=value.replace(/^\d+[.)、]\s+(?=\S+@)/,"").replace(accountLabel,"");
      if (!value || /^[-—–_=]{3,}$/.test(value)) continue;
      const email=emailPattern.exec(value);
      if (email) {
        if (email[1].includes("----") || email[1].length>254) return result("第 "+line+" 行邮箱格式异常，请检查分隔符。");
        if (pending) return result("第 "+pending.line+" 行邮箱缺少接码网址，请按邮箱、网址交替排列。");
        pending={email:email[1],line};
        value=value.slice(email[1].length).replace(divider,"");
        if (!value) continue;
      }
      if (!pending) return result("第 "+line+" 行缺少有效邮箱，请先填写邮箱，再填写接码网址。");
      value=value.replace(divider,"").replace(linkLabel,"").replace(/^https?\\:/i,s=>s.replace("\\",""));
      if (!/^https?:\/\/[^\s<>"\\]+$/i.test(value) || !URL.canParse(value)) {
        return result("第 "+line+" 行接码网址不完整，请使用 http:// 或 https:// 开头的完整链接。");
      }
      const url=new URL(value);
      if (url.username || url.password || /----https?:\/\//i.test(value)) return result("第 "+line+" 行网址异常，请检查是否粘贴了多个账号。");
      value=pending.email+"----"+value.replace(/^https?/i,s=>s.toLowerCase());
      pending=null;
    }
    if (++count>limit) return result("每批最多导入 "+limit+" 份，请分批提交。");
    if (value.length>4000 || /[\x00-\x1f]/.test(value)) return result("第 "+line+" 行含控制字符或超过 4000 字。");
    const id=muse ? value.slice(0,value.indexOf("----")).toLowerCase() : value;
    const prior=seen.get(id);
    if (prior && muse && prior.slice(prior.indexOf("----")+4)!==value.slice(value.indexOf("----")+4)) {
      return result("第 "+line+" 行的邮箱对应多个接码网址，请核对后再导入。");
    }
    if (!prior) { seen.set(id,value); cards.push(value); }
  }
  if (pending) return result("第 "+pending.line+" 行邮箱缺少接码网址。");
  return result();
}
