export type AliyunSms = {
  ALIYUN_SMS_KEY_ID?: string;
  ALIYUN_SMS_KEY_SECRET?: string;
  ALIYUN_SMS_SIGN?: string;
  ALIYUN_SMS_TEMPLATE?: string;
};

export function aliyunReady(env: AliyunSms): env is Required<AliyunSms> {
  return !!(env.ALIYUN_SMS_KEY_ID && env.ALIYUN_SMS_KEY_SECRET && env.ALIYUN_SMS_SIGN && env.ALIYUN_SMS_TEMPLATE);
}

const host = "dypnsapi.aliyuncs.com";
const algorithm = "ACS3-HMAC-SHA256";
const utf8 = new TextEncoder();
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), x => x.toString(16).padStart(2,"0")).join("");
const sha = async (value: string) => hex(await crypto.subtle.digest("SHA-256",utf8.encode(value)));
const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());

// Dypnsapi RPC 2017-05-25 uses ACS3. Never log the URL, signed headers or response.
export async function sendAliyunCode(env: Required<AliyunSms>, phone: string, code: string) {
  if (!/^\+861[3-9]\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) throw new Error("invalid_sms_input");
  const params: Record<string,string> = {
    CountryCode:"86", PhoneNumber:phone.slice(3), SignName:env.ALIYUN_SMS_SIGN,
    TemplateCode:env.ALIYUN_SMS_TEMPLATE, TemplateParam:JSON.stringify({code,min:"5"}),
    CodeLength:"6", ValidTime:"300", Interval:"60", ReturnVerifyCode:"false", AutoRetry:"0",
  };
  const query = Object.keys(params).sort().map(k => k+"="+encode(params[k])).join("&");
  const payload = await sha("");
  const headers: Record<string,string> = {
    host,
    "x-acs-action":"SendSmsVerifyCode",
    "x-acs-content-sha256":payload,
    "x-acs-date":new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    "x-acs-signature-nonce":crypto.randomUUID(),
    "x-acs-version":"2017-05-25",
  };
  const names = Object.keys(headers).sort();
  const signed = names.join(";");
  const canonical = ["POST","/",query,names.map(k=>k+":"+headers[k]+"\n").join(""),signed,payload].join("\n");
  const key = await crypto.subtle.importKey("raw",utf8.encode(env.ALIYUN_SMS_KEY_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature = hex(await crypto.subtle.sign("HMAC",key,utf8.encode(algorithm+"\n"+await sha(canonical))));
  headers.authorization = algorithm+" Credential="+env.ALIYUN_SMS_KEY_ID+",SignedHeaders="+signed+",Signature="+signature;
  const response = await fetch("https://"+host+"/?"+query, {
    method:"POST",headers,redirect:"manual",signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("sms_http_error");
  const result = await response.json() as {Code?:string;Success?:boolean};
  if (result.Code !== "OK" || result.Success !== true) throw new Error("sms_rejected");
}
