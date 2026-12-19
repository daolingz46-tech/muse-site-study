"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m, useIsPresent, useReducedMotion } from "motion/react";

type SubpanelProps = {
  enabled: boolean;
  page: string;
  forward: boolean;
  children: ReactNode;
};

function ProductList({ forward, children }: Pick<SubpanelProps, "forward" | "children">) {
  const present = useIsPresent();
  return (
    <m.div className="muse-subpanel-motion" inert={!present}
      initial={{ opacity: 0, x: forward ? 8 : -8 }}
      animate={{ opacity: 1, x: 0, transition: { duration: .27, ease: [.22, 1, .36, 1] } }}
      exit={{ opacity: 0, transition: { duration: .09, ease: "easeOut" } }}>
      {children}
    </m.div>
  );
}

// Preserve the existing centered composition until a secondary tab is selected.
// Keep both columns at their measured origins, even if the shorter one changes.
function anchorColumns(layout: HTMLElement) {
  const store = layout.parentElement;
  const stage = layout.querySelector<HTMLElement>(".muse-product-stage");
  const card = layout.querySelector<HTMLElement>(".muse-checkout-card");
  if (!store || !stage || !card) return;
  const { marginTop, paddingTop } = getComputedStyle(layout);
  const header = layout.previousElementSibling;
  const margin = header ? layout.getBoundingClientRect().top - header.getBoundingClientRect().bottom : parseFloat(marginTop);
  const top = layout.getBoundingClientRect().top + parseFloat(paddingTop);
  const stageOffset = stage.getBoundingClientRect().top - top;
  const cardOffset = card.getBoundingClientRect().top - top;
  layout.style.setProperty("--layout-offset", margin + "px");
  layout.style.setProperty("--stage-offset", stageOffset + "px");
  layout.style.setProperty("--card-offset", cardOffset + "px");
  layout.classList.add("has-anchored-tabs");

  return () => {
    store.style.removeProperty("min-height");
    layout.classList.remove("has-anchored-tabs");
    for (const name of ["--layout-offset", "--stage-offset", "--card-offset"]) {
      layout.style.removeProperty(name);
    }
  };
}

export function ProductSubpanel({ enabled, page, forward, children }: SubpanelProps) {
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const previous = useRef(page);
  const releaseAnchor = useRef<(() => void) | null>(null);
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    const box = frame.current;
    const content = list.current;
    if (!enabled || !box || !content || typeof ResizeObserver === "undefined") return;
    // Measure the natural content, never the interpolating frame. A second
    // change can then retarget the running transition without resetting it.
    const measure = () => {
      box.style.height = content.getBoundingClientRect().height + "px";
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => {
      observer.disconnect();
      box.style.removeProperty("height");
    };
  }, [enabled]);

  useLayoutEffect(() => {
    const layout = frame.current?.closest<HTMLElement>(".muse-product-layout");
    if (!enabled || !layout || previous.current === page) return;
    previous.current = page;
    if (!releaseAnchor.current) {
      const release = anchorColumns(layout);
      if (!release) return;
      const reset = () => {
        window.removeEventListener("resize", reset);
        releaseAnchor.current = null;
        release();
      };
      releaseAnchor.current = reset;
      window.addEventListener("resize", reset);
    }
    // When the user has scrolled down, allow the shorter page to retain
    // that scroll position. Re-evaluate it on every switch.
    if (layout.parentElement) {
      const floor = Math.ceil(document.documentElement.clientHeight + window.scrollY);
      layout.parentElement.style.minHeight = window.scrollY > 0 ? floor + "px" : "";
    }
  }, [enabled, page]);

  useLayoutEffect(() => () => releaseAnchor.current?.(), []);

  return (
    <div className="muse-subpanel-frame" ref={frame}>
      <div ref={list}>
        {!enabled || reduce ? <div className="muse-subpanel-motion">{children}</div> : (
          <LazyMotion features={domAnimation}>
            <AnimatePresence initial={false} mode="wait">
              <ProductList key={page} forward={forward}>{children}</ProductList>
            </AnimatePresence>
          </LazyMotion>
        )}
      </div>
    </div>
  );
}
