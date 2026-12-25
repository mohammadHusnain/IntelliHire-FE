import { useEffect, useId, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { X } from "lucide-react";
import PillButton from "./PillButton";
import SectionPill from "./SectionPill";
import { WORK_SAMPLES } from "./worksamples";
import WorkSample from "./worksamples/WorkSample";
import { sampleQuestions } from "./landingRoles";
import { INTERVIEW_TYPES, skillsForRole } from "@/lib/interview/questionBank";
import { SPRING_POPUP, tween } from "@/lib/motion";
import { lockScroll } from "@/lib/scrollLock";

const FOCUSABLE = 'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])';

function Dialog({ role, onClose, fromCard }) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = useId();
  const questions = useMemo(() => sampleQuestions(role.name, 3), [role.name]);
  const skills = useMemo(() => skillsForRole(role.name).slice(0, 8), [role.name]);

  useEffect(() => {
    const unlock = lockScroll();
    closeRef.current?.focus({ preventScroll: true });

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && panelRef.current) {
        const items = [...panelRef.current.querySelectorAll(FOCUSABLE)];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      unlock();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center sm:p-6">
      <m.div
        aria-hidden
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={tween(0.25)}
        className="absolute inset-0 bg-ink/50"
      />
      <m.div
        ref={panelRef}
        {...(fromCard ? { layoutId: `role-card-${role.name}` } : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 12 } })}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        transition={SPRING_POPUP}
        style={{ borderRadius: 16 }}
        className="relative flex max-h-[calc(100dvh-24px)] w-full max-w-2xl flex-col overflow-hidden bg-white sm:max-h-[min(820px,calc(100dvh-48px))]"
      >
        {WORK_SAMPLES.has(role.name) && (
          <m.div {...(fromCard && { layoutId: `role-art-${role.name}` })} transition={SPRING_POPUP} className="lp-popup-art shrink-0 bg-[var(--panel)]">
            <WorkSample role={role.name} play className="mx-auto block h-full" />
          </m.div>
        )}
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: tween(0.3, 0.12) }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 px-6 pt-6 sm:px-8">
            <SectionPill>{role.category}</SectionPill>
            <h3 id={titleId} className="mt-4 pr-12 text-[28px] font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[36px]">
              {role.name}
            </h3>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close role preview" className="lp-round absolute right-4 top-4 bg-white">
              <X size={20} strokeWidth={1.75} aria-hidden />
            </button>
          </div>

          <div tabIndex={0} role="region" aria-label="Sample questions" className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-5 focus-visible:-outline-offset-2 sm:px-8 sm:pb-8">
            <p className="text-[15px]">Sample questions at mid level</p>
            <ol className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {questions.map((q) => (
                <li key={q.id} className="py-4">
                  <p className="text-[18px] leading-[1.45] text-ink">{q.text}</p>
                  <p className="mt-1 text-[15px] text-[var(--grey-500)]">
                    {INTERVIEW_TYPES.find((t) => t.id === q.kind)?.title ?? "General"}
                  </p>
                </li>
              ))}
            </ol>

            <p className="mt-6 text-[15px]">Skills this role is assessed on</p>
            <p className="mt-1 text-[17px] leading-[1.5] text-ink">{skills.join(", ")}</p>
          </div>

          <div className="flex shrink-0 items-center gap-6 border-t border-[var(--line)] px-6 py-4 sm:px-8">
            <PillButton to={`/register?role=individual&target=${encodeURIComponent(role.name)}`} arrow className="flex-1 sm:flex-none">
              Practise this interview
            </PillButton>
            <button type="button" onClick={onClose} className="hidden h-12 text-[15px] font-medium text-ink underline-offset-4 hover:underline sm:block">
              Keep browsing
            </button>
          </div>
        </m.div>
      </m.div>
    </div>
  );
}

/** `fromCard`: grows out of the role's card in the carousel. Otherwise it rises into place. */
export default function RolePopup({ role, onClose, onExited, fromCard = true }) {
  return createPortal(
    <div className="landing-theme">
      <AnimatePresence onExitComplete={onExited}>{role && <Dialog key={role.name} role={role} onClose={onClose} fromCard={fromCard} />}</AnimatePresence>
    </div>,
    document.body,
  );
}
