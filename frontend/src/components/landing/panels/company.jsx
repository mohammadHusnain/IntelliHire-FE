import { Check } from "lucide-react";
import { statusLabel } from "@/lib/applicationMap";
import Count from "../motion/Count";
import { at } from "./at";
import { Meter, Spoken, Wave, WindowBar } from "./parts";
import { APPLICANTS, OVERALL, ROUNDS } from "./sampleHire";

export const Applicants = () => (
  <>
    <WindowBar title="Frontend Developer">5 applicants</WindowBar>
    <div className="relative">
      <ol>
        {APPLICANTS.map(({ name, match, applied, status }, rank) => (
          <li
            key={name}
            className="ws-go grid h-14 grid-cols-[1.25rem_minmax(0,1fr)_4.5rem] items-center gap-3 border-b border-[var(--line)] bg-white px-5 text-[14px] last:border-0 sm:grid-cols-[1.25rem_minmax(0,1fr)_9rem_6.5rem] sm:gap-4"
            style={{ "--y": `${(applied - rank) * 3.5}rem`, ...at(1700) }}
          >
            <span className="ws-in tabular-nums text-[var(--grey-500)]" style={at(2300)}>{rank + 1}</span>
            <span className="truncate font-medium text-ink">{name}</span>
            <span className="flex items-center gap-3">
              <Meter value={match} delay={150 + applied * 260} className="hidden flex-1 sm:block" />
              <span className="ws-in w-8 text-right font-medium tabular-nums text-ink" style={at(150 + applied * 260)}><Count to={match} at={150 + applied * 260} />%</span>
            </span>
            <span className={`ws-in hidden text-right sm:block ${rank < 3 ? "text-ink" : "text-[var(--grey-500)]"}`} style={at(2300)}>{statusLabel(status)}</span>
          </li>
        ))}
      </ol>
      <span className="ws-scan" />
    </div>
  </>
);

export const LiveInterview = () => (
  <>
    <WindowBar title="Technical interview">12:40</WindowBar>
    <div className="px-5 py-6 sm:px-8 sm:py-8">
      <p className="text-[14px] text-[var(--grey-500)]">Interviewer</p>
      <p className="mt-1 text-[20px] font-medium leading-[1.3] tracking-[-0.01em] text-ink sm:text-[24px]">A page loads slowly for some users. How would you find out why?</p>
      <div className="mt-6 flex items-center gap-4 border-t border-[var(--line)] pt-6 text-ink">
        <Wave className="min-w-0 overflow-hidden [&>*]:shrink-0" />
        <span className="shrink-0 text-[14px] text-[var(--grey-500)]">Candidate speaking</span>
      </div>
      <p className="mt-5 text-[16px] leading-[1.5] text-ink">
        <Spoken delay={500}>I would start with who is affected. If it is one region or one device, that already tells me where to look. Then I record a trace and check what blocks the first paint.</Spoken>
      </p>
    </div>
  </>
);

export const Evaluation = () => (
  <>
    <WindowBar title="Aisha Khan">Frontend Developer</WindowBar>
    <div className="px-5 py-6 sm:px-8 sm:py-7">
      <div className="flex items-end justify-between gap-6">
        <p>
          <span className="block text-[14px] text-[var(--grey-500)]">Overall score</span>
          <span className="ws-in mt-1 block text-[64px] font-medium leading-none tracking-[-0.04em] text-ink" style={at(500)}><Count to={OVERALL} at={500} /></span>
        </p>
        <p className="ws-in pb-1 text-right" style={at(1200)}>
          <span className="block text-[14px] text-[var(--grey-500)]">AI recommends</span>
          <span className="mt-1 block text-[20px] font-medium text-ink">Strong yes</span>
        </p>
      </div>
      <dl className="mt-6 space-y-3 border-t border-[var(--line)] pt-6 text-[14px]">
        {ROUNDS.map(({ name, weight, score }, n) => (
          <div key={name} className="grid grid-cols-[5.5rem_minmax(0,1fr)_2rem] items-center gap-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_2rem_5.5rem]">
            <dt className="text-ink">{name}</dt>
            <dd><Meter value={score} delay={100 + n * 220} /></dd>
            <dd className="text-right font-medium text-ink"><Count to={score} at={100 + n * 220} /></dd>
            <dd className="hidden text-right text-[var(--grey-500)] sm:block">counts {weight}%</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-5 text-[14px]">
        <span className="mr-auto text-[var(--grey-500)]">Your decision</span>
        {["rejected", "on_hold", "selected"].map((status) => (
          <span key={status} className={`relative rounded-full border border-[var(--line-strong)] px-3.5 py-2 leading-none ${status === "selected" ? "" : "text-ink"}`}>
            {statusLabel(status)}
            {status === "selected" && (
              <span className="ws-in absolute -inset-px flex items-center justify-center rounded-full bg-ink text-white" style={at(1900)}>{statusLabel(status)}</span>
            )}
          </span>
        ))}
        <Check size={18} strokeWidth={2} className="ws-in text-[var(--orange)]" style={at(2100)} />
      </div>
    </div>
  </>
);
