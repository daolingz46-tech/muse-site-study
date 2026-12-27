try{let v=sessionStorage.getItem("portal");if(v){sessionStorage.removeItem("portal");document.documentElement.style.setProperty("--origin",v)}}catch{}

for(let i=0;i<68;i++){
const t=i/67
ribbon.insertAdjacentHTML("beforeend",'<path opacity=".65" stroke-width=".85" d="M-10 '+(280+t*75)+' C350 '+(-250+t*465)+' 390 '+(570-t*490)+' 640 '+(90-t*140)+' S810 160 900 0"/>')
}
if(matchMedia('(hover:hover)').matches)document.addEventListener('pointermove',event=>{
const el=event.target.closest('.partner-entry,.muse-orders-link,.muse-offer,.muse-announcement-cta,.muse-primary,.btn')
if(el){const box=(el.querySelector('.muse-buy-action')||el).getBoundingClientRect();el.style.setProperty('--hot',Math.min(100,Math.max(0,(event.clientX-box.x)*100/box.width))+'%')}
})
