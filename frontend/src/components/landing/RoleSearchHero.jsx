import { useState } from "react";
import SplitHeading from "./motion/SplitHeading";
import AnimatedUnderline from "./motion/AnimatedUnderline";
import HeroVisual from "./HeroVisual";
import RoleSearch from "./RoleSearch";
import { ALL_ROLES } from "@/data/rolesData";

export default function RoleSearchHero() {
  const [role, setRole] = useState(null);

  return (
    <section id="top" className="lp-hero relative z-10">
      <div className="lp-container flex flex-col items-center text-center">
        <SplitHeading as="h1" trigger="mount" className="lp-display" lines={["Interviews that", "find real talent"]} dot />
        <p className="relative z-[2] mt-6 max-w-[27rem] text-balance text-[18px] leading-[1.5] text-ink">
          Practise the interview for the role you want, or let AI run your first rounds.
        </p>
        <div className="relative z-[3] mt-7 w-full max-w-[34rem]">
          <RoleSearch onPreview={setRole} />
        </div>
        <p className="relative z-[2] mt-5 text-[15px] text-ink">
          Hiring?{" "}
          <AnimatedUnderline to="/register?role=company" className="py-0.5">
            Post a role
          </AnimatedUnderline>
        </p>
      </div>
      <HeroVisual picked={role ? ALL_ROLES.indexOf(role) : null} role={role} />
    </section>
  );
}
