import QRCode from "qrcode";
import { supportQQ } from "../../src/components/sites/muse/catalog";
import { saveOrder } from "../../src/components/sites/muse/saved-orders";

const choices = Array.from(document.querySelectorAll("[data-tier]"));
const storageKey = "partner-checkout-v1";
const sessions = new Map();
let current;

// Only enable a matching, verified one-time Alipay product. An existing order
// can still be reopened even during a price change.
async function refreshPrices() {
  let products;
  try {
    const response = await fetch("/api/vibe-pay/product?memberships=1",{cache:"no-store",signal:AbortSignal.timeout(12500)});
    if (response.ok) products = (await response.json()).products;
  } catch {}
  for (const button of choices) {
    const tier = button.dataset.tier;
    if (sessions.has(tier) || button.dataset.active) continue;
    const entry = products?.[tier];
    const ready = entry?.enabled && entry.priceCents === Number(button.dataset.price);
    const api = tier.startsWith("api-");
    button.disabled = !ready;
    button.lastElementChild.textContent = ready ? button.dataset.label :
      api && !entry ? "暂未开放" : entry?.priceCents && entry.priceCents !== Number(button.dataset.price) ? "调价中" : "暂不可付";
  }
  if (choices.some(button=>button.disabled && !button.dataset.tier.startsWith("api-")))
    setTimeout(refreshPrices,65000);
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
function identify(order,ref) {
  const choice = choices.find(item=>item.dataset.tier === order.planId);
  const legacyBasic = ref && order.planId === "partner-basic" && order.amountCents === 990;
  if (!choice || order.product !== "partner" || order.method !== "alipay" ||
      (!legacyBasic && order.amountCents !== Number(choice.dataset.price)) || !order.vibePay ||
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
  openView(content);
  box.scrollTop = 0;
}
function start(choice) {
  const tier = choice.closest(".tier");
  const price = Number(choice.dataset.price);
  const planId = choice.dataset.tier;
  const api = planId.startsWith("api-");
  show(`<h2 id="title"></h2><p class="plan-summary"></p>
    <form class="profile">
      <div class="profile-row">
        <label>怎么称呼你<input name="applicant" required maxlength="60" pattern=".*\\S.*" autocomplete="name" placeholder="姓名或昵称"></label>
        <label>${api?"店铺类型":"推广渠道"}<select name="channel"></select></label>
      </div>
      <label>${api?"店铺名称或网址":"渠道名称或简介"}<input name="intro" required maxlength="120" pattern=".*\\S.*" placeholder="${api?"请输入店铺名称或网址":"例如，数码产品交流群"}"></label>
      <label>联系邮箱<input type="email" name="email" required maxlength="254" autocomplete="email" pattern=".+@.+[.].+" placeholder="${api?"用于联系店主对接":"用于登录和接收激活邮件"}"></label>
      <label class="membership-terms"><input type="checkbox" required>我已核对邮箱和档位，${api?"付款后需联系店主完成 API 对接。":"仅限新账号开通。"}按有效订单的正毛利分成，不保证收益。自购、退款和合伙人开通订单不计佣金。</label>
      <button class="btn" type="submit"></button><p role="alert"></p>
    </form>`,planId);
  pane.querySelector("h2").textContent = tier.querySelector("h2").textContent;
  pane.querySelector(".plan-summary").textContent = tier.querySelector("p").textContent+" · 永久有效"+(api?" · 付款后联系店主":" · 核款后自动开通");
  const form = pane.querySelector("form");
  for (const channel of api ? ["独立网站","移动应用","正在搭建"] : ["社群","内容平台","个人网站"])
    form.elements.channel.add(new Option(channel,channel));
  const button = form.querySelector("button");
  const label = "支付宝支付 ¥"+(price/100).toFixed(2);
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
    button.textContent = "正在生成支付码…";
    feedback.textContent = "";
    try {
      const order = await post("",{...details,requestId,product:"partner",planId,
        expectedUnitPriceCents:price,method:"alipay",acceptedTerms:true,quantity:1});
      if (identify(order) !== choice) throw Error("plan");
      const ref = {id:order.id,token:order.token,planId};
      remember(ref);
      if (box.open && form.isConnected) checkout(ref,order);
      else saveOrder(order);
    } catch(error) {
      feedback.textContent = error.status ? error.message : "未能确认订单，请再次点击查询原订单，切勿重复付款。";
      for (const field of form.elements) field.disabled = false;
      button.textContent = label;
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
  if (url && /^(https|alipays):\/\//.test(url)) {
    const link = pane.querySelector(".open-alipay");
    link.href = url;
    if (url.startsWith("https:")) link.target = "_blank";
    link.hidden = false;
  }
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
  pane.querySelector("strong").textContent = order.title+" · "+choice.closest(".tier").querySelector("b").textContent+" 毛利分成";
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
    <a class="open-alipay" hidden rel="noopener noreferrer">打开支付宝</a>
    <p role="status"></p>
    <button class="btn verify">查询支付结果</button>
    <button class="secondary restart" hidden>重新填写资料</button>
  </div>`,ref.planId);
  const view = pane.querySelector(".pay-view");
  const status = view.querySelector("[role=status]");
  const verify = view.querySelector(".verify");
  let timer,checking=false,lastCheck=0,rendered=false,done=false;
  let stage = "";
  const alive = () => box.open && view.isConnected && !done;
  function display(order) {
    const choice = identify(order,ref);
    const nextStage = order.status + Boolean(order.vibePay.checkFailed);
    if (stage === nextStage && order.status === "pending") {
      timer = setTimeout(()=>check(false),3700);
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
      view.querySelector(".recipient").textContent = choice.closest(".tier").querySelector("h2").textContent+" · "+order.email;
      if (pending) renderQr(order);
      rendered = true;
    }
    view.querySelector(".pay-qr").hidden = !pending;
    if (!pending) view.querySelector(".open-alipay").hidden = true;
    status.textContent = expired ? "请勿继续扫码。若已付款，请查询支付结果。" :
      order.vibePay.checkFailed ? "核款暂时延迟，正在重试，请勿重复支付。" :
      pending ? "付款后本页会自动显示开通结果" : "正在确认开通结果，请勿重复付款。";
    view.querySelector(".restart").hidden = !expired;
    verify.textContent = pending ? "我已付款，查询结果" : "查询支付结果";
    if (expired) {
      forget(ref);
      refreshPrices();
      view.querySelector(".restart").onclick = () => start(choice);
    } else timer = setTimeout(()=>check(false),pending ? 3700 : 2200);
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
  verify.onclick = () => check(true);
  current = {
    resume:()=>check(Date.now()-lastCheck>2000),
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
restore();
refreshPrices();
window.addEventListener("hashchange",()=>{ if (location.hash.startsWith("#o=")) restore(); });
