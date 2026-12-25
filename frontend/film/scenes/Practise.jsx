import CvTray from "@/components/landing/CvTray";
import { ROLE_COUNT } from "@/components/landing/landingRoles";
import { ROLE_CATEGORIES } from "@/data/rolesData";
import { Title } from "../parts";
import { inOut, rise, run } from "../time";

const COUNTS = ROLE_CATEGORIES.map((c) => c.roles.length);
const nothing = () => {};
// Which field, or which card in it, stands up in the drawer, and from when.
const UP = [[25.75, { field: 1 }], [26.35, { field: 1, card: 3 }], [26.95, { field: 3, card: 2 }]];
const FIRST = { field: 0 };

/** 8. The orange room: candidates practise first. The drawer has one card for every role. */
export default function Practise({ t, L: { practise, W, H } }) {
  const shown = UP.findLast(([from]) => t >= from)?.[1] ?? FIRST;
  const [x, y, w] = practise.tray;
  const [up, end] = [run(t, 25.2, 0.9), 27.45];
  const off = run(t, end, 0.3, inOut);
  return (
    <>
      <Title t={t} at={25.25} end={end} lines={[`${ROLE_COUNT} roles`, "to practise"]} xy={practise.title} size={practise.size} />
      <p className="f-lead f-at" style={{ left: practise.sub[0], top: practise.sub[1], ...rise(t, 25.65, end) }}>Candidates practise first,<br />with an AI interviewer.</p>
      {/* Always there, only unseen: the drawer needs a moment to set itself up. */}
      <div className="f-at" style={{ left: x, top: y, width: w, opacity: up * (1 - off), transform: `translateY(${(1 - up) * (W > H ? 160 : 120)}px)` }}>
        <CvTray counts={COUNTS} shown={shown} onOver={nothing} onPick={nothing} />
      </div>
    </>
  );
}
