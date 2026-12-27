try{let v=sessionStorage.getItem("portal");if(v){sessionStorage.removeItem("portal");document.documentElement.style.setProperty("--origin",v)}}catch{}

const box=document.querySelector("dialog"),pane=document.querySelector("#pane")
for(let i=0;i<68;i++){
const t=i/67
ribbon.insertAdjacentHTML("beforeend",'<path opacity=".65" stroke-width=".85" d="M-10 '+(280+t*75)+' C350 '+(-250+t*465)+' 390 '+(570-t*490)+' 640 '+(90-t*140)+' S810 160 900 0"/>')
}
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]')
  if (!button) return
  const api = button.dataset.api === '1' ? 1 : 0
  if (button.hasAttribute('data-api')) box.classList.toggle('api', Boolean(api))
  switch (button.dataset.action) {
    case 'applyFor': applyFor(api); break

    case 'estimate': estimate(api); break
    case 'close': box.close(); break
  }
})
function openView(content){
pane.innerHTML=content
if(!box.open)box.showModal()
else box.querySelector('.close').focus()
}
function applyFor(api, saved) {
  const name = api ? 'API 接入' : '推广合作'
  const options = api ? ['独立网站','移动应用','正在搭建'] : ['社群','内容平台','个人网站']
  openView(`<h2 id="title">申请${name}</h2>
    <p>资料仅供店主审核及联系你使用。提交后不会自动开通或扣费。</p>
    <form><label>怎么称呼你<input name="applicant" maxlength="60" required pattern=".*\\S.*" autocomplete="name" placeholder="姓名或昵称"></label><label>${api?'店铺类型':'推广渠道'}<select name="channel"></select></label>
    <label>${api?'店铺名称或网址':'渠道名称或简介'}<input name="intro" required maxlength="120" pattern=".*\\S.*"></label>
    <label>联系邮箱<input type="email" name="email" required maxlength="160" autocomplete="email" pattern=".+@.+[.].+"></label>
    <button class="btn">核对申请信息 →</button></form>`)
  const form = pane.querySelector('form')
  for (const label of options) form.elements.channel.add(new Option(label,label))
  if (saved) for (const key of ['applicant','channel','intro','email']) form.elements[key].value = saved[key]
  form.onsubmit = event => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(form))
    data.applicant = data.applicant.trim()
    const id = saved && Object.keys(data).every(k => saved[k] === data[k]) ? saved.id : crypto.randomUUID()
    review(api, name, {...data,id,kind:api?'api':'promotion'})
  }
}
function review(api, name, data) {
  openView(`<h2 id="title">核对申请信息</h2><output></output><p></p><p></p>
    <div role="alert"></div><div class="actions"><button class="secondary" id="edit">返回修改</button>
    <button class="btn" id="send">提交申请</button></div>`)
  pane.querySelector('output').textContent = name + ' · ' + data.channel
  const lines = pane.querySelectorAll('p')
  lines[0].textContent = data.intro
  lines[1].textContent = data.applicant + ' · ' + data.email
  const edit = pane.querySelector('#edit'), send = pane.querySelector('#send')
  edit.onclick = () => applyFor(api, data)
  send.onclick = async () => {
    if (send.disabled) return
    send.disabled = edit.disabled = true
    send.textContent = '正在提交…'
    try {
      const response = await fetch('/api/partner-application', {
        method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)
      })
      if (!response.ok || !(await response.json()).ok) throw Error()
      if (send.isConnected && box.open) openView('<h2 id="title">申请已提交</h2><p>申请已提交给店主。'+(api?'请留意联系邮箱。':'审核通过后，代理账号和初始密码会发到你的联系邮箱。')+'</p><button class="btn" data-action="close">完成</button>')
    } catch {
      if (!send.isConnected) return
      send.disabled = edit.disabled = false
      send.textContent = '重新提交'
      pane.querySelector('[role=alert]').textContent = '暂未确认提交成功，请检查资料或稍后重试。'
    }
  }
}
function estimate(api){
if(!api){
  openView(`<h2 id="title">合伙人佣金试算</h2><p>输入一笔有效推广商品订单的金额和采购成本，比较三档分成。</p>
    <label>商品实收（元）<input type="number" min="0" max="999999" step=".01" value="8"></label>
    <label>采购成本（元）<input type="number" min="0" max="999999" step=".01" value="3"></label>
    <output aria-live="polite"></output><small>仅作示例，实际分成以订单核算为准。毛利为零或负数时不产生佣金。</small>`)
  const inputs = [...pane.querySelectorAll('input')]
  function compare(){
    const result = pane.querySelector('output')
    if(inputs.some(input=>!input.value||!input.validity.valid)){
      result.textContent='请填写有效金额'
      return
    }
    const [sale,cost] = inputs.map(input=>Math.round(input.valueAsNumber*100))
    result.replaceChildren()
    for(const [name,rate] of [['标准',40],['高级',60],['旗舰',80]]){
      const line = document.createElement('div')
      line.textContent = name+' '+rate+'%　¥'+(Math.round(Math.max(0,sale-cost)*rate/100)/100).toFixed(2)
      result.append(line)
    }
  }
  inputs.forEach(input=>input.oninput=compare)
  compare()
  return
}
openView('<h2 id="title">单件差价试算</h2><p>示例数字可修改，不代表实际合作报价。</p><label>你的售价（元）<input type="number" min="0" max="999999" step=".01" value="100"></label><label>供货价（元）<input type="number" step=".01" min="0" max="999999" value="80"></label><output aria-live="polite"></output><small>售价 − 供货价，未扣支付手续费和售后成本。</small><button class="btn" data-action="applyFor" data-api="'+api+'">申请 API 接入 →</button>')
const fields=[...pane.querySelectorAll("input")]
function recalc(){
const [a,b]=fields.map(f=>Math.round(f.valueAsNumber*100))
pane.querySelector("output").textContent=fields.some(f=>!f.value||!f.validity.valid)?'请填写有效金额或比例':'单件差价 ¥ '+((a-b)/100).toFixed(2)
}
fields.forEach(f=>f.oninput=recalc);recalc()
}

if(matchMedia('(hover:hover)').matches)document.addEventListener('pointermove',event=>{
const el=event.target.closest('.partner-entry,.muse-orders-link,.muse-offer,.muse-announcement-cta,.muse-primary,.btn')
if(el){const box=(el.querySelector('.muse-buy-action')||el).getBoundingClientRect();el.style.setProperty('--hot',Math.min(100,Math.max(0,(event.clientX-box.x)*100/box.width))+'%')}
})
