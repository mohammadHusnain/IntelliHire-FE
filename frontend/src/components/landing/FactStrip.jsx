import { ROLE_CATEGORIES } from "@/data/rolesData";
import DriftStrip from "./DriftStrip";
import { ROLE_COUNT } from "./landingRoles";

// Each figure is one the product itself works with (backend settings and default plans), not a customer result.
const FACTS = [
  [ROLE_COUNT, "roles covered"],
  [ROLE_CATEGORIES.length, "fields"],
  [3, "scored stages: CV, screening, technical"],
  ["3 min", "for a practice call"],
  [5, "practice interviews a day"],
  ["7 days", "to start an interview"],
  [50, "CV analyses a month on Free"],
].map(([figure, label]) => ({ key: label, figure, label }));

export default function FactStrip() {
  return (
    <section aria-label="Facts about the product" className="border-y border-[var(--line)] py-10 sm:py-14">
      <DriftStrip
        label="Facts about the product, not customer results"
        what="the facts"
        seconds={60}
        items={FACTS}
        render={({ figure, label }) => (
          <p className="flex items-end gap-3 whitespace-nowrap pr-14 text-ink sm:pr-20">
            <span className="text-[56px] font-medium leading-[0.9] tracking-[-0.045em] sm:text-[88px]">{figure}</span>
            <span className="pb-1 text-[15px]">{label}</span>
          </p>
        )}
      />
    </section>
  );
}
