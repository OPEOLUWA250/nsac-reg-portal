"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { faArrowRight, faXmark } from "@fortawesome/free-solid-svg-icons";
import BrandLogo from "@/components/BrandLogo";
import FaIcon from "@/components/FaIcon";
import { buttonClass, cx } from "@/components/ui";

// "How to use the venue guide": a welcome card, then seven steps that each
// spotlight the real control, with Back, Next and Skip. Built like the Space
// in Africa data hub's guided tour. Opens by itself on a first visit (once
// per browser), and from the map's "?" button, the button under the page
// title, or ?tour=1 in the address.
// Every element it points at carries a data-tour attribute.

type Side = "right" | "left" | "bottom" | "top";
interface Step {
  id: string;
  title: string;
  text: string;
  prefer: Side[];
  /** The step is about a route: an example one is shown if none is chosen. */
  needsRoute?: boolean;
  /** Plays the walk preview when the step opens. */
  walk?: boolean;
}
interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}
interface Layout {
  spot: Box | null;
  card: { mode: "center" | "float" | "dock-top" | "dock-bottom"; top?: number; left?: number };
}

export const TOUR_STEPS: Step[] = [
  {
    id: "search",
    prefer: ["right", "bottom"],
    title: "Search for where you're going",
    text: "Type a booth number such as W-S4, a company's name, a room or a desk, then pick it from the list. The map draws your route.",
  },
  {
    id: "map",
    prefer: ["left", "top", "bottom"],
    title: "Or tap it on the map",
    text: "Tap any booth to see who's there and get the way to it. Drag to move around the map; pinch, or use + and −, to zoom.",
  },
  {
    id: "start",
    prefer: ["left", "bottom"],
    title: "Tell us where you are",
    text: "When you choose where to go, the guide asks where you are: tap the exact spot on the map, or type the number of the booth next to you. Moved? Press this button, or drag the blue person, to update it.",
  },
  {
    id: "route",
    needsRoute: true,
    prefer: ["right", "top", "bottom"],
    title: "Follow the directions",
    text: "Your route step by step, with the distance and walking time. The last step says whether the booth is on your left or right.",
  },
  {
    id: "map",
    needsRoute: true,
    walk: true,
    prefer: ["left", "top", "bottom"],
    title: "Preview the walk",
    text: "The gold button with the person plays the walk, so you know the way before you set off. Press it again to replay.",
  },
  {
    id: "browse",
    prefer: ["right", "bottom", "top"],
    title: "Browse the exhibitors",
    text: "Exhibitors A–Z lists every company with its booth. Booths, Rooms & areas and Facilities narrow the list.",
  },
  {
    id: "help",
    prefer: ["left", "bottom"],
    title: "Come back to this any time",
    text: "This button replays the tour. Once you've opened the guide, it keeps working at the venue even without signal.",
  },
];

const GAP = 14;
const EDGE = 12;
const PAD = 6;
const same = (a: Layout, b: Layout) => JSON.stringify(a) === JSON.stringify(b);
const shown = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
const find = (id: string) => [...document.querySelectorAll(`[data-tour="${id}"]`)].find(shown) ?? null;

/** How far to scroll so `r` fits between top and bottom (its top first, if it's taller). */
function offset(r: DOMRect, top: number, bottom: number) {
  return r.top < top || r.height > bottom - top ? r.top - top : r.bottom > bottom ? r.bottom - bottom : 0;
}

/** Boxes that scroll on their own between the item and the page, innermost first (the side panel on a computer). */
function scrollBoxes(el: Element): Element[] {
  const boxes: Element[] = [];
  for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    const y = getComputedStyle(a).overflowY;
    if ((y === "auto" || y === "scroll") && a.scrollHeight > a.clientHeight + 1) boxes.push(a);
  }
  return boxes;
}

/** Each scroll the item needs, inside its boxes and then the page (below the sticky site header). */
function scrolls(el: Element): [Element | Window, number][] {
  const r = el.getBoundingClientRect();
  const list: [Element | Window, number][] = scrollBoxes(el).map((box) => {
    const b = box.getBoundingClientRect();
    return [box, offset(r, b.top + GAP, b.bottom - GAP)];
  });
  const header = document.querySelector("header.sticky");
  list.push([window, offset(r, (header?.getBoundingClientRect().bottom ?? 0) + GAP, window.innerHeight - GAP)]);
  return list.filter(([, by]) => Math.abs(by) > 8);
}

/** Scrolls an item into view. Returns false if it already was. */
function reveal(el: Element, smooth: boolean) {
  const list = scrolls(el);
  for (const [target, by] of list) target.scrollBy({ top: by, behavior: smooth ? "smooth" : "auto" });
  return list.length > 0;
}

/** Beside the highlight on wide screens; docked to the top or bottom edge on phones. */
function place(spot: Box | null, w: number, h: number, prefer: Side[]): Layout["card"] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!spot) return { mode: "center" };
  if (vw < 700) return spot.top + spot.height / 2 < vh / 2 ? { mode: "dock-bottom" } : { mode: "dock-top" };
  const clampX = (x: number) => Math.min(Math.max(x, EDGE), vw - w - EDGE);
  const clampY = (y: number) => Math.min(Math.max(y, EDGE), vh - h - EDGE);
  const options: Record<Side, () => { top: number; left: number } | null> = {
    right: () => (spot.left + spot.width + GAP + w <= vw - EDGE ? { left: spot.left + spot.width + GAP, top: clampY(spot.top) } : null),
    left: () => (spot.left - GAP - w >= EDGE ? { left: spot.left - GAP - w, top: clampY(spot.top) } : null),
    bottom: () => (spot.top + spot.height + GAP + h <= vh - EDGE ? { top: spot.top + spot.height + GAP, left: clampX(spot.left + spot.width - w) } : null),
    top: () => (spot.top - GAP - h >= EDGE ? { top: spot.top - GAP - h, left: clampX(spot.left + spot.width - w) } : null),
  };
  for (const side of [...prefer, "right", "left", "bottom", "top"] as Side[]) {
    const at = options[side]();
    if (at) return { mode: "float", ...at };
  }
  return { mode: "center" };
}

export default function VenueTour({
  ensureRoute,
  playWalk,
  onClose,
}: {
  /** Shows an example route if none is chosen (the page removes it again on close). */
  ensureRoute: () => void;
  playWalk: () => void;
  onClose: () => void;
}) {
  const steps = TOUR_STEPS;
  const [index, setIndex] = useState(-1); // -1 is the welcome card
  const [layout, setLayout] = useState<Layout>({ spot: null, card: { mode: "center" } });
  const card = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const scrolled = useRef(0);
  const step = index >= 0 ? steps[index] : null;
  const last = index === steps.length - 1;
  const latest = useRef({ ensureRoute, playWalk });
  useEffect(() => {
    latest.current = { ensureRoute, playWalk };
  });

  const finish = useCallback(() => {
    window.scrollTo({ top: scrolled.current, behavior: "auto" });
    (returnFocus.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    onClose();
  }, [onClose]);
  const next = useCallback(() => (last ? finish() : setIndex((i) => i + 1)), [last, finish]);
  const back = useCallback(() => setIndex((i) => Math.max(-1, i - 1)), []);

  // Where the page was and what had focus, so closing leaves them as found.
  useEffect(() => {
    returnFocus.current = document.activeElement;
    scrolled.current = window.scrollY;
  }, []);

  // While the tour is open the page doesn't scroll by hand; each step scrolls its own item into view.
  useEffect(() => {
    const root = document.documentElement;
    const before = { overflow: root.style.overflow, gutter: root.style.scrollbarGutter };
    root.style.overflow = "hidden";
    root.style.scrollbarGutter = "stable";
    return () => {
      root.style.overflow = before.overflow;
      root.style.scrollbarGutter = before.gutter;
    };
  }, []);

  // Each step: an example route if it needs one, the walk if it plays one, then focus on the card.
  useEffect(() => {
    if (step?.needsRoute) latest.current.ensureRoute();
    const walk = step?.walk ? window.setTimeout(() => latest.current.playWalk(), 450) : 0;
    const focus = window.setTimeout(() => primary.current?.focus({ preventScroll: true }), 120);
    return () => {
      window.clearTimeout(walk);
      window.clearTimeout(focus);
    };
  }, [step]);

  // Follow the highlighted item every frame: it may scroll, move or appear a moment late.
  const stepKey = useMemo(() => `${index}`, [index]);
  useEffect(() => {
    let frame = 0;
    let lastReveal = -Infinity;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      const el = step ? find(step.id) : null;
      let spot: Box | null = null;
      if (el) {
        // Brought into view, and again if it moves away (an example route appearing pushes it down).
        if (now - lastReveal > 450 && reveal(el, smooth)) lastReveal = now;
        const r = el.getBoundingClientRect();
        const top = Math.max(r.top - PAD, 4);
        const left = Math.max(r.left - PAD, 4);
        const bottom = Math.min(r.bottom + PAD, window.innerHeight - 4);
        const right = Math.min(r.right + PAD, window.innerWidth - 4);
        if (bottom > top && right > left) spot = { top: Math.round(top), left: Math.round(left), width: Math.round(right - left), height: Math.round(bottom - top) };
      }
      const w = card.current?.offsetWidth ?? 340;
      const h = card.current?.offsetHeight ?? 200;
      const nextLayout: Layout = { spot, card: step ? place(spot, w, h, step.prefer) : { mode: "center" } };
      setLayout((prev) => (same(prev, nextLayout) ? prev : nextLayout));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stepKey is the step
  }, [stepKey]);

  // Keys: arrows move, Escape closes; Tab stays inside the card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish();
      } else if (e.key === "ArrowRight" && index >= 0) {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft" && index >= 0) {
        e.preventDefault();
        back();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [index, next, back, finish]);
  const trap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !card.current) return;
    const items = [...card.current.querySelectorAll<HTMLElement>("button")];
    const first = items[0];
    const end = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end?.focus();
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first?.focus();
    }
  };

  const { spot, card: at } = layout;
  const cardBase =
    "fixed z-[62] rounded-lg border border-line border-t-4 border-t-gold bg-surface text-ink shadow-[0_24px_70px_rgb(8_18_33/0.45)]";

  return (
    <div className="fixed inset-0 z-[60]" data-nosnippet="">
      {/* Catches clicks while the tour is open; dims the page when nothing is highlighted. */}
      <div aria-hidden="true" className={cx("fixed inset-0", !spot && "bg-[rgb(3_22_40/0.62)]")} />
      {spot && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[61] rounded-xl outline-2 outline-offset-2 outline-gold transition-[top,left,width,height] duration-300 motion-reduce:transition-none"
          style={{ ...spot, boxShadow: "0 0 0 200vmax rgb(3 22 40 / 0.62)" }}
        />
      )}

      {step === null ? (
        <div
          ref={card}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-text"
          onKeyDown={trap}
          className={cx(cardBase, "left-1/2 top-1/2 w-[min(460px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 px-6 pb-6 pt-7 text-center sm:px-7")}
        >
          {/* The brand navy in both themes (the dark theme lightens --color-blue, which washes out the white logo). */}
          <span className="on-dark inline-block rounded-md bg-[#03416a] px-5 py-3 ring-1 ring-white/10">
            <BrandLogo />
          </span>
          <h2 id="tour-title" className="mt-4 font-display text-xl font-bold text-blue">
            Welcome to the venue guide
          </h2>
          <p id="tour-text" className="mt-2 text-sm text-ink-2">
            Find any booth, room or desk at the NewSpace Africa Conference 2027 and see the way there. A quick tour shows you how.
          </p>
          <p className="mt-3 text-xs text-ink-3">{`${steps.length} short steps, about a minute`}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button ref={primary} type="button" onClick={() => setIndex(0)} className={buttonClass("primary", "md")}>
              Start the tour
              <FaIcon icon={faArrowRight} />
            </button>
            <button type="button" onClick={finish} className={buttonClass("outline", "md")}>
              Skip for now
            </button>
          </div>
        </div>
      ) : (
        <div
          ref={card}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-text"
          onKeyDown={trap}
          style={at.mode === "float" ? { top: at.top, left: at.left } : undefined}
          className={cx(
            cardBase,
            "px-4 pb-3.5 pt-4 transition-[top,left] duration-300 motion-reduce:transition-none sm:px-5",
            at.mode === "center" && "left-1/2 top-1/2 w-[min(340px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2",
            at.mode === "float" && "w-[min(340px,calc(100vw-24px))]",
            (at.mode === "dock-top" || at.mode === "dock-bottom") && "inset-x-3 mx-auto max-w-[560px]",
            at.mode === "dock-top" && "top-[calc(12px+env(safe-area-inset-top))]",
            at.mode === "dock-bottom" && "bottom-[calc(12px+env(safe-area-inset-bottom))]"
          )}
        >
          <button
            type="button"
            onClick={finish}
            aria-label="Close the tour"
            className="absolute right-1.5 top-1.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <FaIcon icon={faXmark} />
          </button>
          <div className="flex items-center gap-2.5 pr-10 text-[11px] font-bold uppercase tracking-wider text-ink-3">
            <span>How to use the guide</span>
            <span className="tabular-nums text-gold-hover">{`${index + 1} of ${steps.length}`}</span>
          </div>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {steps.map((s, i) => (
              <i
                key={`${s.id}-${i}`}
                className={cx(
                  "h-1.5 rounded-full transition-[width,background-color] duration-200",
                  i === index ? "w-[18px] bg-gold" : i < index ? "w-1.5 bg-gold/45" : "w-1.5 bg-line-strong"
                )}
              />
            ))}
          </div>
          <h2 id="tour-title" className="mt-2 pr-6 font-display text-base font-bold text-blue">
            {step.title}
          </h2>
          <p id="tour-text" className="mt-1 text-sm leading-relaxed text-ink-2">
            {step.text}
          </p>
          <div className="mt-3.5 flex items-center gap-2">
            <button type="button" onClick={finish} className="mr-auto min-h-9 px-0.5 text-xs text-ink-3 underline underline-offset-2 hover:text-ink">
              Skip tour
            </button>
            <button type="button" onClick={back} className={buttonClass("outline", "sm")}>
              Back
            </button>
            <button ref={primary} type="button" onClick={next} className={buttonClass("primary", "sm")}>
              {last ? "Done" : "Next"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
