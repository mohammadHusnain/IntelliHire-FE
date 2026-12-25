import { useState } from "react";
import CvTray from "@/components/landing/CvTray";
import { ROLE_COUNT } from "@/components/landing/landingRoles";
import { Applicants } from "@/components/landing/panels/company";
import ProductPanel from "@/components/landing/ProductPanel";
import { ROLE_CATEGORIES } from "@/data/rolesData";

const COUNTS = ROLE_CATEGORIES.map((c) => c.roles.length);
const nothing = () => {};

/** Where a role's card is in the drawer. Without a role the first field stands up. */
function placeOf(role) {
  const field = ROLE_CATEGORIES.findIndex((c) => c.roles.includes(role));
  return field < 0 ? { field: 0 } : { field, card: ROLE_CATEGORIES[field].roles.indexOf(role) };
}

/** The drawer of roles. The card of the chosen `role` stands up; a card can also be picked here. */
function RoleDrawer({ role, onRole = nothing }) {
  const [over, setOver] = useState(null);
  const shown = over ?? placeOf(role);
  const { category, roles } = ROLE_CATEGORIES[shown.field];
  const name = roles[shown.card];
  return (
    <div className="auth-drawer" aria-hidden="true">
      <CvTray counts={COUNTS} shown={shown} onOver={setOver} onPick={({ field, card }) => card !== undefined && onRole(ROLE_CATEGORIES[field].roles[card])} />
      <p className="flex items-baseline justify-between gap-6 text-[15px]">
        <span className="truncate text-[20px] font-medium tracking-[-0.015em] text-ink">{name ?? category}</span>
        <span className="shrink-0">{name ? category : `${roles.length} of ${ROLE_COUNT} roles`}</span>
      </p>
    </div>
  );
}

/** What stands beside the form: the drawer of roles, or for a company the shortlist it will get. */
export default function AuthFigure({ company = false, role, onRole }) {
  if (!company) return <RoleDrawer role={role} onRole={onRole} />;
  return (
    <ProductPanel label="Five applicants for one role, in order of their CV score." className="animate-fade-in !px-0">
      <Applicants />
    </ProductPanel>
  );
}
