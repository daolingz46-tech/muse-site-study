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
  const product=["muse","muse-token","gpt","gmail","mail","gemini","claude","antigravity"].includes(String(input.product)) ? String(input.product) : "muse";
  const statements = [
    db.prepare("INSERT OR IGNORE INTO visits(id,page,source,device,createdAt) VALUES(?,?,?,?,?)").bind(id,v.page,v.channel==="search" ? "search" : v.channel==="social" ? "social" : v.channel==="wechat" ? "wechat" : v.channel==="unknown" ? "direct" : "external",v.device,now),
    db.prepare("INSERT OR IGNORE INTO traffic_visits(id,channel,platform,referrerHost,medium,campaign,content,landingPage,evidence,device,wechat,agentId,createdAt,lastSeenAt,visitorId,pageViews) VALUES(?,?,?,?,?,?,?,?,?,?,?,(SELECT id FROM agents WHERE referralCode=? AND status='active'),?,?,?,?)").bind(id,v.channel,v.platform,v.host,v.medium,v.campaign,v.content,v.page,v.evidence,v.device,v.wechat,referral,now,now,visitorId,typeof input.pageView === "boolean" ? 0 : null),
    db.prepare("UPDATE traffic_visits SET lastSeenAt=?,pageViews=pageViews+? WHERE id=? AND createdAt>=?").bind(now,view,id,now-86400000),
  ];
  if (isReportedSource(reported)) {
    statements.push(db.prepare("INSERT OR IGNORE INTO traffic_source_answers(visitId,source,answeredAt) SELECT id,?,? FROM traffic_visits WHERE id=? AND createdAt>=?").bind(reported,now,id,now-86400000));
  } else if (input.product!=="guide" && input.product!=="partner") {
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
// The checkout succeeds independently of this optional telemetry. Use a
// separate transaction after the order is persisted. The event may arrive
// before or after the first page view, and must never increment PV itself.
export async function linkCheckoutTraffic(db:D1Database,id:string,requestHash:string,input:Record<string,unknown>,now:number) {
  const visitId=input.trafficId;
  if (typeof visitId!=="string" || !trafficId.test(visitId)) return;
  if (input.trafficContext && typeof input.trafficContext==="object" && !Array.isArray(input.trafficContext)) {
    await recordTraffic(db,{...input.trafficContext,id:visitId,reportedSource:undefined,pageView:false},now);
  }
  await trafficOrderStatement(db,id,requestHash,visitId,now).run();
}

const previousSignal = `SELECT old.id FROM traffic_visits old
  WHERE old.visitorId=v.visitorId AND old.createdAt<v.createdAt AND old.createdAt>=v.createdAt-2592000000
    AND (old.channel!='unknown' OR old.agentId IS NOT NULL)
  ORDER BY old.createdAt DESC,old.id DESC LIMIT 1`;

// Return only evidence labels to authenticated staff, never browser IDs,
// search terms, raw URLs or order details.
export function orderTraffic(db:D1Database,orderId:string) {
  return db.prepare(`SELECT v.channel,v.platform,v.referrerHost,v.campaign,v.content,v.medium,v.evidence,
    v.landingPage,v.createdAt,v.wechat,g.name AS agentName,a.source AS reportedSource,
    CASE WHEN prev.channel='unknown' AND prev.agentId IS NOT NULL THEN '代理链接' ELSE prev.platform END AS previousPlatform,
    prev.createdAt AS previousAt,prev.campaign AS previousCampaign,
    (SELECT CASE WHEN first.channel='unknown' THEN '代理链接' ELSE first.platform END FROM traffic_visits first
      WHERE first.visitorId=v.visitorId AND first.createdAt<=v.createdAt AND first.createdAt>=v.createdAt-2592000000
        AND (first.channel!='unknown' OR first.agentId IS NOT NULL)
      ORDER BY first.createdAt,first.id LIMIT 1) AS firstPlatform
    FROM traffic_orders t JOIN traffic_visits v ON v.id=t.visitId LEFT JOIN agents g ON g.id=v.agentId
    LEFT JOIN traffic_source_answers a ON a.visitId=v.id
    LEFT JOIN traffic_visits prev ON prev.id=(${previousSignal}) WHERE t.orderId=?`).bind(orderId).first();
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
  const grouped = db.prepare(query).bind(since,since);
  const recent=db.prepare(`SELECT v.platform,v.channel,v.referrerHost,v.landingPage,v.evidence,v.device,
    v.wechat,v.createdAt,v.campaign,v.content,g.name AS agentName,a.source AS reportedSource,
    CASE WHEN prev.channel='unknown' AND prev.agentId IS NOT NULL THEN '代理链接' ELSE prev.platform END AS previousPlatform,
    prev.campaign AS previousCampaign,prev.createdAt AS previousAt
    FROM (SELECT * FROM traffic_visits WHERE createdAt>=? ORDER BY createdAt DESC LIMIT 50) v
    LEFT JOIN agents g ON g.id=v.agentId LEFT JOIN traffic_source_answers a ON a.visitId=v.id
    LEFT JOIN traffic_visits prev ON v.channel='unknown' AND prev.id=(${previousSignal})
    ORDER BY v.createdAt DESC`).bind(since);
  const missing=db.prepare("SELECT COUNT(*) AS orders FROM business_orders o WHERE o.createdAt>=? AND NOT EXISTS(SELECT 1 FROM traffic_orders t WHERE t.orderId=o.id)").bind(since);
  const reported=db.prepare(`SELECT a.source, COUNT(*) AS responses,
    SUM((SELECT COUNT(*) FROM traffic_orders t JOIN business_orders o ON o.id=t.orderId
      WHERE t.visitId=a.visitId AND o.paidAt IS NOT NULL AND o.status IN ('processing','complete'))) AS paidOrders
    FROM traffic_source_answers a WHERE a.answeredAt>=? GROUP BY a.source ORDER BY responses DESC,a.source`).bind(since);

  // Mutually exclusive groups. A past visit is a clue, never proof of the
  // current channel or a reason to assign a commission.
  const attribution=db.prepare(`WITH clues AS (
    SELECT CASE WHEN v.channel!='unknown' THEN 'directEvidence'
      WHEN v.agentId IS NOT NULL THEN 'referral'
      WHEN a.source IS NOT NULL AND a.source NOT IN ('unsure','other') THEN 'reported'
      WHEN prev.id IS NOT NULL THEN 'previous' ELSE 'unknown' END AS kind,
      v.id
    FROM traffic_visits v LEFT JOIN traffic_source_answers a ON a.visitId=v.id
    LEFT JOIN traffic_visits prev ON v.channel='unknown' AND v.agentId IS NULL AND v.visitorId IS NOT NULL AND prev.id=(${previousSignal})
    WHERE v.createdAt>=?
  ) SELECT kind,COUNT(*) AS visits FROM clues GROUP BY kind`).bind(since);
  const [result,latest,absent,answers,coverage]=await db.batch<Record<string,string|number|null>>([grouped,recent,missing,reported,attribution]);
  const [summary,...rows]=result.results;
  return {days,summary,rows,recent:latest.results,reportedSources:answers.results,
    coverage:Object.fromEntries(coverage.results.map(row=>[row.kind,row.visits])),
    unattributedOrders:absent.results[0]?.orders || 0};

}
