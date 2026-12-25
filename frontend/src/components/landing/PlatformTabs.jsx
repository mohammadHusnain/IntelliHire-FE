import { useEffect, useRef, useState } from "react";
import PillButton from "./PillButton";
import ProductPanel from "./ProductPanel";
import SectionPill from "./SectionPill";
import StackedCards from "./StackedCards";
import SplitHeading from "./motion/SplitHeading";
import { ROLE_COUNT } from "./landingRoles";
import { Applicants, Evaluation, LiveInterview } from "./panels/company";
import { Community, Feedback, PracticeRoom } from "./panels/candidate";
import { SECTION_EVENT } from "@/hooks/useSectionNav";

// The tabs' ids are also link targets: /#for-candidates opens that side.
const SIDES = [
  {
    id: "for-companies",
    tab: "For companies",
    title: "Screen hundreds of applicants without losing the human judgement.",
    cta: { to: "/register?role=company", label: "Create a company account" },
    cards: [
      { key: "cv", pill: "CV analysis", title: "AI reads every CV", desc: "Skills, projects and experience are extracted and scored against your requirements.", points: [["Skills", "matched to the ones you ask for"], ["Projects", "read for what was really built"], ["Experience", "counted in years for the role"]], Panel: Applicants, label: "Five applicants ranked by CV match." },
      { key: "rounds", pill: "AI interviews", title: "AI runs the first rounds", desc: "Shortlisted candidates complete AI screening and technical interviews on their own time.", points: [["Screening", "communication, motivation, role understanding"], ["Technical", "questions made from each candidate's CV"]], Panel: LiveInterview, label: "A technical interview in progress, with the question and the candidate's answer." },
      { key: "report", pill: "Evaluation", title: "One report per candidate", desc: "Structured reports compare candidates side by side. Your team makes the call.", points: [["CV match", "with both interview scores beside it"], ["Strengths", "what the answers showed"], ["Risks", "what to ask about in person"]], Panel: Evaluation, label: "A candidate's report: CV match 90, screening 80, technical 85, overall 85, and the team's decision." },
    ],
  },
  {
    id: "for-candidates",
    tab: "For candidates",
    title: "Walk into every interview having already rehearsed it.",
    cta: { to: "/register?role=individual", label: "Start practising free" },
    cards: [
      { key: "practice", pill: "Practice", title: "Practise with an AI interviewer", desc: "Answer out loud in a realistic interview room, at any hour.", points: [["Spoken", "you talk, it listens and asks back"], ["Role-specific", `questions for ${ROLE_COUNT} roles`]], Panel: PracticeRoom, label: "The practice room, with your microphone on and the conversation written out." },
      { key: "feedback", pill: "Feedback", title: "A scored report", desc: "Communication, answer structure, confidence and technical relevance, plus specific ways to improve.", points: [["Strengths", "what to keep doing"], ["Focus areas", "what to sharpen first"], ["Action plan", "what to do before you try again"]], Panel: Feedback, label: "A practice report with an overall score of 77 and four skill scores." },
      { key: "communities", pill: "Communities", title: "Talent communities", desc: "Connect with companies and peers in focused university, skill and alumni groups.", points: [["University", "people from your campus"], ["Skills", "people who work with the same tools"], ["Alumni", "people who are a few years ahead"]], Panel: Community, label: "An invitation to a community, and an internship posted in it." },
    ],
  },
];
const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const sideOf = (id) => SIDES.findIndex((side) => side.id === id);

function ProductCard({ card: { pill, title, desc, points, Panel, label } }) {
  return (
    <article className="flex h-full flex-col gap-6 p-4 sm:p-5 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
      <div className="order-last flex flex-col items-start p-1 pt-0 lg:order-none lg:p-3">
        <SectionPill>{pill}</SectionPill>
        <h3 className="mt-5 text-[28px] font-medium leading-[1.08] tracking-[-0.03em] text-ink text-balance sm:text-[36px] lg:text-[clamp(2.75rem,3.9vw,3.5rem)] lg:leading-[1.02]">{title}</h3>
        <p className="mt-4 max-w-[26rem] text-[17px] leading-[1.5] lg:text-[18px]">{desc}</p>
        <dl className="mt-6 flex w-full flex-1 flex-col divide-y divide-[var(--line)] border-t border-[var(--line)] leading-[1.35] lg:mt-8">
          {points.map(([name, what]) => <div key={name} className="flex flex-1 flex-col justify-center py-3 lg:py-2"><dt className="text-[17px] font-medium text-ink lg:text-[19px]">{name}</dt><dd className="text-[15px] lg:text-[16px]">{what}</dd></div>)}
        </dl>
      </div>
      <ProductPanel label={label}>
        <Panel />
      </ProductPanel>
    </article>
  );
}

export default function PlatformTabs() {
  const [active, setActive] = useState(() => Math.max(0, sideOf(window.location.hash.slice(1))));
  const tabs = useRef([]);
  const side = SIDES[active];

  useEffect(() => {
    const open = (e) => {
      const next = sideOf(e.detail);
      if (next >= 0) setActive(next);
    };
    window.addEventListener(SECTION_EVENT, open);
    return () => window.removeEventListener(SECTION_EVENT, open);
  }, []);

  const onKeyDown = (e) => {
    const next = e.key === "Home" ? 0 : e.key === "End" ? SIDES.length - 1 : STEP[e.key] && (active + STEP[e.key] + SIDES.length) % SIDES.length;
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next].focus();
  };

  return (
    <section id="platform" className="py-20 sm:py-28">
      <div className="lp-container">
        <SectionPill className="mb-6">Platform</SectionPill>
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SplitHeading className="lp-h2" lines={["One platform,", "both sides"]} dot />
          <div role="tablist" aria-label="Who it is for" onKeyDown={onKeyDown} className="lp-tabs">
            <span aria-hidden className="lp-tabs-thumb" style={{ transform: `translateX(${active * 100}%)` }} />
            {SIDES.map(({ id, tab }, n) => (
              <button
                key={id}
                id={id}
                ref={(el) => { tabs.current[n] = el; }}
                type="button"
                role="tab"
                aria-selected={n === active}
                aria-controls="platform-panel"
                tabIndex={n === active ? 0 : -1}
                onClick={() => setActive(n)}
                className="lp-tab"
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div role="tabpanel" id="platform-panel" aria-labelledby={side.id} className="mt-8">
          <div className="mb-10 flex flex-col items-start gap-6 sm:mb-12 lg:flex-row lg:items-center lg:justify-between">
            <p className="max-w-[34rem] text-balance text-[18px] leading-[1.5]">{side.title}</p>
            <PillButton to={side.cta.to} arrow>{side.cta.label}</PillButton>
          </div>
          <StackedCards key={side.id} items={side.cards} render={(card) => <ProductCard card={card} />} />
        </div>
      </div>
    </section>
  );
}
