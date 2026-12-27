import { Mic } from "lucide-react";
import { DIMENSION_LABEL } from "@/lib/interview/evaluate";
import Count from "../motion/Count";
import { SAMPLE_REPORT } from "../sampleReport";
import { at } from "./at";
import { Dial, Meter, Spoken, Wave, WindowBar } from "./parts";

export const PracticeRoom = () => (
  <>
    <WindowBar title="Practice">Product Designer</WindowBar>
    <div className="flex flex-col items-center px-5 pb-6 pt-7 text-center sm:px-8">
      <div className="flex items-center gap-5 text-ink">
        <span className="ws-breathe flex h-16 w-16 items-center justify-center rounded-full bg-[var(--orange)] text-ink">
          <Mic size={26} strokeWidth={1.75} />
        </span>
        <Wave className="max-w-[9rem] overflow-hidden sm:max-w-none" />
      </div>
      <p className="mt-4 text-[17px] font-medium text-ink">Your turn, speak naturally</p>
      <p className="mt-0.5 text-[14px] text-[var(--grey-500)]">You can interrupt at any time</p>
    </div>
    <div className="space-y-3 border-t border-[var(--line)] px-5 py-6 text-[16px] leading-[1.5] text-ink sm:px-8">
      <p>
        <span className="block text-[14px] text-[var(--grey-500)]">Interviewer</span>
        <Spoken delay={200} pace={60}>A developer says your design cannot be built as specified. How do you handle it?</Spoken>
      </p>
      <p>
        <span className="ws-in block text-[14px] text-[var(--grey-500)]" style={at(1400)}>You</span>
        <Spoken delay={1500}>First I ask which part is hard, and why. Often there is a cheaper way to the same result.</Spoken>
      </p>
    </div>
  </>
);

export const Feedback = () => (
  <>
    <WindowBar title="Practice report">6 answers</WindowBar>
    <div className="grid items-center gap-7 px-5 py-7 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-10 sm:px-8 sm:py-10">
      <div className="mx-auto"><Dial value={SAMPLE_REPORT.overall} label={SAMPLE_REPORT.verdict.label} /></div>
      <dl className="space-y-4 text-[14px]">
        {Object.entries(SAMPLE_REPORT.breakdown).map(([key, value], n) => (
          <div key={key}>
            <div className="flex justify-between">
              <dt className="text-ink">{DIMENSION_LABEL[key]}</dt>
              <dd className="font-medium text-ink"><Count to={value} at={200 + n * 140} /></dd>
            </div>
            <dd className="mt-2"><Meter value={value} delay={200 + n * 140} /></dd>
          </div>
        ))}
      </dl>
    </div>
    <p className="ws-in border-t border-[var(--line)] px-5 py-4 text-[14px] leading-[1.5] sm:px-8" style={at(1100)}>
      <span className="text-ink">Work on next: </span>
      {SAMPLE_REPORT.recommendations[0]}
    </p>
  </>
);

export const Community = () => (
  <>
    <WindowBar title="Communities">Cedar Labs</WindowBar>
    <div className="space-y-3 p-4 text-[14px] sm:p-6">
      <div className="flex items-center gap-4 rounded-[8px] border border-[var(--line)] p-4">
        <p className="min-w-0 flex-1">
          <span className="block text-[17px] font-medium text-ink">Graduate Engineers</span>
          Cedar Labs invited you to join
        </p>
        <span className="relative rounded-full bg-ink px-4 py-2.5 leading-none text-white">
          Accept
          <span className="ws-in absolute inset-0 flex items-center justify-center rounded-full border border-[var(--line-strong)] bg-white text-ink" style={at(700)}>Joined</span>
        </span>
      </div>
      {[
        { kind: "Internship", title: "Frontend internship, summer", from: "Posted by Cedar Labs", action: "See the role" },
        { kind: "Question", title: "How did you prepare for the technical round?", from: "Asked by a member", action: "4 answers" },
      ].map(({ kind, title, from, action }, n) => (
        <div key={kind} className="ws-in rounded-[8px] border border-[var(--line)] p-4" style={at(1300 + n * 350)}>
          <p className="flex items-center gap-2 text-[var(--grey-500)]">
            <span className={`rounded-full px-2.5 py-1 leading-none text-ink ${n ? "bg-[var(--panel)]" : "bg-[var(--orange-light)]"}`}>{kind}</span>
            {from}
          </p>
          <p className="mt-3 flex items-end justify-between gap-4">
            <span className="text-[17px] font-medium leading-[1.3] text-ink">{title}</span>
            <span className="shrink-0 text-ink underline decoration-[var(--orange)] underline-offset-4">{action}</span>
          </p>
        </div>
      ))}
    </div>
  </>
);
