export const agentLoginUrl = "https://musetoken.store/agent/";

export function partnerInstructions(sms:boolean) {
  return sms
    ? "首次登录请选择「账号密码」，输入下方代理编号和初始密码。进入后按提示验证并绑定本人中国大陆手机号，以后可用短信验证码登录。若无法绑定，请联系店主协助。"
    : "请使用下方代理编号和初始密码登录。若暂时无法绑定手机号，请保管好账号和密码，联系店主协助。";
}
