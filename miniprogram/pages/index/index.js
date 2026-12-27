const BASE = 'https://api.musetoken.store/api/admin/';
const labels = { pending: '待付款', reported: '待核实到账', processing: '待交付', complete: '已完成', expired: '已超时' };
let session = '';
function request(path, data) {
  return new Promise((resolve, reject) => wx.request({ url: BASE + path, method: data === undefined ? 'GET' : 'POST', data, timeout: ['supplier-preview', 'supplier-deliver', 'contact-buyer', 'send-delivery'].includes(path) ? 90000 : data === undefined ? 20000 : 45000, header: { 'content-type': 'application/json', ...(session ? { Authorization: 'Bearer ' + session } : {}) }, success: res => { if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data); else reject(new Error(res.data?.message || `请求失败（${res.statusCode}）`)); }, fail: err => { const detail = String(err.errMsg || ''); const message = path === 'contact-buyer' ? '发送结果未确认，请先检查发件箱，勿重复发送。' : ['update', 'confirm-external-delivery', 'send-delivery'].includes(path) ? '操作结果未确认，请刷新核实订单，勿重复提交。' : path === 'supplier-deliver' ? '连接中断，发货结果尚未确认。请先检查订单和采购记录，避免重复采购。' : /domain|域名/i.test(detail) ? '接口域名尚未通过微信校验。请检查小程序服务器域名设置或使用真机调试。' : '暂时无法连接工作台。请检查手机网络及小程序的服务器域名设置。'; reject(new Error(message)); } }));
}
function modal(title, content) { return new Promise(resolve => wx.showModal({ title, content, success: res => resolve(res.confirm), fail: () => resolve(false) })); }
Page({
  data: { loggedIn: false, factor:'', factors:false, modeReady: false, sms: false, phone: '', code: '', cooldown: 0, password: '', showPassword: false, busy: false, orders: [], summary: {}, message: '', sound: false, filter: '', history: null, contactId: '', contactText: '' },
  onLoad() { this.loadMode(); this.audio = wx.createInnerAudioContext(); this.audio.src = '/assets/new-order.mp3'; this.audio.onError(() => this.setData({ message: '提醒声音播放失败，请检查手机音量。' })); },
  onShow() { if (session) { this.refresh(); this.startTimer(); } },
  onHide() { this.stopTimer(); },
  onUnload() { this.closed = true; clearTimeout(this.modeTimer); clearInterval(this.codeTimer); this.stopTimer(); this.audio?.destroy(); session = ''; },
  onPullDownRefresh() { this.refresh().finally(() => wx.stopPullDownRefresh()); },
  startTimer() { this.stopTimer(); this.timer = setInterval(() => this.refresh(), 10000); },
  stopTimer() { if (this.timer) clearInterval(this.timer); this.timer = null; },
  async loadMode() {
    try {
      const { sms, factors } = await request('login-mode');
      if (typeof sms !== 'boolean') throw new Error();
      if (!this.closed) this.setData({ sms, factors:!!factors, modeReady: true, message: '' });
    } catch {
      if (this.closed) return;
      this.setData({ message: '正在重新连接工作台' });
      this.modeTimer = setTimeout(() => this.loadMode(), 3000);
    }
  },
  phoneInput(e) { this.setData({ phone: e.detail.value, message: '' }); },
  codeInput(e) { this.setData({ code: e.detail.value, message: '' }); },
  async sendCode() {
    if (this.data.busy || this.data.cooldown || !this.data.phone) return;
    this.setData({ busy: true, message: '' });
    try {
      await request('login-code', { phone: this.data.phone });
      if (this.closed) return;
      this.setData({ cooldown: 60 });
      this.codeTimer = setInterval(() => {
        this.setData({ cooldown: this.data.cooldown - 1 });
        if (!this.data.cooldown) clearInterval(this.codeTimer);
      }, 1000);
    } catch (e) { this.setData({ message: e.message }); }
    finally { if (!this.closed) this.setData({ busy: false }); }
  },
  factorInput(e) { this.setData({factor:e.detail.value.trim()}); },
  passwordInput(e) { this.setData({ password: e.detail.value, message: '' }); },
  togglePassword() { this.setData({ showPassword: !this.data.showPassword }); },
  async login() { if (this.data.busy || !this.data.modeReady || (this.data.sms ? !this.data.phone || !this.data.code : !this.data.password)) return; this.setData({ busy: true, message: '' }); try { const result = await request('mini-login', this.data.sms ? { phone: this.data.phone, code: this.data.code, factor:this.data.factor } : { password: this.data.password }); session = result.session; this.known = null; this.setData({ loggedIn: true, factor:'', phone: '', code: '', password: '' }); await this.refresh(); this.startTimer(); } catch (e) { this.setData({ message: e.message }); } finally { this.setData({ busy: false }); } },
  async logout() { try { await request('logout', {}); } catch { /* Clear the local session even if offline. */ } session = ''; this.stopTimer(); this.known = null; this.setData({ loggedIn: false, orders: [], summary: {}, history: null, message: '' }); },
  enableSound() { this.setData({ sound: true, message: '声音提醒已开启；小程序在前台时生效。' }); this.audio.stop(); this.audio.play(); },
  async refresh() { if (!session || this.loading) return; this.loading = true; try { const data = await request('orders?page=0'); const current = {}; let fresh = false; data.orders.forEach(o => { current[o.id] = o.status; if (this.known && (!this.known[o.id] || (o.status === 'reported' && this.known[o.id] !== 'reported'))) fresh = true; }); this.known = current; if (fresh && this.data.sound) { this.audio.stop(); this.audio.play(); } const orders = data.orders.map(o => ({ ...o, statusLabel: labels[o.status] || o.status, amount: (o.amountCents / 100).toFixed(2), date: new Date(o.createdAt).toLocaleString() })); this.setData({ orders, summary: data.summary, message: fresh ? '有新订单或新的付款反馈，请核实。' : '' }); } catch (e) { if (e.message === '请登录工作台') { session = ''; this.stopTimer(); this.setData({ loggedIn: false }); } this.setData({ message: e.message }); } finally { this.loading = false; } },
  setFilter(e) { this.setData({ filter: e.currentTarget.dataset.value }); },
  async confirmPaid(e) { const o = this.data.orders.find(x => x.id === e.currentTarget.dataset.id); if (!o || this.data.busy || !await modal('核实收款', `请先核对到账记录：订单 ${o.code}，金额 ¥${o.amount}。确认已收到款项？`)) return; await this.action('update', { id: o.id, action: 'confirm' }, '已确认收款'); },
  async deliver(e) {
    const order = this.data.orders.find(item => item.id === e.currentTarget.dataset.id);
    if (!order || this.data.busy) return;
    this.setData({ busy: true });
    try {
      const quote = order.supplierState ? null : await request('supplier-preview', { id: order.id });
      const detail = !quote ? '继续查询或发送已经采购的卡密。' : quote.inventory
        ? `已导入库存：${quote.supplierName}。`
        : `货源：${quote.supplierName}。采购价：${quote.usd ? '$' + quote.usd : '¥' + quote.total.toFixed(2)}${quote.quantity > 1 ? '，共 ' + quote.quantity + ' 件' : ''}。`;
      if (!await modal('确认发货', `${detail}确认已核实收款并向 ${order.target} 发货 ${order.quantity || 1} 份？`)) return;
      const payload = { id: order.id };
      if (quote) {
        payload.expectedGoodsNo = quote.goodsNo;
        if (quote.inventory) payload.expectedInventory = true;
        else {
          payload.expectedCents = Math.round(quote.total * 100);
          if (quote.micros) {
            payload.expectedMicros = quote.micros;
            payload.expectedVariantId = quote.variantId;
          }
        }
      }
      await request('supplier-deliver', payload);
      wx.showToast({ title: '发货邮件已提交发送', icon: 'none' });
      await this.refresh();
    } catch (error) {
      await modal('操作未确认', error.message);
      await this.refresh();
    } finally { this.setData({ busy: false }); }
  },
  async completeToken(e) { const o = this.data.orders.find(x => x.id === e.currentTarget.dataset.id); if (!o || this.data.busy || !await modal('完成充值', `请确认已为邀请码 ${o.target} 完成充值。`)) return; await this.action('update', { id: o.id, action: 'complete', checked: true }, '订单已完成'); },
  async action(path, payload, success) { this.setData({ busy: true }); try { await request(path, payload); wx.showToast({ title: success, icon: 'none' }); await this.refresh(); return true; } catch (e) { await modal('操作未确认', e.message); await this.refresh(); return false; } finally { this.setData({ busy: false }); } },
  async history(e) { try { const data = await request('delivery-history?orderId=' + encodeURIComponent(e.currentTarget.dataset.id)); const content = data.history.map(x => (x.state === 'sent' ? '已发送' : '发送结果待核查') + '\n' + x.text).join('\n\n────\n\n') || (data.legacy ? '历史卡密及说明（非完整邮件）：\n' + data.legacy.card + '\n\n' + (data.legacy.instruction || '') : '暂无可查看的发货内容。'); this.setData({ history: content }); } catch (e) { wx.showToast({ title: e.message, icon: 'none' }); } },
  closeHistory() { this.setData({ history: null }); },
  openManual(e) {
    const order = this.data.orders.find(item => item.id === e.currentTarget.dataset.id);
    if (!order || this.data.busy) return;
    const recipient = order.product === 'muse-token' ? order.contactEmail : order.target;
    this.setData({ contactId: order.id, contactText: '', manualRecipient: recipient });
  },
  async sendManual() {
    if (this.data.busy || !this.data.contactText.trim()) return;
    const {contactId,contactText,manualRecipient} = this.data;
    if (!await modal('手动发货', '确认发给 ' + manualRecipient + ' 并标记已交付？')) return;
    if (this.data.busy || this.data.contactId !== contactId) return;
    const ok = await this.action('send-delivery', {id:contactId,card:contactText,freeText:true,includeTutorial:false}, '已交付');
    if (ok) this.closeContact();
  },
  openContact(e) { this.setData({ manualRecipient: '', contactId: e.currentTarget.dataset.id, contactText: '' }); },
  contactInput(e) { this.setData({ contactText: e.detail.value }); },
  closeContact() { this.setData({ manualRecipient: '', contactId: '', contactText: '' }); },
  async sendContact() { if (!this.data.contactText.trim() || this.data.busy || !await modal('发送邮件', '确认向该订单客户发送这条消息？')) return; if (await this.action('contact-buyer', { id: this.data.contactId, message: this.data.contactText }, '邮件已提交发送')) this.closeContact(); },
});
