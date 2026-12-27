export function partnerInstructions(sms:boolean) {
  return "将向申请邮箱发送一次性激活链接，24 小时内有效。可直接用邮箱验证码登录，也可添加通行密钥"+(sms?"或绑定手机号":"")+"。";
}
