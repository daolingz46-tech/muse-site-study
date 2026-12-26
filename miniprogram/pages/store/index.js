const BASE = 'https://api.musetoken.store';
const products = {
  muse: [{ id:'account', title:'Muse 新号 + 10亿 Token', price:8, detail:'最多邀请 3 人，最高 30 亿 Token。7 天内封号可免费换号，请在 8 小时内首次登录验证。' }, {id:'museOld',title:'Muse 超稳老号 + 10亿 Token',price:12,detail:'已过风控期，零封号记录，封号可补。最多邀请 30 人，最高 300 亿 Token，充值卡另购。'}],
  token: [{id:'300',title:'300亿 Token',price:39.9},{id:'10',title:'10亿 Token',price:1.5,detail:'最稳手搓'}],
  gpt: [{id:'vietnamPlus30',title:'GPT Plus 独享成品号 · 1 个月全程质保',price:90,detail:'独享账号，已开通 1 个月 Plus。'},{id:'philippinesTopup',title:'GPT Plus 代充',price:128,detail:'自助充值卡密。'}]
};
const labels={pending:'待付款',reported:'待核实到账',processing:'已收款，处理中',complete:'已完成',expired:'已超时'};
function api(path,data) { return new Promise((resolve,reject)=>wx.request({url:BASE+'/api/'+path,method:data?'POST':'GET',data,header:{'Content-Type':'application/json'},timeout:15000,success:r=>r.statusCode>=200&&r.statusCode<300?resolve(r.data):reject(new Error(r.data?.message||'请求失败')),fail:()=>reject(new Error('无法连接商店，请检查网络和小程序合法域名设置。'))})); }
async function uuid(){ const c=await new Promise((resolve,reject)=>wx.getRandomValues({length:16,success:r=>resolve(r.randomValues),fail:()=>reject(new Error('无法安全生成订单编号，请重试。'))})); const b=Array.from(new Uint8Array(c)); b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128; const h=b.map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`; }
function money(cents) { return (cents / 100).toFixed(2); }

function plansFor(category, catalog) {
  return products[category].map(plan => {
    const key = category === 'token' ? 'token:' + plan.title : plan.id === 'account' ? 'museWarranty' : plan.id;
    const offer = catalog.promotions?.[key];
    const cents = (offer?.endsAt > Date.now() ? offer.priceCents : null)
      ?? catalog.prices?.[key] ?? Math.round(plan.price * 100);
    return { ...plan, price: money(cents), cents, hold: catalog.holds?.[key] || '' };
  });
}

function displayOrder(raw) {
  const fee = raw.feeCents ?? 0;
  if (!Number.isSafeInteger(raw.amountCents) || raw.amountCents <= 0 ||
      !Number.isInteger(fee) || fee < 0 || fee > 9) {
    throw new Error('订单金额异常，请刷新订单。');
  }
  const status = raw.status === 'pending' && !(raw.expiresAt > Date.now()) ? 'expired' : raw.status;
  return { ...raw, status, statusLabel: labels[status] || status, total: money(raw.amountCents + fee),
    subtotal: money(raw.amountCents), tail: money(fee) };
}

Page({
  data: { category: 'muse', plans: plansFor('muse', {}), selected: 0, quantity: 1,
    quantities: [1,2,3,4,5,6,7,8,9,10], total: '8.00', email: '', inviteCode: '',
    method: 'wechat', accepted: false, busy: false, error: '', order: null, history: [], stock: {} },
  onLoad() {
    this.setData({ history: wx.getStorageSync('store-orders') || [] });
    this.getStock();
  },
  admin() { wx.navigateTo({ url: '/pages/index/index' }); },
  async getStock() {
    const version = this.catalogVersion = (this.catalogVersion || 0) + 1;
    await Promise.all([
      api('availability?category=muse').then(data => {
        if (version === this.catalogVersion) this.setData({ stock: data.stock || {} });
      }).catch(() => {}),
      api('catalog/custom').then(data => {
        if (version !== this.catalogVersion) return;
        this.catalog = data;
        this.updatePlans(this.data.category, this.data.selected, this.data.quantity);
      }).catch(() => {
        if (version === this.catalogVersion) this.setData({error:'价格同步失败，请下拉刷新后核对价格。'});
      })
    ]);
  },
  updatePlans(category, selected, quantity) {
    const plans = plansFor(category, this.catalog || {});
    const total = money(plans[selected].cents * quantity);
    const reset = category !== this.data.category || selected !== this.data.selected || total !== this.data.total;
    this.setData({category, plans, selected, quantity, total, ...(reset ? { accepted: false } : {})});
  },
  group(e) {
    const category = e.currentTarget.dataset.group === 'gpt' ? 'gpt' : this.data.category === 'token' ? 'token' : 'muse';
    this.updatePlans(category, 0, 1);
  },
  category(e) { this.updatePlans(e.currentTarget.dataset.category, 0, 1); },
  select(e) { this.updatePlans(this.data.category, Number(e.currentTarget.dataset.index), this.data.quantity); },
  quantity(e) { this.updatePlans(this.data.category, this.data.selected, Number(e.detail.value) + 1); },
  input(e) { this.setData({ [e.currentTarget.dataset.field]: e.detail.value }); },
  method(e) { this.setData({ method: e.currentTarget.dataset.value }); },
  agree(e) { this.setData({ accepted: e.detail.value.includes('yes') }); },
  async create() {
    if (this.data.busy || this.data.order) return;
    const {category, plans, selected, quantity, email, inviteCode, method, accepted, stock} = this.data;
    const plan = plans[selected];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return this.setData({error:'请输入有效的收件邮箱。'});
    if (category === 'token' && !inviteCode.trim()) return this.setData({error:'请填写账号邀请码。'});
    if (!accepted) return this.setData({error:'请先阅读并同意购买须知。'});
    if (plan.hold) return this.setData({error:'此商品暂时无法下单。'});
    if (plan.id === 'museOld' && stock.museOld !== true) return this.setData({error:'老号暂无可用库存'});
    const payload = {product:category === 'token' ? 'muse-token' : category,
      planId:plan.id === 'account' ? 'warranty' : plan.id, email:email.trim(),
      inviteCode:category === 'token' ? inviteCode.trim() : '', method, quantity, acceptedTerms:true,
      expectedUnitPriceCents:plan.cents, paymentMode:'exact-cents'};
    this.setData({busy:true, error:''});
    try {
      // A network retry must fetch the existing order; changed details need a fresh key.
      const fingerprint = JSON.stringify(payload);
      if (this.retry?.fingerprint !== fingerprint) this.retry = { fingerprint, id: await uuid() };
      const order = await api('orders', { ...payload, requestId:this.retry.id });
      this.save(order);
      this.retry = null;
    } catch (e) {
      this.setData({error:e.message});
      if (/价格|优惠/.test(e.message)) await this.getStock();
    } finally { this.setData({busy:false}); }
  },
  save(raw) {
    const order = displayOrder(raw);
    // Store only the reference needed for lookup, never delivery text or account contents.
    const history = [order,...this.data.history.filter(o => o.id !== order.id)].slice(0,20)
      .map(({id, token, code, title}) => ({id, token, code, title}));
    this.setData({order, history});
    try { wx.setStorageSync('store-orders',history); }
    catch { this.setData({error:'无法保存订单记录，请记下完整订单号。'}); }
    return order;
  },
  back() { if (!this.data.busy) this.setData({order:null, error:''}); },
  async refresh(pay = false) {
    const o = this.data.order;
    if (!o || this.data.busy) return;
    this.setData({busy:true,error:''});
    try {
      const raw = await api('orders/lookup',{id:o.id, token:o.token});
      if (raw.id !== o.id) throw new Error('请刷新订单。');
      const order = this.save(raw);
      if (pay !== true || order.status !== 'pending') return;
      if (o.total !== order.total || o.method !== order.method || !!o.vibePay !== !!order.vibePay)
        return this.setData({error:'付款信息已更新，请核对后重新打开。'});
      if (order.vibePay) {
        const data = 'https://musetoken.store/#order=' + encodeURIComponent(o.id) + '&token=' + encodeURIComponent(o.token);
        wx.setClipboardData({data,fail:()=>this.setData({error:'复制失败，请重试。'})});
      } else if (['wechat','alipay'].includes(order.method) && order.qrImageUrl === '/api/payment-qr/' + order.method) {
        wx.previewImage({urls:[BASE+order.qrImageUrl]});
      } else throw new Error('收款码暂不可用，请刷新订单。');
    } catch (e) { this.setData({error:e.message}); }
    finally { this.setData({busy:false}); }
  },
  qr() { return this.refresh(true); },
  async report() {
    const o = this.data.order;
    if (!o || this.data.busy || !['pending','expired'].includes(o.status)) return;
    this.setData({busy:true,error:''});
    try {
      const ok = await new Promise(resolve => wx.showModal({title:'确认付款',
        content:'请确认已支付 ¥'+o.total+'。提交后等待系统核实，请勿重复付款。',
        success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
      if (ok) this.save(await api('orders/report',{id:o.id,token:o.token,requestReview:true}));
    } catch(e) { this.setData({error:e.message}); }
    finally { this.setData({busy:false}); }
  },
  openHistory(e) {
    if (this.data.busy) return;
    const {id,token,title,code} = this.data.history[Number(e.currentTarget.dataset.index)];
    this.setData({order:{id,token,title,code,statusLabel:'待刷新'},error:''});
    return this.refresh();
  },
  onPullDownRefresh() {
    (this.data.order ? this.refresh() : this.getStock()).finally(()=>wx.stopPullDownRefresh());
  }
});
