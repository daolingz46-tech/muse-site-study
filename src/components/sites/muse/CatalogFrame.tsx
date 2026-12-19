"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m, useIsPresent, useReducedMotion } from "motion/react";

const ease = [0.22, 1, 0.36, 1] as const;

// Only the current product should accept focus or open a checkout while switching.
function CatalogPage({ children, direction }: { children: ReactNode; direction: number }) {
  const present = useIsPresent();
  return (
    <m.div className="catalog-page" inert={!present}
      initial={{ opacity: 0, x: 12 * direction }}
      animate={{ opacity: 1, x: 0, transition: { duration: .26, ease } }}
      exit={{ opacity: 0, transition: { duration: .105, ease: "easeOut" } }}>
      {children}
    </m.div>
  );
}

export function ProductSubpanel({ page, forward, children }: {
  page: string; forward: boolean; children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return reduce ? <div className="catalog-page">{children}</div> : (
    <AnimatePresence initial={false} mode="wait">
      <CatalogPage key={page} direction={forward ? 1 : -1}>{children}</CatalogPage>
    </AnimatePresence>
  );
}

export function CatalogFrame({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const box = frame.current;
    const list = content.current;
    if (!box || !list || reduce || typeof ResizeObserver === "undefined") return;
    // Pin the last measured size before React replaces the content. The browser
    // can then retarget the height transition from its current interpolated value.
    const measure = () => {
      box.style.height = list.getBoundingClientRect().height + "px";
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => {
      observer.disconnect();
      box.style.removeProperty("height");
    };
  }, [reduce]);
  return (
    <LazyMotion features={domAnimation}>
      <div className="catalog-frame" ref={frame}>
        <div className="catalog-body" ref={content}>{children}</div>
      </div>
    </LazyMotion>
  );
}
