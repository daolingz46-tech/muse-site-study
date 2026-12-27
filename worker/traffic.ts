import type {D1Database} from "@cloudflare/workers-types";
import { classifyTraffic, isReportedSource, trafficId, visitorPattern } from "../src/lib/traffic";

export async function recordTraffic(db:D1Database,input:Record<string,unknown>,now=Date.now()) {
  const id=typeof input.id==="string" ? input.id : "";
  const reported = input.reportedSource;
  if (!trafficId.test(id) || (reported !== undefined && !isReportedSource(reported))) return false;
  const visitorId = typeof input.visitorId === "string" && visitorPattern.test(input.visitorId) ? input.visitorId : null;
  const view = reported === undefined && input.pageView === true ? 1 : 0;
  const v=classifyTraffic(input);
  const referral=typeof input.referralCode==="string" && /^[a-f0-9]{32}$/.test(input.referralCode) ? input.referralCode : "";
  const product=["muse","muse-token","gpt","gmail","mail","gemini","antigravity"].includes(String(input.product)) ? String(input.product) : "muse";
  const statements = [
    db.prepare("INSERT OR IGNORE INTO visits(id,page,source,device,createdAt) VALUES(?,?,?,?,?)").bind(id,v.page,v.channel==="search" ? "search" : v.channel==="social" ? "social" : v.channel==="wechat" ? "wechat" : v.channel==="unknown" ? "direct" : "external",v.device,now),
    db.prepare("INSERT OR IGNORE INTO traffic_visits(id,channel,platform,referrerHost,medium,campaign,content,landingPage,evidence,device,wechat,agentId,createdAt,lastSeenAt,visitorId,pageViews) VALUES(?,?,?,?,?,?,?,?,?,?,?,(SELECT id FROM agents WHERE referralCode=? AND status='active'),?,?,?,?)").bind(id,v.channel,v.platform,v.host,v.medium,v.campaign,v.content,v.page,v.evidence,v.device,v.wechat,referral,now,now,visitorId,typeof input.pageView === "boolean" ? 0 : null),
    db.prepare("UPDATE traffic_visits SET lastSeenAt=?,pageViews=pageViews+? WHERE id=? AND createdAt>=?").bind(now,view,id,now-86400000),
  ];
  if (isReportedSource(reported)) {
    statements.push(db.prepare("INSERT OR IGNORE INTO traffic_source_answers(visitId,source,answeredAt) SELECT id,?,? FROM traffic_visits WHERE id=? AND createdAt>=?").bind(reported,now,id,now-86400000));
  } else {
    statements.push(db.prepare("INSERT OR IGNORE INTO traffic_views(visitId,product) SELECT id,? FROM traffic_visits WHERE id=? AND createdAt>=?").bind(product,id,now-86400000));
  }
  await db.batch(statements);
  if (isReportedSource(reported)) {
    return !!await db.prepare("SELECT visitId FROM traffic_source_answers WHERE visitId=?").bind(id).first();
  }
  return true;
}
export function trafficOrderStatement(db:D1Database,id:string,requestHash:string,input:unknown,now:number) {
  const visitId=typeof input==="string" && trafficId.test(input) ? input : "";
  return db.prepare("INSERT OR IGNORE INTO traffic_orders(orderId,visitId) SELECT o.id,v.id FROM orders o JOIN traffic_visits v ON v.id=? WHERE o.id=? AND o.requestHash=? AND v.lastSeenAt>=? AND v.createdAt>=?").bind(visitId,id,requestHash,now-1800000,now-86400000);
}
export async function trafficReport(db:D1Database,days:number,now=Date.now()) {
  const day = 86400000;
  const since = days === 1 ? Math.floor((now + 8*3600000) / day) * day - 8*3600000 : now - days*day;
  // Aggregate orders once per session before deduplicating browsers. The total
  // includes all channels, including those outside the first 200 rows.
  const metrics = `
    COUNT(*) AS visits, SUM(pageViews) AS pageViews,
    COUNT(*) - COUNT(visitorId) AS unidentified,
    COUNT(DISTINCT visitorId) AS visitors,
    COUNT(DISTINCT CASE WHEN orders > 0 THEN visitorId END) AS orderingVisitors,
    COUNT(DISTINCT CASE WHEN paid > 0 THEN visitorId END) AS payingVisitors,
    SUM(viewed) AS productVisits, SUM(orders) AS orders, SUM(paid) AS paidOrders,
    SUM(paid > 0) AS convertedVisits, SUM(revenue) AS revenueCents`;
  const query = `WITH sessions AS (
    SELECT v.id, v.visitorId, v.pageViews, v.channel, v.platform, v.medium, v.campaign, v.content,
      v.agentId, COALESCE(g.name,'') AS agentName,
      EXISTS(SELECT 1 FROM traffic_views WHERE visitId=v.id) AS viewed,
      COUNT(o.id) AS orders,
      COUNT(*) FILTER (WHERE o.paidAt IS NOT NULL AND o.status IN ('processing','complete')) AS paid,
      SUM(CASE WHEN o.paidAt IS NOT NULL AND o.status IN ('processing','complete') THEN o.amountCents ELSE 0 END) AS revenue
    FROM traffic_visits v LEFT JOIN agents g ON g.id=v.agentId
    LEFT JOIN traffic_orders t ON t.visitId=v.id
    LEFT JOIN business_orders o ON o.id=t.orderId
    WHERE v.createdAt>=? GROUP BY v.id
  ), channels AS (
    SELECT channel,platform,medium,campaign,content,agentName,${metrics}
    FROM sessions GROUP BY channel,platform,medium,campaign,content,agentId ORDER BY visits DESC LIMIT 200
  )
  SELECT NULL AS channel,NULL AS platform,NULL AS medium,NULL AS campaign,NULL AS content,NULL AS agentName,
    ${metrics}, COUNT(DISTINCT CASE WHEN EXISTS (
      SELECT 1 FROM traffic_visits old WHERE old.visitorId=sessions.visitorId AND old.createdAt<?
    ) THEN visitorId END) AS returningVisitors FROM sessions
  UNION ALL SELECT channels.*, NULL FROM channels`;
  const result = await db.prepare(query).bind(since,since).all();
  const [summary, ...rows] = result.results;
  const recent=await db.prepare("SELECT v.platform,v.channel,v.referrerHost,v.landingPage,v.evidence,v.device,v.wechat,v.createdAt,v.campaign,v.content,g.name AS agentName FROM traffic_visits v LEFT JOIN agents g ON g.id=v.agentId WHERE v.createdAt>=? ORDER BY v.createdAt DESC LIMIT 50").bind(since).all();
  const missing=await db.prepare("SELECT COUNT(*) AS orders FROM business_orders o WHERE o.createdAt>=? AND NOT EXISTS(SELECT 1 FROM traffic_orders t WHERE t.orderId=o.id)").bind(since).first();
  const reported = await db.prepare(`SELECT a.source, COUNT(*) AS responses,
    SUM((SELECT COUNT(*) FROM traffic_orders t JOIN business_orders o ON o.id=t.orderId
      WHERE t.visitId=a.visitId AND o.paidAt IS NOT NULL AND o.status IN ('processing','complete'))) AS paidOrders
    FROM traffic_source_answers a WHERE a.answeredAt>=? GROUP BY a.source ORDER BY responses DESC,a.source`).bind(since).all();
  return {days,summary,rows,recent:recent.results,reportedSources:reported.results,unattributedOrders:missing?.orders || 0};
}
