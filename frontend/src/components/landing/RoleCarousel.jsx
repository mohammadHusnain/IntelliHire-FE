import { useCallback, useEffect, useRef, useState } from "react";
import { m } from "motion/react";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import SplitHeading from "./motion/SplitHeading";
import RolePopup from "./RolePopup";
import SectionPill from "./SectionPill";
import WorkSample from "./worksamples/WorkSample";
import { CAROUSEL_ROLES, sampleQuestions } from "./landingRoles";
import { SPRING_POPUP } from "@/lib/motion";

// Each card shows a question written for the role, and no two cards show the same one.
const used = new Set();
const CARDS = CAROUSEL_ROLES.map((role) => {
  const [, ...own] = sampleQuestions(role.name).map((q) => q.text);
  const question = own.find((q) => !used.has(q)) ?? own[0];
  used.add(question);
  return { ...role, question };
});

function RoleCard({ role, onOpen }) {
  return (
    <m.button
      type="button"
      layoutId={`role-card-${role.name}`}
      transition={SPRING_POPUP}
      style={{ borderRadius: 12 }}
      onClick={(e) => onOpen(role, e.currentTarget)}
      aria-haspopup="dialog"
      className="lp-role flex h-full w-full flex-col p-4 text-left sm:p-5"
    >
      <m.span layoutId={`role-art-${role.name}`} transition={SPRING_POPUP} style={{ borderRadius: 8 }} className="block w-full overflow-hidden bg-[var(--panel)]">
        <WorkSample role={role.name} className="block w-full" />
      </m.span>
      <span className="mt-5 text-[24px] font-medium leading-[1.15] tracking-[-0.02em] text-ink">{role.name}</span>
      <span className="mt-2 text-[16px] leading-[1.45]">{role.question}</span>
      <span className="mt-auto flex items-end justify-between pt-6">
        <span className="text-[15px] text-[var(--grey-500)]">{role.category}</span>
        <span className="lp-round">
          <Plus size={20} strokeWidth={1.75} aria-hidden />
        </span>
      </span>
    </m.button>
  );
}

function ArrowButton({ icon: Icon, ...props }) {
  return (
    <button type="button" className="lp-arrow" {...props}>
      <Icon size={20} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

export default function RoleCarousel() {
  const rail = useRef(null);
  const trigger = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startLeft: 0, lastX: 0, lastT: 0, v: 0 });
  const [edge, setEdge] = useState({ start: true, end: false });
  const [selected, setSelected] = useState(null);

  const updateEdge = useCallback(() => {
    const s = rail.current;
    if (!s) return; // a last size report can arrive after the page has gone
    const start = s.scrollLeft < 4;
    const end = s.scrollLeft + s.clientWidth >= s.scrollWidth - 4;
    setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
  }, []);

  useEffect(() => {
    const ro = new ResizeObserver(updateEdge);
    ro.observe(rail.current);
    return () => ro.disconnect();
  }, [updateEdge]);

  /** Distance from one card to the next. */
  const stride = () => {
    const [a, b] = rail.current.querySelectorAll("li");
    return b.offsetLeft - a.offsetLeft;
  };
  const scrollTo = (left) => {
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    rail.current.scrollTo({ left, behavior: calm ? "auto" : "smooth" });
  };
  // Moves by a screenful, keeping one card in view for context.
  const page = (dir) => {
    const step = stride();
    const cards = Math.max(1, Math.floor(rail.current.clientWidth / step) - 1);
    scrollTo((Math.round(rail.current.scrollLeft / step) + dir * cards) * step);
  };

  // Touch and trackpads scroll natively; this adds dragging with a mouse.
  const onPointerDown = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    Object.assign(drag.current, { active: true, moved: false, startX: e.clientX, startLeft: rail.current.scrollLeft, lastX: e.clientX, lastT: performance.now(), v: 0 });
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d.active) return;
    const dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      rail.current.style.scrollSnapType = "none";
      rail.current.setPointerCapture(e.pointerId);
    }
    rail.current.scrollLeft = d.startLeft - dx;
    const now = performance.now();
    if (now > d.lastT) d.v = (e.clientX - d.lastX) / (now - d.lastT);
    d.lastX = e.clientX;
    d.lastT = now;
  };
  const onPointerUp = () => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) return;
    const step = stride();
    // A flick carries on for two cards at most, then settles on one.
    const carry = Math.max(-2 * step, Math.min(2 * step, -d.v * 280));
    const left = Math.round((rail.current.scrollLeft + carry) / step) * step;
    rail.current.style.scrollSnapType = "";
    scrollTo(left);
    // The click that ends a drag must not open a card.
    setTimeout(() => {
      d.moved = false;
    }, 0);
  };

  const open = useCallback((role, el) => {
    if (drag.current.moved) return;
    trigger.current = el;
    setSelected(role);
  }, []);
  const close = useCallback(() => setSelected(null), []);
  const restoreFocus = useCallback(() => trigger.current?.focus({ preventScroll: true }), []);

  return (
    <section id="roles" className="scroll-mt-[72px] py-20 sm:py-28">
      <div className="lp-container flex items-end justify-between gap-8">
        <div className="min-w-0">
          <SectionPill className="mb-6">Roles</SectionPill>
          <SplitHeading className="lp-h2" lines={["Every role has", "its own interview"]} dot />
          <p className="mt-6 max-w-[34rem] text-balance text-[18px] leading-[1.5]">
            The questions change with the job. Open a card to see a few samples.
          </p>
        </div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <ArrowButton icon={ArrowLeft} aria-label="Previous roles" onClick={() => page(-1)} disabled={edge.start} />
          <ArrowButton icon={ArrowRight} aria-label="Next roles" onClick={() => page(1)} disabled={edge.end} />
        </div>
      </div>

      <m.div
        layoutScroll
        ref={rail}
        onScroll={updateEdge}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="lp-rail no-scrollbar mt-10 sm:mt-12"
      >
        <ul aria-label="Roles" className="flex w-max select-none items-stretch gap-4">
          {CARDS.map((role) => (
            <li key={role.name} className="w-[290px] snap-start sm:w-[380px]">
              <RoleCard role={role} onOpen={open} />
            </li>
          ))}
        </ul>
      </m.div>

      <RolePopup role={selected} onClose={close} onExited={restoreFocus} />
    </section>
  );
}
