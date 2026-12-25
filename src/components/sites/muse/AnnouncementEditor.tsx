"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Megaphone, X } from "lucide-react";
import { announcementThemes, type SiteAnnouncement } from "@/lib/announcement";
import { storeApiUrl } from "./store-api";

const quickLinks = [
  { label: "Claude 服务", href: "/claude/" },
  { label: "Gemini 早鸟页", href: "/gemini/" },
  { label: "Muse AI 账号", href: "/account/" },
  { label: "Muse Token 充值", href: "/token/" },
  { label: "GPT 专区", href: "/gpt/" },
] as const;

export function AnnouncementEditor({
  announcement,
  onSaved,
}: {
  announcement: SiteAnnouncement;
  onSaved: (value: SiteAnnouncement) => void;
}) {
  const [draft, setDraft] = useState<SiteAnnouncement>(announcement);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(storeApiUrl("/api/admin/announcement"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json().catch(() => null) as { announcement?: SiteAnnouncement; message?: string } | null;
      if (!response.ok || !data?.announcement) {
        throw new Error(data?.message || "顶部公告保存失败，请重试");
      }
      onSaved(data.announcement);
      setDraft(data.announcement);
      setNotice(data.announcement.enabled ? "已保存并开启顶部公告栏，前台刷新即生效（已关闭过旧公告的访客会自动看到新公告）" : "已关闭顶部公告栏，前台将不再展示");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "顶部公告保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="wb-visitors wb-announcement-editor">
      <div className="wb-announcement-head">
        <div>
          <h2><Megaphone size={17} /> 顶部全站公告栏</h2>
          <p>位于商店最顶部的高饱和度渐变通栏，用于发布限时活动、上新或对用户影响较大的系统改动通知。</p>
        </div>
        <span className={`wb-announcement-state${draft.enabled ? " is-on" : ""}`}>
          {draft.enabled ? "前台展示中" : "已关闭"}
        </span>
      </div>

      <div className="wb-announcement-preview-wrap">
        <span className="wb-announcement-preview-label">实时预览（从上到下渐变效果）</span>
        <div className={`wb-announcement-preview is-theme-${draft.theme}${draft.enabled ? "" : " is-off"}`}>
          <div className="wb-announcement-preview-inner">
            {draft.badge.trim() && (
              <span className="wb-announcement-preview-badge">
                <i aria-hidden="true" />
                {draft.badge.trim()}
              </span>
            )}
            <span className="wb-announcement-preview-text">
              {draft.message.trim() || "请填写要展示在商店最顶部的活动或重要通知文案…"}
            </span>
            {draft.ctaLabel.trim() && draft.ctaHref.trim() && (
              <span className="wb-announcement-preview-cta">
                {draft.ctaLabel.trim()} <ArrowRight size={12} />
              </span>
            )}
          </div>
          {draft.dismissible && (
            <span className="wb-announcement-preview-x" aria-hidden="true"><X size={13} /></span>
          )}
        </div>
      </div>

      <form className="wb-announcement-form" onSubmit={save}>
        <div className="wb-announcement-toggles">
          <label className="wb-check">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={event => { setDraft(current => ({ ...current, enabled: event.target.checked })); setNotice(""); }}
            />
            <span>开启顶部公告栏</span>
          </label>
          <label className="wb-check">
            <input
              type="checkbox"
              checked={draft.dismissible}
              onChange={event => { setDraft(current => ({ ...current, dismissible: event.target.checked })); setNotice(""); }}
            />
            <span>允许访客点击右上角 × 关闭</span>
          </label>
        </div>

        <fieldset className="wb-announcement-themes">
          <legend>配色渐变主题</legend>
          <div className="wb-announcement-theme-grid">
            {announcementThemes.map(theme => (
              <button
                key={theme.id}
                type="button"
                className={`wb-theme-chip${draft.theme === theme.id ? " is-selected" : ""}`}
                onClick={() => { setDraft(current => ({ ...current, theme: theme.id })); setNotice(""); }}
              >
                <span className={`wb-theme-swatch is-theme-${theme.id}`} aria-hidden="true" />
                <span>
                  <strong>{theme.label}</strong>
                  <small>{theme.description}</small>
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="wb-announcement-grid">
          <label>
            胶囊标签（选填，建议 2–4 字）
            <input
              maxLength={24}
              value={draft.badge}
              placeholder="例如：限时活动 / 重大更新 / 重要通知"
              onChange={event => { setDraft(current => ({ ...current, badge: event.target.value })); setNotice(""); }}
            />
          </label>
          <label>
            行动按钮文字（选填）
            <input
              maxLength={24}
              value={draft.ctaLabel}
              placeholder="例如：立即查看 / 了解详情"
              onChange={event => { setDraft(current => ({ ...current, ctaLabel: event.target.value })); setNotice(""); }}
            />
          </label>
        </div>

        <label>
          公告文案（开启时必填，建议一句话说清重点）
          <input
            required={draft.enabled}
            maxLength={180}
            value={draft.message}
            placeholder="例如：Gemini Pro 3 个月早鸟价 ¥49 限时开放，Muse AI 已升级为账号与 Token 双栏"
            onChange={event => { setDraft(current => ({ ...current, message: event.target.value })); setNotice(""); }}
          />
        </label>

        <label>
          跳转链接（选填，支持站内路径如 /gemini/ 或 https:// 链接）
          <input
            maxLength={300}
            value={draft.ctaHref}
            placeholder="/gemini/ 或 https://..."
            onChange={event => { setDraft(current => ({ ...current, ctaHref: event.target.value })); setNotice(""); }}
          />
        </label>

        <div className="wb-announcement-quicklinks">
          <span>快捷填入站内页：</span>
          {quickLinks.map(item => (
            <button
              key={item.href}
              type="button"
              onClick={() => {
                setDraft(current => ({
                  ...current,
                  ctaHref: item.href,
                  ctaLabel: current.ctaLabel || "立即查看",
                }));
                setNotice("");
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && <p className="wb-error" role="alert">{error}</p>}
        {notice && <p className="wb-tutorial-notice" role="status">{notice}</p>}
        <button className="wb-primary" type="submit" disabled={saving}>
          {saving ? "保存中…" : "保存公告配置"}
        </button>
      </form>
    </section>
  );
}
