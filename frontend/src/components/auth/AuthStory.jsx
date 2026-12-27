import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { LiveInterview } from "@/components/landing/panels/company";
import { at } from "@/components/landing/panels/at";
import { Dial, Meter, WindowBar } from "@/components/landing/panels/parts";
import { APPLICANTS, OVERALL, ROUNDS } from "@/components/landing/panels/sampleHire";
import PauseButton from "@/components/landing/PauseButton";
import ProductPanel from "@/components/landing/ProductPanel";
import LiquidDrop from "@/components/shared/LiquidDrop";
import useReducedMotion from "@/hooks/useReducedMotion";
import { statusLabel } from "@/lib/applicationMap";

const REASONS = [
  [Check, "Explained a slow page step by step"],
  [Check, "Backed two answers with numbers"],
  [ArrowUpRight, "Ask about testing in the next round"],
];

const Report = () => (
  <>
    <WindowBar title="Aisha Khan">Candidate report</WindowBar>
    <div className="flex items-center gap-6 px-5 py-6 sm:px-6">
      <Dial value={OVERALL} label="Overall" size={124} />
      <dl className="min-w-0 flex-1 space-y-3 text-[14px]">
        {ROUNDS.map(({ name, score }, n) => (
          <div key={name}>
            <div className="flex justify-between"><dt className="text-ink">{name}</dt><dd className="font-medium tabular-nums text-ink">{score}</dd></div>
            <dd className="mt-1.5"><Meter value={score} delay={200 + n * 180} /></dd>
          </div>
        ))}
      </dl>
    </div>
    <ul className="border-t border-[var(--line)] px-5 py-4 text-[15px] text-ink sm:px-6">
      {REASONS.map(([Icon, text], n) => (
        <li key={text} className="ws-in flex items-center gap-3 py-1.5" style={at(1100 + n * 260)}>
          <Icon size={18} strokeWidth={1.75} className="shrink-0" /> {text}
        </li>
      ))}
    </ul>
  </>
);

const VERDICTS = ["selected", "on_hold", "rejected"];

const Decision = () => (
  <>
    <WindowBar title="Final decision">3 finalists</WindowBar>
    <ul className="text-[15px]">
      {APPLICANTS.slice(0, 3).map(({ name, match }, n) => (
        <li key={name} className="flex h-[72px] items-center justify-between gap-4 border-b border-[var(--line)] px-5 sm:px-6">
          <span className="min-w-0">
            <span className="block truncate font-medium text-ink">{name}</span>
            <span className="block text-[14px] text-[var(--grey-500)]">CV match {match}%</span>
          </span>
          <span className={`ws-in rounded-full border px-3.5 py-2 text-[14px] leading-none ${n ? "border-[var(--line-strong)] text-ink" : "border-ink bg-ink text-white"}`} style={at(900 + n * 700)}>{statusLabel(VERDICTS[n])}</span>
        </li>
      ))}
    </ul>
    <p className="ws-in px-5 py-4 text-[15px] text-ink sm:px-6" style={at(3000)}>Decided by your team. The AI only recommends.</p>
  </>
);

const SCENES = [
  { label: "A candidate answers a question in a live technical interview.", Scene: LiveInterview },
  { label: "A candidate report: the overall score, each round, and the reasons.", Scene: Report },
  { label: "The team decides about three finalists.", Scene: Decision },
];

/** The three promises beside the login form, each shown for a few seconds. The line above a promise is its clock. */
export default function AuthStory({ points }) {
  const reduced = useReducedMotion();
  const [now, setNow] = useState(0);
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const { label, Scene } = SCENES[now];

  return (
    <div className="auth-story" data-run={!held && !paused} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div className="auth-figure">
        <ProductPanel key={now} label={label} className="auth-scene"><Scene /></ProductPanel>
      </div>
      <p className="flex h-14 items-center justify-between text-[14px] text-[var(--grey-500)]">
        Sample data
        {!reduced && <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} what="the story" />}
      </p>
      <ol className="auth-points auth-beats">
        {points.map((point, n) => (
          <li key={point} data-on={n === now} data-done={n < now}>
            <button type="button" aria-pressed={n === now} onClick={() => setNow(n)}>{point}</button>
            <i aria-hidden onAnimationEnd={() => setNow((now + 1) % SCENES.length)} />
          </li>
        ))}
        <LiquidDrop at={now} r={5} place={(box) => [box.children[now].offsetLeft + 1, 1]} />
      </ol>
    </div>
  );
}
