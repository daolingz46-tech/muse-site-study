"use client";

import { useEffect, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { normalizeAnnouncement, type SiteAnnouncement } from "@/lib/announcement";
import { productPaths } from "@/lib/seo";
import { storeApiUrl } from "./store-api";

type Product = keyof typeof productPaths;
const dismissStorageKey = "muse-announcement-dismissed";
const assetBase = process.env.NEXT_PUBLIC_BASE_PATH || "";

function readDismissedVersion(): string | null {
  try {
    return window.localStorage.getItem(dismissStorageKey);
  } catch {
    return null;
  }
}

function writeDismissedVersion(version: string) {
  try {
    window.localStorage.setItem(dismissStorageKey, version);
  } catch {
    /* Storage may be unavailable in private mode. */
  }
}

export function AnnouncementBar({
  onSelectProduct,
  onVisibilityChange,
}: {
  onSelectProduct: (product: Product) => void;
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const [announcement, setAnnouncement] = useState<SiteAnnouncement | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setDismissedVersion(readDismissedVersion());
    });
    fetch(storeApiUrl("/api/announcement"), { cache: "no-store" })
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!active || !data || typeof data !== "object") return;
        const parsed = normalizeAnnouncement((data as { announcement?: unknown }).announcement as Partial<Record<keyof SiteAnnouncement, unknown>> | null);
        if (parsed) setAnnouncement(parsed);
      })
      .catch(() => { /* Keep storefront usable if announcement fetch fails. */ });
    return () => { active = false; };
  }, []);

  const visible = Boolean(
    announcement &&
    announcement.enabled &&
    announcement.message &&
    (!announcement.dismissible || dismissedVersion !== String(announcement.updatedAt))
  );

  useEffect(() => {
    onVisibilityChange?.(visible);
  }, [onVisibilityChange, visible]);

  if (!visible || !announcement) return null;

  const normalizedHref = announcement.ctaHref ? announcement.ctaHref.replace(/\/?$/, "/") : "";
  const matchedProduct = (Object.keys(productPaths) as Product[]).find(id => productPaths[id] === normalizedHref);
  const isExternal = announcement.ctaHref.startsWith("https://");
  const resolvedHref = isExternal ? announcement.ctaHref : announcement.ctaHref ? assetBase + announcement.ctaHref : "";

  return (
    <div className={`muse-announcement is-theme-${announcement.theme}`} role="region" aria-label="网站重要公告">
      <div className="muse-announcement-inner">
        {announcement.badge && (
          <span className="muse-announcement-badge">
            <i className="muse-announcement-dot" aria-hidden="true" />
            {announcement.badge}
          </span>
        )}
        <p className="muse-announcement-text">{announcement.message}</p>
        {announcement.ctaLabel && resolvedHref && (
          <a
            className="muse-announcement-cta"
            href={resolvedHref}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            onClick={event => {
              if (!matchedProduct || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onSelectProduct(matchedProduct);
            }}
          >
            <span>{announcement.ctaLabel}</span>
            <ArrowRight size={13} strokeWidth={2.4} aria-hidden="true" />
          </a>
        )}
      </div>
      {announcement.dismissible && (
        <button
          type="button"
          className="muse-announcement-close"
          aria-label="关闭顶部公告"
          onClick={() => {
            const version = String(announcement.updatedAt);
            writeDismissedVersion(version);
            setDismissedVersion(version);
          }}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
