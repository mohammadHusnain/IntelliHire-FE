import { memo } from "react";
import { m } from "motion/react";
import { Plus } from "lucide-react";
import WorkSample from "./worksamples/WorkSample";
import { at } from "./panels/at";
import { SPRING_POPUP } from "@/lib/motion";

/** Where the pointer came in, so the ink can spread from there. */
const inkFrom = (e) => {
  const art = e.currentTarget.querySelector(".lp-role-art").getBoundingClientRect();
  e.currentTarget.style.setProperty("--ix", `${e.clientX - art.left}px`);
  e.currentTarget.style.setProperty("--iy", `${e.clientY - art.top}px`);
};

/**
 * One role. While it is `live` its question is asked: ink runs over the picture, the picture plays, the words come in one by one.
 * `opened`: it has become the popup. Its place on the page is measured only when that changes, not each time something is drawn.
 */
export default memo(function RoleCard({ role, n, live, opened, onOpen, onPoint }) {
  const point = () => onPoint(n);
  return (
    <m.button
      type="button"
      layoutId={`role-card-${role.name}`}
      layoutDependency={opened}
      transition={SPRING_POPUP}
      style={{ borderRadius: 12 }}
      data-live={live}
      onClick={(e) => onOpen(role, e.currentTarget)}
      onFocus={point}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        if (!live) inkFrom(e);
        point();
      }}
      aria-haspopup="dialog"
      className="lp-role flex h-full w-full flex-col p-4 text-left sm:p-5"
    >
      <m.span layoutId={`role-art-${role.name}`} layoutDependency={opened} transition={SPRING_POPUP} style={{ borderRadius: 8 }} className="lp-role-art relative block w-full overflow-hidden bg-[var(--panel)]">
        <span aria-hidden className="lp-ink" />
        <WorkSample role={role.name} className="relative block w-full" />
      </m.span>
      <span className="mt-5 text-[24px] font-medium leading-[1.15] tracking-[-0.02em] text-ink">{role.name}</span>
      <span className="mt-2 text-[16px] leading-[1.45]">
        {role.question.split(" ").map((word, i) => (
          <span key={i} className="lp-say" style={at(260 + i * 55)}>{`${word} `}</span>
        ))}
      </span>
      <span className="mt-auto flex items-end justify-between pt-6">
        <span className="flex items-center gap-3 text-[15px] text-[var(--grey-500)]">
          {role.category}
          <span aria-hidden className="lp-voice">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</span>
        </span>
        <span className="lp-round">
          <Plus size={20} strokeWidth={1.75} aria-hidden />
        </span>
      </span>
    </m.button>
  );
});
