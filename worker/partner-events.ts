import type { DurableObjectNamespace, DurableObjectState, WebSocket as WorkerSocket } from "@cloudflare/workers-types";

declare const WebSocketPair: new () => {0: WorkerSocket; 1: WorkerSocket};
type Context = {waitUntil(task: Promise<unknown>): void};
type Binding = {PARTNER_EVENTS?: DurableObjectNamespace};
type Event = "created" | "activated" | "upgraded" | "reservation" | "review" | "mail" | "mailFailed" | "processing" | "onboarding";

// Only the Worker can publish. Never forward client-supplied bodies, credentials or order details.
export function publishPartner(env: Binding, event: Event, ctx?: Context) {
  const ns=env.PARTNER_EVENTS;
  if (!ns) return;
  const task=ns.get(ns.idFromName("owner")).fetch("https://internal/event",{method:"POST",body:event})
    .then(response=>{if(!response.ok) throw Error();})
    .catch(()=>console.error("partner_event_failed"));
  if (ctx) ctx.waitUntil(task);
  else return task;
}

export function connectOwner(ns: DurableObjectNamespace) {
  return ns.get(ns.idFromName("owner")).fetch("https://internal/subscribe",{headers:{Upgrade:"websocket"}});
}

export class PartnerEvents {
  constructor(private readonly state: DurableObjectState) {}
  async fetch(request: Request) {
    if (request.method==="POST") {
      const event=await request.text();
      for (const socket of this.state.getWebSockets()) {
        try {
          if (Date.now()>=socket.deserializeAttachment()) socket.close(1000,"renew");
          else socket.send(event);
        } catch { /* A disconnected tab must not delay the other clients. */ }
      }
      return new Response(null,{status:204});
    }
    if (request.headers.get("Upgrade")!=="websocket") return new Response(null,{status:400});
    const {0:client,1:server}=new WebSocketPair();
    this.state.acceptWebSocket(server);
    server.serializeAttachment(Date.now()+300000);
    return new Response(null,{status:101,webSocket:client} as ResponseInit);
  }
  webSocketMessage(socket: WorkerSocket) { socket.close(1008,"read only"); }
  webSocketClose(socket: WorkerSocket) { socket.close(1000); }
}
