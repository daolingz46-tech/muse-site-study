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
  switch (button.dataset.action) {
    case 'applyFor': applyFor(api); break
    case 'review': review(api); break
    case 'estimate': estimate(api); break
    case 'close': box.close(); break
  }
})
function openView(content){
pane.innerHTML=content
if(!box.open)box.showModal()
else box.querySelector('.close').focus()
}
function applyFor(api){
const name=api?'API 接入':'推广合作'
openView('<h2 id="title">申请'+name+'</h2><p>'+(api?'正式申请时请准备店铺网址和技术联系人邮箱。':'正式申请时请准备推广渠道介绍和联系邮箱。')+'</p><label>'+(api?'店铺类型<select><option>独立网站</option><option>移动应用</option><option>正在搭建</option>':'推广渠道<select><option>社群</option><option>内容平台</option><option>个人网站</option>')+'</select></label><label>联系邮箱<input readonly value="demo@example.com"></label><button class="btn" data-action="review" data-api="'+api+'">核对申请信息 →</button>')
}
function review(api){
const channel=pane.querySelector('select'),index=channel.selectedIndex
openView('<h2 id="title">核对申请信息</h2><outPut>'+(api?'API 接入':'推广合作')+' · '+channel.value+'</output><p>demo@example.com</p><p>正式开放后，审核结果将发送至联系邮箱。当前没有提交申请。</p><div class="actions"><button class="secondary" style="margin-top:20px" id="edit">返回修改</button><button class="btn" data-action="close">结束演示</button></div>')
pane.querySelector('#edit').onclick=()=>{applyFor(api);pane.querySelector('select').selectedIndex=index}
}
function estimate(api){
openView('<h2 id="title">'+(api?'单件差价':'单笔佣金')+'试算</h2><p>示例数字可修改，不代表实际合作报价。</p><label>'+(api?'你的售价':'有效订单金额')+'（元）<input type="number" min="0" max="999999" step=".01" value="100"></label><label>'+(api?'供货价（元）':'佣金比例（%）')+'<input type="number" step=".01" min="0" max="'+(api?999999:100)+'" value="'+(api?80:5)+'"></label><output aria-live="polite"></output><small>'+(api?'售价 − 供货价，未扣支付手续费和售后成本。':'有效订单金额 × 佣金比例。')+'</small><button class="btn" data-action="applyFor" data-api="'+api+'">'+(api?'申请 API 接入':'申请推广合作')+' →</button>')
const fields=[...pane.querySelectorAll("input")]
function recalc(){
const [a,b]=fields.map(f=>Math.round(f.valueAsNumber*100))
pane.querySelector("output").textContent=fields.some(f=>!f.value||!f.validity.valid)?'请填写有效金额或比例':(api?'单件差价 ':'预计佣金 ')+'¥ '+((api?a-b:Math.round(a*b/10000))/100).toFixed(2)
}
fields.forEach(f=>f.oninput=recalc);recalc()
}

if(matchMedia('(hover:hover)').matches)document.addEventListener('pointermove',event=>{
const el=event.target.closest('.partner-entry,.muse-orders-link,.muse-offer,.muse-announcement-cta,.muse-primary,.btn')
if(el){const box=(el.querySelector('.muse-buy-action')||el).getBoundingClientRect();el.style.setProperty('--hot',Math.min(100,Math.max(0,(event.clientX-box.x)*100/box.width))+'%')}
})
