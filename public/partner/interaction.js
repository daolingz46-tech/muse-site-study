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

    case 'estimate': estimate(api); break
    case 'close': box.close(); break
  }
})
function openView(content){
pane.innerHTML=content
if(!box.open)box.showModal()
else box.querySelector('.close').focus()
}
function estimate(api){

  openView(`<h2 id="title">${api?"API 分成试算":"合伙人佣金试算"}</h2><p>输入一笔有效订单的实收金额和订单成本，比较三档分成。</p>
    <label>商品实收（元）<input type="number" min="0" max="999999" step=".01" value="8"></label>
    <label>订单成本（元）<input type="number" min="0" max="999999" step=".01" value="3"></label>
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
    for(const [name,baseRate] of [['标准',40],['高级',60],['旗舰',80]]){
      const rate = baseRate+(api?5:0)
      const line = document.createElement('div')
      line.textContent = name+' '+rate+'%　¥'+(Math.round(Math.max(0,sale-cost)*rate/100)/100).toFixed(2)
      result.append(line)
    }
  }
  inputs.forEach(input=>input.oninput=compare)
  compare()
}

if(matchMedia('(hover:hover)').matches)document.addEventListener('pointermove',event=>{
const el=event.target.closest('.partner-entry,.muse-orders-link,.muse-offer,.muse-announcement-cta,.muse-primary,.btn')
if(el){const box=(el.querySelector('.muse-buy-action')||el).getBoundingClientRect();el.style.setProperty('--hot',Math.min(100,Math.max(0,(event.clientX-box.x)*100/box.width))+'%')}
})
