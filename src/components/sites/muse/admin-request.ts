export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function adminRequest(url: string, path: string, input?: unknown, timeoutMs?: number) {
  const read = input === undefined;
  const orders = read && /^orders(?:\?|$)/.test(path);
  const slow = ["contact-buyer", "send-delivery", "supplier-deliver", "supplier-preview"].includes(path);
  const wait = timeoutMs ?? (slow ? 90000 : read ? 15000 : 45000);
  const uncertain = path === "contact-buyer" ? "发送结果未确认，请先查看发件箱和订单记录，勿重复发送。"
    : "操作结果未确认，请先刷新核对记录，勿重复提交。";
  const body = read ? undefined : JSON.stringify(input);
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), wait);
    try {
      const response = await fetch(url, {
        method: read ? "GET" : "POST", body, credentials: "include", cache: "no-store",
        headers: read ? {} : { "Content-Type": "application/json" }, signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new ApiError(response.status, data?.message || ("工作台请求异常 (" + response.status + ") " + (read ? "请稍后重试" : uncertain)));
      }
      if (data && typeof data === "object" && (!orders || Array.isArray(data.orders))) return data;
      throw new ApiError(502, read ? "工作台响应不完整，请重新连接" : uncertain);
    } catch (error) {
      const transient = !(error instanceof ApiError) || [408, 500, 502, 503, 504, 520, 522, 524].includes(error.status);
      if (!orders || attempt || !transient) {
        if (error instanceof ApiError) throw error;
        const reason = controller.signal.aborted ? "请求超时" : "网络连接中断";
        throw new ApiError(0, reason + "，" + (read || path === "login" || path === "login-code" ? "请检查网络后重试。" : uncertain));
      }
    } finally {
      clearTimeout(timer);
    }
    await new Promise(resolve => setTimeout(resolve, 600));
  }
}
