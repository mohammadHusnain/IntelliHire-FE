import { lazy, Suspense, useRef, useState } from "react";
import { ROLE_CATEGORIES } from "@/data/rolesData";
import DriftStrip from "./DriftStrip";
import { ROLE_COUNT } from "./landingRoles";

const RolePopup = lazy(() => import("./RolePopup"));
const ROLES = ROLE_CATEGORIES.flatMap(({ category, roles }) => roles.map((name) => ({ key: name, name, category })));

/** Every role by name. A click opens its sample questions. */
export default function RoleStrip() {
  const [role, setRole] = useState(null);
  const [used, setUsed] = useState(false);
  const opener = useRef(null);

  const open = (e, item) => {
    opener.current = e.currentTarget;
    setUsed(true);
    setRole(item);
  };

  return (
    <section aria-label="All roles" className="relative bg-[var(--paper)] py-6">
      <a href="#roles" className="lp-skip sr-only focus:not-sr-only">Skip the list of roles</a>
      <DriftStrip
        label={`${ROLE_COUNT} roles you can practise for`}
        what="the list of roles"
        seconds={130}
        items={ROLES}
        render={(item, copy) => (
          <button type="button" tabIndex={copy ? -1 : undefined} onClick={(e) => open(e, item)} className="lp-strip-link">
            {item.name}
          </button>
        )}
      />
      {used && (
        <Suspense fallback={null}>
          <RolePopup role={role} fromCard={false} onClose={() => setRole(null)} onExited={() => opener.current?.focus({ preventScroll: true })} />
        </Suspense>
      )}
    </section>
  );
}
