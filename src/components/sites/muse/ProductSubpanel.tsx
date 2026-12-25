"use client";

import { Component, createRef, type ReactNode } from "react";

type Props = { page: string; group: string; forward: boolean; children: ReactNode };
type Snapshot = {
  layer: HTMLElement;
  panel: DOMRect;
  stageX: number;
  width: number;
  greetings: DOMRect[];
  cards: DOMRect[];
};

const duration = 460;
const easing = "cubic-bezier(.32, .08, .19, 1)";
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const cards = (node: HTMLElement) => Array.from(node.querySelectorAll<HTMLElement>(".muse-showcase .muse-offer"));
const greetings = (node: HTMLElement) => Array.from(node.querySelectorAll<HTMLElement>(".spring-greeting"))
  .filter(el => el.getClientRects().length > 0);
const rect = (node: HTMLElement) => node.getBoundingClientRect();
function centerX(node: Element | null) {
  const box = node?.getBoundingClientRect();
  return box ? box.left + box.width / 2 : 0;
}

// Keep one frame mounted across brand changes. Measure the list independently
// so that late product data and interrupted transitions can retarget its height.
export class ProductSubpanel extends Component<Props> {
  private frame = createRef<HTMLDivElement>();
  private observer?: ResizeObserver;
  private layer?: HTMLElement;
  private animations: Animation[] = [];

  private measure = () => {
    const box = this.frame.current;
    const list = box?.firstElementChild;
    if (box && list && this.observer) box.style.height = list.getBoundingClientRect().height + "px";
  };

  private clear = () => {
    this.animations.forEach(animation => animation.cancel());
    this.animations = [];
    this.layer?.remove();
    this.layer = undefined;
  };

  private reset = () => {
    this.clear();
    this.frame.current?.closest<HTMLElement>(".muse-storefront")?.style.removeProperty("min-height");
    this.measure();
  };

  componentDidMount() {
    const content = this.frame.current?.firstElementChild;
    if (content && typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(this.measure);
      this.measure();
      this.observer.observe(content);
    }
    window.addEventListener("resize", this.reset);
  }

  componentWillUnmount() {
    window.removeEventListener("resize", this.reset);
    this.observer?.disconnect();
    this.clear();
  }

  getSnapshotBeforeUpdate(previous: Props): Snapshot | null {
    const frame = this.frame.current;
    const panel = frame?.parentElement;
    const content = frame?.firstElementChild;
    if (previous.page === this.props.page || !panel || !(content instanceof HTMLElement)) return null;
    const store = panel.closest<HTMLElement>(".muse-storefront");
    // Preserve scrollY when collapsing a list near the end of the document.
    if (store) store.style.minHeight = window.scrollY > 0
      ? Math.ceil(document.documentElement.clientHeight + window.scrollY) + "px" : "";
    if (reduced() || !frame?.animate) return null;
    return {
      layer: content.cloneNode(true) as HTMLElement,
      panel: rect(panel),
      stageX: centerX(panel.previousElementSibling),
      width: rect(content).width,
      greetings: greetings(content).map(rect),
      cards: cards(content).map(rect),
    };
  }

  componentDidUpdate(previous: Props, _state: unknown, snapshot: Snapshot | null) {
    if (previous.page === this.props.page) return;
    this.clear();
    const frame = this.frame.current;
    const panel = frame?.parentElement;
    const current = frame?.firstElementChild;
    if (!frame || !panel || !(current instanceof HTMLElement)) return;
    this.measure();
    if (!snapshot) return;

    const { layer } = snapshot;
    const next = rect(panel);
    const width = rect(current).width;
    const offers = cards(current);
    const boxes = offers.map(rect);
    const oldOffers = cards(layer);
    const sameBrand = previous.group === this.props.group;
    const forward = sameBrand ? ["phone", "muse-token"].includes(this.props.page) : this.props.forward;
    const sign = forward ? 1 : -1;

    // This copy contains only public catalog content. It never includes forms,
    // accepts focus or shares IDs with the actual product controls.
    layer.inert = true;
    layer.setAttribute("aria-hidden", "true");
    layer.dataset.previous = "";
    layer.style.width = snapshot.width + "px";
    layer.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
    layer.querySelectorAll("a").forEach(el => el.removeAttribute("href"));
    layer.querySelectorAll("[aria-controls]").forEach(el => el.removeAttribute("aria-controls"));
    this.layer = layer;
    frame.append(layer);

    const play = (node: Element, keys: Keyframe[], time = duration, delay = 0, curve = easing) => {
      const animation = node.animate(keys, { duration: time, easing: curve, delay, fill: "both" });
      this.animations.push(animation);
    };
    // Move outgoing and incoming lines through the same slot, like a rolling
    // counter. Keep the border and purchase button in place throughout.
    const roll = (old: Element | null, fresh: Element | null, delay = 0) => {
      const edge = (direction: number) => ({
        opacity: 0,
        transform: `perspective(1400px) translateY(${direction * 14}px) rotateX(${-direction * 36}deg)`,
      });
      const center = { opacity: 1, transform: "none" };
      // The outgoing line accelerates into the turn. Its successor decelerates
      // out of it. Stagger adjacent cards and prices so the panel stays readable.
      if (old) play(old, [center, edge(-sign)], 112, delay, "cubic-bezier(.5, 0, .78, .45)");
      if (fresh) play(fresh, [edge(sign), center], 195, 112 + delay, "cubic-bezier(.18, .8, .24, 1)");
    };
    const oldTabs = layer.querySelector<HTMLElement>(".muse-subtabs");
    const tabs = current.querySelector(".muse-subtabs");
    if (oldTabs && tabs) {
      if (!sameBrand) {
        const labels = tabs.querySelectorAll("[role=tab]");
        oldTabs.querySelectorAll("[role=tab]").forEach((label, i) => roll(label, labels[i]));
      }
      oldTabs.style.background = "transparent";
      oldTabs.style.borderColor = "transparent";
      oldTabs.querySelector(".muse-subtabs-indicator")?.remove();
      if (sameBrand) oldTabs.style.visibility = "hidden";
    } else {
      const fold = [{ clipPath: "inset(0 0 100% round 14px)" }, { clipPath: "inset(-1px round 14px)" }];
      if (oldTabs) play(oldTabs, fold.slice().reverse(), 180);
      if (tabs) play(tabs, fold, 245);
    }
    roll(layer.querySelector(".muse-checkout-heading"), current.querySelector(".muse-checkout-heading"));
    for (const selector of [".muse-product-summary", ".custom-category-title"]) {
      layer.querySelectorAll(selector).forEach(el => roll(el, null));
      current.querySelectorAll(selector).forEach(el => roll(null, el));
    }

    const stage = panel.previousElementSibling;
    const dx = snapshot.panel.left - next.left;
    if (stage && !sameBrand) {
      const shift = snapshot.stageX - centerX(stage);
      play(stage, [{ translate: shift + "px 0" }, { translate: "0 0" }]);
    }
    if (dx || snapshot.panel.width !== next.width) {
      play(current, [{ width: width + "px" }, { width: width + "px" }]);
      play(panel, [
        { width: snapshot.panel.width + "px", translate: dx + "px 0" },
        { width: next.width + "px", translate: "0 0" },
      ]);
    }

    // A greeting occupies a grid slot but has no price or other rolling fields.
    const outgoing = greetings(layer);
    const incoming = greetings(current);
    outgoing.forEach((old, i) => {
      const fresh = incoming[i];
      const from = snapshot.greetings[i];
      if (!fresh || !from) {
        play(old, [{ opacity: 1 }, { opacity: 0, translate: "0 -12px" }], 230);
        return;
      }
      const to = rect(fresh);
      const offset = (from.left - to.left) + "px " + (from.top - to.top) + "px";
      old.style.visibility = "hidden";
      play(fresh, [{ translate: offset }, { translate: "0 0" }]);
    });
    incoming.slice(outgoing.length).forEach(fresh => {
      play(fresh, [{ opacity: 0, translate: "0 14px" }, { opacity: 1, translate: "0 0" }], 320, 100);
    });

    // A new row unfolds downwards in sync with the lower panel edge. If a
    // full-width offer splits into columns, reveal its neighbour from the right.
    const reveal = (card: HTMLElement, horizontal: boolean, entering: boolean) => {
      const closed = horizontal ? "0 0 0 100%" : "0 0 100% 0";
      const keys = [
        { clipPath: "inset(" + closed + " round 20px)" },
        { clipPath: "inset(-2px round 20px)" },
      ];
      play(card, entering ? keys : keys.reverse());
      for (const field of Array.from(card.children)) {
        const bottom = field.matches(".muse-offer-price, .muse-buy-action");
        const delay = horizontal ? 175 : bottom ? 244 : 78;
        const visible = { opacity: 1, translate: "0 0" };
        const hidden = { opacity: 0, translate: "0 -12px" };
        if (entering) play(field, [hidden, visible], 206, delay, "ease-out");
        else play(field, [visible, hidden], 120, bottom || horizontal ? 0 : 65);
      }
    };
    for (let i = 0; i < Math.max(offers.length, oldOffers.length); i++) {
      const old = oldOffers[i];
      const offer = offers[i];
      if (!old) {
        reveal(offer, i > 0 && boxes[i].top === boxes[0].top, true);
      } else if (!offer) {
        reveal(old, i > 0 && snapshot.cards[i].top === snapshot.cards[0].top, false);
      } else {
        const from = snapshot.cards[i];
        const to = boxes[i];
        const shift = (from.left - dx - to.left) + "px " + (from.top - to.top) + "px";
        // Animate the physical width so the CTA and glyphs never stretch.
        play(offer, [
          { translate: shift, width: from.width + "px" },
          { translate: "0 0", width: to.width + "px" },
        ]);
        // Transition the limited-edition surface without blanking its text.
        if (old.classList.contains("is-limited") !== offer.classList.contains("is-limited")) {
          const surface = document.createElement("span");
          surface.style.cssText = "position:absolute;inset:0;border-radius:inherit;pointer-events:none";
          surface.style.backgroundImage = getComputedStyle(old).backgroundImage;
          surface.style.maskImage = "linear-gradient(to bottom, black 45%, transparent 78%)";
          surface.style.zIndex = "-1";
          old.prepend(surface);
          play(surface, [{ opacity: 1 }, { opacity: 0 }], 260);
        }
        old.style.cssText = "isolation:isolate;background:transparent;border-color:transparent;box-shadow:none";
        old.querySelector<HTMLElement>(".muse-buy-action")?.style.setProperty("visibility", "hidden");
        const fields = [".muse-offer-brand", ".muse-offer-details", ".muse-offer-meta", ".muse-offer-price"];
        // A two-line title can occupy the previous description's area. Move
        // all the copy as one unit, then bring the price through separately.
        fields.forEach(selector => {
          const delay = 28 + Math.min(i, 2) * 24 + (selector === ".muse-offer-price" ? 48 : 0);
          roll(old.querySelector(selector), offer.querySelector(selector), delay);
        });
      }
    }
    const end = Promise.allSettled(this.animations.map(animation => animation.finished));
    void end.then(() => { if (this.layer === layer) this.clear(); });
  }

  render() {
    return <div className="muse-subpanel-frame" ref={this.frame}>{this.props.children}</div>;
  }
}
