for (const choice of document.querySelectorAll("[data-tier]")) {
  choice.addEventListener("click", () => {
    const tier = choice.closest(".tier");
    const price = Number(choice.dataset.price);
    box.classList.remove("api");
    openView(`<h2 id="title"></h2><p class="plan-summary"></p>
      <form>
        <label>开通邮箱<input type="email" name="email" maxlength="254" required autocomplete="email" placeholder="用于登录和接收激活邮件"></label>
        <label class="membership-terms"><input type="checkbox" required>我已核对邮箱和档位，知悉本次为永久开通，仅按有效推广商品订单的实际正毛利分成，不保证收益。自购、退款和合伙人开通订单不计佣金。</label>
        <button class="btn" type="submit">支付宝支付 ¥${(price/100).toFixed(2)}</button>
        <p role="alert"></p>
      </form>`);
    pane.querySelector("h2").textContent = tier.querySelector("h2").textContent;
    pane.querySelector(".plan-summary").textContent = tier.querySelector("p").textContent + " · 仅限首次开通，付款后请查收激活邮件。";
    const form = pane.querySelector("form");
    const button = form.querySelector("button");
    const feedback = form.querySelector("[role=alert]");
    const email = form.elements.email;
    let requestId, submittedEmail;
    form.onsubmit = async event => {
      event.preventDefault();
      if (button.disabled) return;
      const target = email.value.trim().toLowerCase();
      if (target !== submittedEmail) requestId = crypto.randomUUID();
      submittedEmail = target;
      button.disabled = email.disabled = true;
      feedback.textContent = "";
      try {
        const response = await fetch("/api/orders", {
          method:"POST", headers:{"Content-Type":"application/json"}, signal:AbortSignal.timeout(30000),
          body:JSON.stringify({requestId,product:"partner",planId:choice.dataset.tier,
            expectedUnitPriceCents:price,email:target,method:"alipay",acceptedTerms:true,quantity:1}),
        });
        const order = await response.json();
        if (!response.ok) {
          feedback.textContent = order.message || "暂时无法下单，请稍后重试。";
          return;
        }
        if (!order.id || !order.token || order.product !== "partner" || order.amountCents !== price || !order.vibePay)
          throw Error("order");
        location.assign("/#order="+encodeURIComponent(order.id)+"&token="+encodeURIComponent(order.token));
      } catch {
        feedback.textContent = "未能确认订单，请重试或在商店查单，切勿重复付款。";
      } finally {
        button.disabled = email.disabled = false;
      }
    };
  });
}
