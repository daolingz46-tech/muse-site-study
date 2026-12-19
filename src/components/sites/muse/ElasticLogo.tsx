"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export function ElasticLogo({ children, src }: { children: ReactNode; src: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const hit = ref.current!;
    const face = hit.querySelector("i")!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let pointer: number | null = null;
    let startX = 0, startY = 0, radius = 1;
    let x = 0, y = 0, vx = 0, vy = 0, tx = 0, ty = 0;
    let zoom = 0, vz = 0, targetZoom = 0, frame = 0, last = 0;

    function draw(now: number) {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const dragging = pointer !== null;
      const stiffness = dragging ? 620 : 305;
      const damping = dragging ? 36 : 15;
      // Small integration steps keep the rebound consistent across refresh rates.
      const steps = Math.ceil(dt * 160);
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        vx += ((tx - x) * stiffness - vx * damping) * h;
        vy += ((ty - y) * stiffness - vy * damping) * h;
        vz += ((targetZoom - zoom) * 390 - vz * 18) * h;
        x += vx * h;
        y += vy * h;
        zoom += vz * h;
      }
      const angle = Math.atan2(y, x);
      const pull = Math.min(1, Math.hypot(x, y));
      const stretch = 1 + pull * 0.31;
      face.style.transform = `translate3d(${x * radius}px,${y * radius}px,0) perspective(600px) rotateX(${-y * 26}deg) rotateY(${x * 26}deg) rotate(${angle}rad) scale(${stretch},${1 / stretch}) rotate(${-angle}rad) rotate(${x * 13}deg) scale(${1 + zoom})`;
      face.style.setProperty("--shine", String(Math.min(.52, pull * .66 + Math.abs(zoom))));
      face.style.setProperty("--light", `${50 - x * 42}% ${32 - y * 32}%`);
      if (Math.hypot(x-tx, y-ty, zoom-targetZoom, vx/20, vy/20, vz/20) > .0005) {
        frame = requestAnimationFrame(draw);
      } else {
        frame = 0;
        if (!tx && !ty && !targetZoom) reset();
      }
    }
    function wake() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = x = y = vx = vy = tx = ty = zoom = vz = targetZoom = 0;
      face.style.removeProperty("transform");
      face.style.removeProperty("--shine");
      face.style.removeProperty("--light");
    }
    function move(e: PointerEvent) {
      if (motion.matches || !e.isPrimary) return;
      if (pointer !== null) {
        if (e.pointerId !== pointer) return;
        const dx = (e.clientX - startX) / radius, dy = (e.clientY - startY) / radius;
        const resistance = Math.hypot(1, dx, dy);
        tx = dx / resistance;
        ty = dy / resistance;
      } else {
        if (e.pointerType === "touch" || e.buttons) return;
        const box = hit.getBoundingClientRect();
        radius = Math.min(box.width * .38, 112);
        tx = ((e.clientX - box.left) / box.width - .5) * .46;
        ty = ((e.clientY - box.top) / box.height - .5) * .46;
        targetZoom = .065;
      }
      wake();
    }
    function down(e: PointerEvent) {
      if (motion.matches || !e.isPrimary || e.button !== 0 || pointer !== null) return;
      hit.setPointerCapture(e.pointerId);
      pointer = e.pointerId;
      startX = e.clientX - x * radius;
      startY = e.clientY - y * radius;
      radius = Math.min(hit.clientWidth * .38, 112);
      targetZoom = -.055;
      wake();
    }
    function release(e: Event) {
      if (e instanceof PointerEvent && pointer !== null && e.pointerId !== pointer) return;
      if (pointer !== null && hit.hasPointerCapture(pointer)) hit.releasePointerCapture(pointer);
      pointer = null;
      tx = ty = targetZoom = 0;
      if (motion.matches) reset();
      else wake();
    }
    function leave(e: PointerEvent) {
      if (pointer === null) release(e);
    }
    const controller = new AbortController();
    const options = {signal:controller.signal};
    hit.addEventListener("pointerenter", move, options);
    hit.addEventListener("pointermove", move, options);
    hit.addEventListener("pointerdown", down, options);
    hit.addEventListener("pointerleave", leave, options);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      hit.addEventListener(type, release, options);
    }
    window.addEventListener("blur", release, options);
    motion.addEventListener("change", release, options);
    return () => {controller.abort(); reset();};
  }, []);
  return <span className="elastic-logo" ref={ref}>
    <i style={{"--logo-mask":`url("${src}")`} as CSSProperties}>{children}</i>
  </span>;
}
