import { useState } from "react";
import SplitHeading from "./motion/SplitHeading";
import AnimatedUnderline from "./motion/AnimatedUnderline";
import OpenRow from "./OpenRow";
import SectionPill from "./SectionPill";

const FAQS = [
  { q: "What is IntelliHire?", a: "An AI interview and recruitment platform with two sides. Candidates practise role-specific mock interviews and get detailed feedback. Companies run an AI-assisted hiring pipeline, from CV analysis through screening and technical interviews to a structured evaluation report." },
  { q: "Does the AI decide who gets hired?", a: "No. The AI analyses, scores and recommends, but every shortlist and hiring decision is reviewed and made by your team. Reports explain each score so recruiters can agree, question or override it." },
  { q: "How does the hiring pipeline work?", a: "You create a role and share its generated application link. IntelliHire analyses each CV against your requirements, invites the strongest matches to an AI screening interview, then a CV-personalised technical interview, and compiles everything into one report per candidate." },
  { q: "What do candidates get from mock interviews?", a: "A realistic interview for the exact role they want, followed by feedback on communication, confidence and technical relevance, with clear strengths, weaknesses and suggestions for improvement." },
  { q: "What are talent communities?", a: "Focused groups such as university cohorts, alumni networks or skill-based pools, where companies can share opportunities with the right audience and build a long-term hiring pipeline. It is a professional network, not a social feed." },
  { q: "How quickly can a company get started?", a: "Create a company account in a couple of minutes. Each new company is reviewed before it can post roles; once approved, you can publish your first role straight away." },
];

export default function FaqSection() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="py-20 sm:py-28">
      <div className="lp-container grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionPill className="mb-6">FAQ</SectionPill>
          <SplitHeading className="lp-h2 lp-h2-side" lines={["Questions,", "answered"]} dot />
          <p className="mt-6 max-w-[26rem] text-balance text-[18px] leading-[1.5]">Everything you need to know before your first interview or your first role.</p>
          <AnimatedUnderline to="/register" className="mt-6 inline-block py-0.5 text-[17px]">Start free</AnimatedUnderline>
        </div>
        <div>
          {FAQS.map(({ q, a }, n) => (
            <OpenRow key={q} open={open === n} onToggle={() => setOpen(open === n ? -1 : n)} title={q} className="py-6 text-[22px] font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[30px] sm:tracking-[-0.025em]">
              <p className="max-w-[40rem] pb-8 pr-14 text-[18px] leading-[1.55]">{a}</p>
            </OpenRow>
          ))}
        </div>
      </div>
    </section>
  );
}
