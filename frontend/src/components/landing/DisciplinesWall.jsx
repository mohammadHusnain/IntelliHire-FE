import { useCallback, useRef, useState } from "react";
import CvTray from "./CvTray";
import { ROLE_COUNT } from "./landingRoles";
import SplitHeading from "./motion/SplitHeading";
import OpenRow from "./OpenRow";
import RolePopup from "./RolePopup";
import SectionPill from "./SectionPill";
import { ROLE_CATEGORIES } from "@/data/rolesData";

const COUNTS = ROLE_CATEGORIES.map((c) => c.roles.length);

export default function DisciplinesWall() {
  const [open, setOpen] = useState(0);
  const [over, setOver] = useState(null); // the field or card pointed at, in the list or in the tray
  const [popup, setPopup] = useState(null);
  const trigger = useRef(null);
  const shown = over ?? { field: open };
  const { category, roles } = ROLE_CATEGORIES[shown.field];

  const openRole = (field, card) => {
    trigger.current = document.activeElement;
    setPopup({ name: ROLE_CATEGORIES[field].roles[card], category: ROLE_CATEGORIES[field].category });
  };
  const close = useCallback(() => setPopup(null), []);
  const restoreFocus = useCallback(() => trigger.current?.focus({ preventScroll: true }), []);

  return (
    <section id="disciplines" className="py-20 sm:py-28">
      <div className="lp-container grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-y-16">
        <div>
          <SectionPill className="mb-6">Coverage</SectionPill>
          <SplitHeading className="lp-h2" lines={[`${COUNTS.length} disciplines,`, `${ROLE_COUNT} roles`]} dot />
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="lg:sticky lg:top-28">
            <CvTray counts={COUNTS} shown={shown} onOver={setOver} onPick={({ field, card }) => (card === undefined ? setOpen(field) : openRole(field, card))} className="mx-auto max-w-[34rem] lg:max-w-none" />
            <p aria-hidden className="mt-2 flex items-baseline justify-between gap-6 text-[15px]">
              <span className="truncate text-[20px] font-medium tracking-[-0.015em] text-ink">{roles[shown.card] ?? category}</span>
              <span className="shrink-0">{shown.card === undefined ? `${roles.length} roles` : category}</span>
            </p>
          </div>
        </div>
        <div>
          {ROLE_CATEGORIES.map((field, f) => (
            <OpenRow
              key={field.category}
              open={open === f}
              onToggle={() => setOpen(f)}
              onMouseEnter={() => setOver({ field: f })}
              onMouseLeave={() => setOver(null)}
              lead={<span className="w-10 text-[15px] tabular-nums text-[var(--grey-500)]">{field.roles.length}</span>}
              title={field.category}
              className="py-4 text-[24px] font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[28px]"
            >
              <ul className="pb-6 pl-14">
                {field.roles.map((role, card) => (
                  <li key={role}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => openRole(f, card)}
                      onMouseEnter={() => setOver({ field: f, card })}
                      onMouseLeave={() => setOver({ field: f })}
                      onFocus={() => setOver({ field: f, card })}
                      onBlur={() => setOver(null)}
                      className="py-1.5 text-left text-[18px] leading-[1.4] text-[var(--grey-700)] decoration-[var(--orange)] decoration-2 underline-offset-4 hover:text-ink hover:underline"
                    >
                      {role}
                    </button>
                  </li>
                ))}
              </ul>
            </OpenRow>
          ))}
        </div>
      </div>
      <RolePopup role={popup} onClose={close} onExited={restoreFocus} fromCard={false} />
    </section>
  );
}
