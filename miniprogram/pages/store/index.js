const BASE = 'https://api.musetoken.store';
const products = {
  muse: [{ id:'account', title:'Muse 新号 + 10亿 Token', price:8, detail:'最多邀请 3 人，最高 30 亿 Token。7 天内封号可免费换号，请在 8 小时内首次登录验证。' }, {id:'museOld',title:'Muse 超稳老号 + 10亿 Token',price:12,detail:'已过风控期，零封号记录，封号可补。最多邀请 30 人，最高 300 亿 Token，充值卡另购。'}],
  token: [{id:'300',title:'300亿 Token',price:39.9},{id:'10',title:'10亿 Token',price:1.5,detail:'最稳手搓'}],
  gpt: [{id:'vietnamPlus30',title:'GPT Plus 独享成品号 · 1 个月全程质保',price:90,detail:'独享账号，已开通 1 个月 Plus。'},{id:'philippinesTopup',title:'GPT Plus 代充',price:128,detail:'自助充值卡密。'}]
};
const labels={pending:'待付款',reported:'待核实到账',processing:'已收款，处理中',complete:'已完成',expired:'已超时'};
function api(path,data) { return new Promise((resolve,reject)=>wx.request({url:BASE+'/api/'+path,method:data?'POST':'GET',data,header:{'Content-Type':'application/json'},timeout:15000,success:r=>r.statusCode>=200&&r.statusCode<300?resolve(r.data):reject(new Error(r.data?.message||'请求失败')),fail:()=>reject(new Error('无法连接商店，请检查网络和小程序合法域名设置。'))})); }
async function uuid(){ const c=await new Promise((resolve,reject)=>wx.getRandomValues({length:16,success:r=>resolve(r.randomValues),fail:()=>reject(new Error('无法安全生成订单编号，请重试。'))})); const b=Array.from(new Uint8Array(c)); b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128; const h=b.map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`; }
Page({
 data:{category:'muse',plans:products.muse,selected:0,quantity:1,quantities:[1,2,3,4,5,6,7,8,9,10],total:'8.00',email:'',inviteCode:'',method:'wechat',accepted:false,busy:false,error:'',order:null,history:[],stock:{}},
 onLoad(){this.setData({history:wx.getStorageSync('store-orders')||[]});this.getStock();},
 async getStock(){try{let x=await api('availability');this.setData({stock:x.stock||{}})}catch(_){}},
 group(e){const group=e.currentTarget.dataset.group;const category=group==='gpt'?'gpt':(this.data.category==='token'?'token':'muse');this.requestId='';this.setData({category,plans:products[category],selected:0,quantity:1,total:products[category][0].price.toFixed(2),accepted:false,error:''});},
 category(e){const category=e.currentTarget.dataset.category;this.requestId='';this.setData({category,plans:products[category],selected:0,quantity:1,total:products[category][0].price.toFixed(2),accepted:false,error:''});},
 select(e){const selected=Number(e.currentTarget.dataset.index);this.requestId='';this.setData({selected,total:(this.data.plans[selected].price*this.data.quantity).toFixed(2),error:''});},
 quantity(e){const quantity=Number(e.detail.value)+1;this.requestId='';this.setData({quantity,total:(this.data.plans[this.data.selected].price*quantity).toFixed(2)});},
 input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
 method(e){this.setData({method:e.currentTarget.dataset.value});},
 agree(e){this.setData({accepted:e.detail.value.includes('yes')});},
 async create(){if(this.data.busy)return;const {category,plans,selected,quantity,email,inviteCode,method,accepted,stock}=this.data;const plan=plans[selected];if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return this.setData({error:'请输入有效的收件邮箱。'});if(category==='token'&&!inviteCode.trim())return this.setData({error:'请填写账号邀请码。'});if(!accepted)return this.setData({error:'请先阅读并同意购买须知。'});if(plan.id==='museOld'&&stock.museOld!==true)return this.setData({error:'老号暂无可用库存'});if(stock[plan.id==='account'?'museAccount':plan.id]===false)return this.setData({error:'商品暂时缺货，请选择其他商品。'});this.setData({busy:true,error:''});try{this.requestId ||= await uuid();const order=await api('orders',{requestId:this.requestId,product:category==='token'?'muse-token':category,planId:plan.id==='account'?'warranty':plan.id,email:email.trim(),inviteCode:inviteCode.trim(),method,quantity,acceptedTerms:true});this.requestId='';this.save(order);this.setData({order});}catch(e){this.setData({error:e.message});}finally{this.setData({busy:false});}},
 save(order){order.statusLabel=labels[order.status]||order.status;const history=[order,...this.data.history.filter(o=>o.id!==order.id)].slice(0,20);wx.setStorageSync('store-orders',history);this.setData({history});},
 back(){this.setData({order:null,error:''});},
 copyCode(){wx.setClipboardData({data:this.data.order.code});},
 qr(){const order=this.data.order;wx.previewImage({urls:[BASE+order.qrImageUrl]});},
 async refresh(){const o=this.data.order;if(!o||this.data.busy)return;this.setData({busy:true,error:''});try{const n=await api('orders/lookup',{id:o.id,token:o.token});this.save(n);this.setData({order:n});}catch(e){this.setData({error:e.message})}finally{this.setData({busy:false})}},
 async report(){const o=this.data.order;if(!o||this.data.busy)return;const ok=await new Promise(resolve=>wx.showModal({title:'确认付款',content:'请确认已付款，且付款备注已填写订单码。店主核实到账后处理订单。',success:r=>resolve(r.confirm),fail:()=>resolve(false)}));if(!ok)return;this.setData({busy:true,error:''});try{const n=await api('orders/report',{id:o.id,token:o.token,remarkConfirmed:true});this.save(n);this.setData({order:n});}catch(e){this.setData({error:e.message})}finally{this.setData({busy:false})}},
 openHistory(e){this.setData({order:this.data.history[Number(e.currentTarget.dataset.index)],error:''});this.refresh();},
 onPullDownRefresh(){(this.data.order?this.refresh():this.getStock()).finally(()=>wx.stopPullDownRefresh());}
});
