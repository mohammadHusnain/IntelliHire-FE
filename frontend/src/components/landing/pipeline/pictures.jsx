import { Check } from "lucide-react";
import { Wave } from "../panels/parts";
import Count from "../motion/Count";
import { at } from "../panels/at";
import { APPLICANTS, OVERALL, ROUNDS } from "../panels/sampleHire";

const Chip = ({ children, strong, delay = 0 }) => <span className={`relay-chip ws-in ${strong ? "relay-chip-strong" : ""}`} style={at(delay)}>{children}</span>;

export const Role = () => (
  <span className="flex flex-wrap gap-1.5">
    <Chip strong>Frontend Developer</Chip>
    <Chip delay={110}>React, TypeScript</Chip>
    <Chip delay={220}>2 years of experience</Chip>
    <Chip delay={330}>Your own question</Chip>
  </span>
);

/** One link goes out to three places, the CVs come back to one. */
export const Inbox = () => (
  <span className="flex items-center justify-between gap-3">
    <span className="grid justify-items-start gap-1.5">
      <Chip>LinkedIn</Chip>
      <Chip delay={110}>University group</Chip>
      <Chip delay={220}>Your community</Chip>
    </span>
    <span className="relay-papers">
      {[0, 1, 2].map((n) => <span key={n} className="relay-paper ws-in" style={at(420 + n * 110)}><i /><i /><i /><i /></span>)}
    </span>
  </span>
);

export const Ranking = () => (
  <span className="relay-box grid">
    {APPLICANTS.slice(0, 3).map(({ name, match }, n) => (
      <span key={name} className="relay-row ws-in" style={at(n * 130)}>
        <span className="text-[var(--grey-500)]">{n + 1}</span>
        <span className="truncate">{name}</span>
        <span className="font-medium"><Count to={match} at={150 + n * 130} />%</span>
        <span className="relay-line"><i className="ws-grow" style={{ width: `${match}%`, ...at(150 + n * 130) }} /></span>
      </span>
    ))}
  </span>
);

export const Screening = () => (
  <span className="grid gap-1.5">
    <span className="relay-voice ws-in">Interviewer<Wave className="!h-6 min-w-0 overflow-hidden [&>*]:shrink-0" /></span>
    <span className="relay-voice relay-voice-own ws-in" style={at(260)}>Candidate<Wave className="!h-6 min-w-0 overflow-hidden [&>*]:shrink-0" /></span>
  </span>
);

export const Technical = () => (
  <span className="grid gap-1.5">
    <span className="relay-box ws-in"><span className="block text-[var(--grey-500)]">From the CV</span>Built a design system in <b>React</b></span>
    <span className="relay-box ws-in ml-6" style={at(320)}><span className="block text-[var(--grey-500)]">The question asked</span>How did you keep its components consistent?</span>
  </span>
);

export const Decision = () => (
  <span className="relay-box">
    <span className="grid grid-cols-3 gap-2">
      {ROUNDS.map(({ name, score, weight }, n) => (
        <span key={name} className="ws-in" style={at(n * 110)}>
          <span className="block text-[28px] font-medium leading-none tracking-[-0.02em]"><Count to={score} at={n * 110} /></span>
          <span className="mt-1.5 block text-[13px]">{name}</span>
          <span className="block text-[13px] text-[var(--grey-500)]">{weight}%</span>
        </span>
      ))}
    </span>
    <span className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-3">
      <span>Overall <b><Count to={OVERALL} at={300} /></b></span>
      <span className="ws-in inline-flex items-center gap-1.5 font-medium" style={at(420)}><Check size={15} strokeWidth={2.25} />Selected</span>
    </span>
  </span>
);
