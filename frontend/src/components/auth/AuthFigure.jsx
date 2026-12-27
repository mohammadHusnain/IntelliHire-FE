import { useEffect, useState } from "react";
import CvTray from "@/components/landing/CvTray";
import { ROLE_COUNT } from "@/components/landing/landingRoles";
import { Applicants } from "@/components/landing/panels/company";
import ProductPanel from "@/components/landing/ProductPanel";
import { ROLE_CATEGORIES } from "@/data/rolesData";
import useReducedMotion from "@/hooks/useReducedMotion";
import { CandidateCard, CompanyCard } from "./AccountCard";

const COUNTS = ROLE_CATEGORIES.map((c) => c.roles.length);
const LAP = 4200; // the drawer shows itself once, in less than five seconds
const nothing = () => {};

/** Where a role's card is in the drawer; null for no role. */
function placeOf(role) {
  const field = ROLE_CATEGORIES.findIndex((c) => c.roles.includes(role));
  return field < 0 ? null : { field, card: ROLE_CATEGORIES[field].roles.indexOf(role) };
}

/** The drawer of roles. The card of the chosen `role` stands up; a card can also be picked here. Untouched, it first goes through its fields once. */
function RoleDrawer({ role, onRole = nothing }) {
  const reduced = useReducedMotion();
  const [over, setOver] = useState(null);
  const [touched, setTouched] = useState(false);
  const [stop, setStop] = useState(0);
  const chosen = over ?? placeOf(role);
  const touring = !chosen && !touched && !reduced && stop < COUNTS.length;

  useEffect(() => {
    if (!touring) return;
    const timer = setTimeout(() => setStop((n) => n + 1), stop ? LAP / COUNTS.length : 900);
    return () => clearTimeout(timer);
  }, [touring, stop]);

  const shown = chosen ?? { field: touring ? stop : 0 };
  const { category, roles } = ROLE_CATEGORIES[shown.field];
  const name = roles[shown.card];
  const onOver = (slot) => {
    setTouched(true);
    setOver(slot);
  };
  return (
    <div className="auth-drawer auth-scene" aria-hidden="true">
      <CvTray counts={COUNTS} shown={shown} onOver={onOver} onPick={({ field, card }) => card !== undefined && onRole(ROLE_CATEGORIES[field].roles[card])} />
      <p className="flex items-baseline justify-between gap-6 text-[15px]">
        <span className="truncate text-[20px] font-medium tracking-[-0.015em] text-ink">{name ?? category}</span>
        <span className="shrink-0">{name ? category : `${roles.length} of ${ROLE_COUNT} roles`}</span>
      </p>
    </div>
  );
}

/** What stands beside the form: the drawer of roles, the card being filled in, or for a company the shortlist it will get. */
export default function AuthFigure({ show = "drawer", person, company, stamped, role, onRole }) {
  if (show === "candidate") return <CandidateCard person={person} stamped={stamped} />;
  if (show === "company") return <CompanyCard company={company} />;
  if (show === "applicants") {
    return (
      <ProductPanel label="Five applicants for one role, in order of their CV score." className="auth-scene">
        <Applicants />
      </ProductPanel>
    );
  }
  return <RoleDrawer role={role} onRole={onRole} />;
}
