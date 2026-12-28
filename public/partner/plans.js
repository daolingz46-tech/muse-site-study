import QRCode from "qrcode";
import {checkoutTraffic,trackProduct} from "../../src/components/sites/muse/traffic-client";
import { supportQQ } from "../../src/components/sites/muse/catalog";
import { saveOrder } from "../../src/components/sites/muse/saved-orders";

if (!location.hash) trackProduct("partner",false);
const box = document.querySelector("dialog");
const pane = document.querySelector("#pane");
box.addEventListener("click", event => {
  if (event.target.closest('[data-action="close"]')) box.close();
});
const choices = Array.from(document.querySelectorAll("[data-tier]"));
const storageKey = "partner-checkout-v1";
const sessions = new Map();
let current;

// Promotion prices are verified on order creation. Until API plans have a
// matching Alipay product their buttons only collect free reservations.
async function refreshPrices() {
  try {
    const response = await fetch("/api/vibe-pay/product?memberships=api",{cache:"no-store",signal:AbortSignal.timeout(12500)});
    if (!response.ok) return;
    const {products} = await response.json();
    for (const button of choices) {
      const tier = button.dataset.tier;
      if (!tier.startsWith("api-") || sessions.has(tier) || button.dataset.active) continue;
      const entry = products?.[tier];
      if (entry?.enabled && entry.priceCents === Number(button.dataset.price)) {
        delete button.dataset.reserve;
        button.lastElementChild.textContent = button.dataset.label;
      }
    }
  } catch { /* Free reservations remain available. */ }
}

for (const button of document.querySelectorAll(".copy-qq")) {
  button.querySelector("b").textContent = supportQQ;
  const label = button.querySelector("span");
  let timer;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(supportQQ);
      label.textContent = "已复制";
      clearTimeout(timer);
      timer = setTimeout(()=>{ label.textContent = "复制"; },1800);
    } catch {
      window.prompt("请复制店主 QQ",supportQQ);
    }
  };
}

function remember(ref) {
  sessions.set(ref.planId,ref);
  try { sessionStorage.setItem(storageKey,JSON.stringify(ref)); } catch {}
}
function forget(ref) {
  sessions.delete(ref.planId);
  try {
    if (JSON.parse(sessionStorage.getItem(storageKey))?.id === ref.id) sessionStorage.removeItem(storageKey);
  } catch {}
}
function legacyShare(order) {
  if (order.planId==="partner-basic" && [490,990,1990].includes(order.amountCents)) return "40%";
  if (order.planId==="partner-pro" && order.amountCents===5990) return "60%";
  if (order.planId==="partner-max" && order.amountCents===9900) return "80%";
}
function identify(order,ref) {
  const choice = choices.find(item=>item.dataset.tier===order.planId);
  const legacy = ref && legacyShare(order);
  if (!choice || order.product !== "partner" || order.method !== "alipay" ||
      (!legacy && order.amountCents !== Number(choice.dataset.price)) || !order.vibePay ||
      !/^M[a-f0-9]{32}$/.test(order.id) || !/^[a-f0-9]{64}$/.test(order.token) ||
      (ref && (order.id !== ref.id || order.token !== ref.token || (ref.planId && ref.planId !== order.planId))))
    throw Error("未能核对合伙人订单，请勿重复付款。");
  return choice;
}
async function post(path,data) {
  const response = await fetch("/api/orders"+path,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
    signal:AbortSignal.timeout(path ? 12000 : 30000),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(Error(result.message || "暂时无法处理，请稍后重试。"),{status:response.status});
  return result;
}
function show(content,planId) {
  box.classList.remove("api");
  box.dataset.plan = planId || "";
  pane.innerHTML = content;
  if (!box.open) box.showModal();
  else box.querySelector(".close").focus();
  box.scrollTop = 0;
}
function start(choice) {
  const tier = choice.closest(".tier") || choice.closest(".holiday-offer");
  const price = Number(choice.dataset.price);
  const planId = choice.dataset.plan || choice.dataset.tier;
  const free = planId === "partner-basic" && price === 0;
  const api = planId.startsWith("api-");
  const reserve = api && choice.hasAttribute("data-reserve");
  show(`<h2 id="title"></h2><p class="plan-summary"></p>
    <form class="profile">
      <div class="profile-row">
        <label>怎么称呼你<input name="applicant" required maxlength="60" pattern=".*\\S.*" autocomplete="name" placeholder="姓名或昵称"></label>
        <label>${api?"店铺类型":"推广渠道"}<select name="channel"></select></label>
      </div>
      <label>${api?"店铺名称或网址":"渠道名称或简介"}<input name="intro" required maxlength="120" pattern=".*\\S.*" placeholder="${api?"请输入店铺名称或网址":"例如，数码产品交流群"}"></label>
      <label>联系邮箱<input type="email" name="email" required maxlength="254" autocomplete="email" pattern=".+@.+[.].+" placeholder="${api?"用于联系店主对接":"用于登录和接收激活邮件"}"></label>
      <button class="btn" type="submit"></button><p role="alert"></p>
    </form>`,planId);
  pane.querySelector("h2").textContent = tier.querySelector("h2").textContent;
  pane.querySelector(".plan-summary").textContent = tier.querySelector("p").textContent+" · 永久有效"+(api?" · 付款后联系店主":" · 每个邮箱限开通一次");
  const form = pane.querySelector("form");
  if (reserve) {
    pane.querySelector("h2").textContent += "预约";
    pane.querySelector(".plan-summary").textContent = "免费预约，开放后由店主联系你。预约不会扣款或自动开通。";
  }
  for (const channel of api ? ["独立网站","移动应用","正在搭建"] : ["社群","内容平台","个人网站"])
    form.elements.channel.add(new Option(channel,channel));
  const button = form.querySelector("button");
  let verifying = false;
  const label = free ? "获取邮箱验证码" : reserve ? "确认免费预约" : "支付宝支付 ¥"+(price/100).toFixed(2);
  button.textContent = label;
  const feedback = form.querySelector("[role=alert]");
  let requestId,previous;
  form.onsubmit = async event => {
    event.preventDefault();
    if (button.disabled) return;
    const details = Object.fromEntries(new FormData(form));
    details.email = details.email.trim().toLowerCase();
    const key = JSON.stringify(details);
    if (key !== previous) requestId = crypto.randomUUID();
    previous = key;
    for (const field of form.elements) field.disabled = true;
    button.textContent = free ? (verifying ? "正在开通…" : "正在发送…") : reserve ? "正在预约…" : "正在生成支付码…";
    feedback.textContent = "";
    try {
      if (free) {
        const response = await fetch("/api/agent/access",{
          method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(20000),
          body:JSON.stringify({...details,planId,action:"free-partner",send:!verifying}),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw Object.assign(Error(result.message || "开通失败，请重试。"),{status:response.status});
        if (!box.open || !form.isConnected) return;
        if (!verifying) {
          verifying = true;
          for (const field of form.elements) field.disabled = false;
          button.insertAdjacentHTML("beforebegin",'<label>邮箱验证码<input name="code" autocomplete="one-time-code" inputmode="numeric" required pattern="[0-9]{8}" maxlength="8" placeholder="8 位验证码，5 分钟内有效"></label>');
          button.textContent = "确认免费开通";
          feedback.textContent = "验证码已发送。未收到可关闭窗口后重新申请。";
          form.elements.code.focus();
          return;
        }
        markActive(choice);
        show(`<div class="pay-view success" role="status"><div class="pay-check" aria-hidden="true">✓</div>
          <h2 id="title">标准合伙人已开通</h2><p>永久有效 · 利润分成 20%</p>
          <a class="btn" href="/agent/">进入合伙人工作台</a></div>`,planId);
        return;
      }
      if (reserve) {
        const response = await fetch("/api/partner-reservations",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({...details,planId}),signal:AbortSignal.timeout(15000),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw Object.assign(Error(result.message || "未能完成预约，请重试。"),{status:response.status});
        if (choice.dataset.reserve) {
          choice.lastElementChild.textContent = "已预约";
          try { sessionStorage.setItem("reserved-"+planId,"1"); } catch {}
        }
        if (box.open && form.isConnected) show(`<div class="pay-view success" role="status">
          <div class="pay-check" aria-hidden="true">✓</div><h2 id="title">已预约</h2>
          <p>已登记${tier.querySelector("h2").textContent}，无需付款。开放后请留意联系邮箱。</p>
          <button class="btn" data-action="close">完成</button></div>`,planId);
        return;
      }
      const order = await post("",{...details,...checkoutTraffic(),requestId,product:"partner",planId,
        expectedUnitPriceCents:price,method:"alipay",quantity:1});
      if (identify(order) !== choice) throw Error("plan");
      const ref = {id:order.id,token:order.token,planId};
      remember(ref);
      if (box.open && form.isConnected) checkout(ref,order);
      else saveOrder(order);
    } catch(error) {
      feedback.textContent = error.status ? error.message : free ? "网络异常，请稍后重试或登录工作台查看。" : reserve ? "暂时无法确认预约，请重试。" : "未能确认订单，请再次点击查询原订单，切勿重复付款。";
      for (const field of form.elements) field.disabled = false;
      button.textContent = verifying ? "确认免费开通" : label;
    }
  };
}

function renderQr(order) {
  const {purchaseQrCode:qr,purchaseUrl:url} = order.vibePay;
  const image = pane.querySelector(".pay-qr img");
  const direct = /^https:\/\/mobilecodec\.alipay\.com\//.test(qr);
  async function generate() {
    image.onerror = null;
    try {
      image.src = await QRCode.toDataURL(url || (!direct && qr) || "",{width:504,margin:3});
    } catch {
      image.alt = "支付码暂时无法显示，请关闭后重新打开";
    }
  }
  if (direct) {
    image.onerror = generate;
    image.src = qr;
  } else generate();
}

function markActive(choice) {
  choice.disabled = false;
  choice.textContent = "已开通";
  choice.dataset.active = "true";
}
function activated(order,choice) {
  markActive(choice);
  show(`<div class="pay-view success" role="status">
    <div class="pay-check" aria-hidden="true">✓</div><h2 id="title">已开通</h2>
    <strong></strong><p class="recipient"></p>
    <p>请查收激活邮件，也可用邮箱验证码登录。</p>
    <a class="btn" href="/agent/">登录合伙人工作台</a></div>`,order.planId);
  pane.querySelector("strong").textContent = order.title+" · "+(legacyShare(order) || choice.closest(".tier").querySelector("b").textContent)+" 利润分成";
  pane.querySelector(".recipient").textContent = order.email;
  if (order.planId.startsWith("api-")) {
    pane.querySelector(".recipient + p").textContent = "请凭订单码 "+order.code+" 联系店主完成 API 对接。店主 QQ "+supportQQ;
    const close = document.createElement("button");
    close.className = "btn";
    close.textContent = "完成";
    close.onclick = ()=>box.close();
    pane.querySelector(".success a").replaceWith(close);
  }
}

function checkout(ref,initial) {
  show(`<div class="pay-view">
    <h2 id="title">正在核对订单…</h2>
    <strong class="pay-amount"></strong>
    <p class="recipient"></p>
    <div class="pay-qr" hidden><img alt="支付宝付款二维码" width="216" height="216" referrerpolicy="no-referrer"></div>
    <p role="status"></p>
    <button class="btn verify">查询支付结果</button>
    <button class="secondary restart" hidden>重新填写资料</button>
  </div>`,ref.planId);
  const view = pane.querySelector(".pay-view");
  const status = view.querySelector("[role=status]");
  const verify = view.querySelector(".verify");
  let timer,checking=false,lastCheck=0,rendered=false,done=false;
  let stage = "";
  // Keep checks single-flight. Count network time toward the interval.
  const poll = order => {
    const gap = order.vibePay.checkFailed || order.stockIssue ? 4000 :
      order.status==="processing" ? 250 : 550;
    timer = setTimeout(()=>check(false),Math.max(100, gap - (lastCheck ? Date.now()-lastCheck : 0)));
  };
  const alive = () => box.open && view.isConnected && !done;
  function display(order) {
    const choice = identify(order,ref);
    const nextStage = order.status + Boolean(order.vibePay.checkFailed);
    if (stage === nextStage && order.status === "pending") {
      poll(order);
      return;
    }
    stage = nextStage;
    if (!ref.planId) {
      ref.planId = order.planId;
      remember(ref);
    }
    choice.disabled = false;
    box.dataset.plan = order.planId;
    if (!rendered) saveOrder(order);
    if (order.status === "complete") {
      done = true;
      remember({...ref,dismissed:true});
      activated(order,choice);
      return;
    }
    const pending = order.status === "pending";
    const expired = ["expired","cancelled"].includes(order.status);
    view.querySelector("h2").textContent = pending ? "支付宝扫码支付" : expired ? "订单已失效" :
      order.status === "processing" ? "已收款，正在开通" : "正在核款";
    if (!rendered) {
      view.querySelector(".pay-amount").textContent = "¥"+(order.amountCents/100).toFixed(2);
      view.querySelector(".recipient").textContent = (choice.closest(".tier") || choice.closest(".holiday-offer")).querySelector("h2").textContent+" · "+order.email;
      if (pending) renderQr(order);
      rendered = true;
    }
    view.querySelector(".pay-qr").hidden = !pending;
    status.textContent = expired ? "请勿继续扫码。若已付款，请查询支付结果。" :
      order.vibePay.checkFailed ? "核款暂时延迟，正在重试，请勿重复支付。" :
      pending ? "付款后本页会自动显示开通结果" : "正在确认开通结果，请勿重复付款。";
    view.querySelector(".restart").hidden = !expired;
    verify.textContent = pending ? "我已付款，查询结果" : "查询支付结果";
    if (expired) {
      forget(ref);
      refreshPrices();
      view.querySelector(".restart").onclick = () => start(choice);
    } else poll(order);
  }
  async function check(force) {
    if (!alive() || checking || document.hidden) return;
    clearTimeout(timer);
    checking = true;
    if (force) {
      stage = "";
      verify.disabled = true;
    }
    lastCheck = Date.now();
    if (force) status.textContent = "正在核对支付结果…";
    try {
      const order = await post("/lookup",{id:ref.id,token:ref.token,forceVerify:force});
      if (alive()) display(order);
    } catch(error) {
      if (!alive()) return;
      stage = "";
      if ([400,401,403,404].includes(error.status) || error.message.includes("未能核对")) {
        forget(ref);
        status.textContent = "无法核对订单，请关闭后重试或在商店查单。";
        return;
      }
      status.textContent = "网络暂时不稳定，将自动重试，请勿重复付款。";
      timer = setTimeout(()=>check(false),5000);
    } finally {
      checking = verify.disabled = false;
    }
  }
  verify.onclick = () => {
    if (checking) {
      stage = "";
      status.textContent = "正在核对支付结果…";
    } else check(true);
  };
  current = {
    resume:()=>check(Date.now()-lastCheck>450),
    stop:()=>clearTimeout(timer),
  };
  if (initial) display(initial);
  else current.resume();
}

box.addEventListener("close",()=>{
  if (box.open) return;
  current?.stop();
  current = undefined;
  delete box.dataset.plan;
  pane.replaceChildren();
});
for (const choice of choices) choice.addEventListener("click",()=>{
  const ref = sessions.get(choice.dataset.tier);
  if (ref) checkout(ref);
  else start(choice);
});
document.addEventListener("visibilitychange",()=>{ if (!document.hidden) current?.resume(); });
window.addEventListener("pageshow",event=>{ if (event.persisted) current?.resume(); });
window.addEventListener("focus",()=>current?.resume());

function restore() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has("o") && hash.has("tb")) {
    history.replaceState(null,"",location.pathname+location.search);
    const id = hash.get("o"), encoded = hash.get("tb");
    if (!/^M[a-f0-9]{32}$/.test(id) || !/^[\w-]{43}$/.test(encoded)) return;
    const bytes = atob(encoded.replaceAll("-","+").replaceAll("_","/")+"=");
    const token = Array.from(bytes,c=>c.charCodeAt(0).toString(16).padStart(2,"0")).join("");
    checkout({id,token});
    return;
  }
  try {
    const ref = JSON.parse(sessionStorage.getItem(storageKey));
    if (!ref || !choices.some(c=>c.dataset.tier === ref.planId)) return;
    sessions.set(ref.planId,ref);
    if (ref.dismissed) {
      post("/lookup",{id:ref.id,token:ref.token}).then(order=>{
        const choice = identify(order,ref);
        if (order.status === "complete") markActive(choice);
        else forget(ref);
      }).catch(()=>{});
    } else checkout(ref);
  } catch {}
}
for (const choice of choices.filter(item=>item.dataset.reserve)) {
  try {
    if (sessionStorage.getItem("reserved-"+choice.dataset.tier)) choice.lastElementChild.textContent = "已预约";
  } catch {}
}
restore();
refreshPrices();
if (new URLSearchParams(location.search).get("gift") === "1") {
  const giftChoice = choices.find(item => item.dataset.tier === "partner-basic");
  if (giftChoice) giftChoice.click();
}
window.addEventListener("hashchange",()=>{ if (location.hash.startsWith("#o=")) restore(); });
