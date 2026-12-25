import { Wave } from "../panels/parts";

export const Chip = ({ children, strong }) => <span className={`pipe-chip ${strong ? "pipe-chip-strong" : ""}`}>{children}</span>;

/** A small stack of CVs. */
export const Papers = ({ label }) => (
  <span className="pipe-papers">
    <span className="pipe-paper" />
    <span className="pipe-paper" />
    <span className="pipe-paper"><i /><i /><i /><i /></span>
    {label && <span className="mt-2 block text-[14px]">{label}</span>}
  </span>
);

export const Ranking = () => (
  <span className="pipe-box w-[8.5rem] space-y-2 sm:w-[11rem]">
    {[["Aisha", 90], ["Daniel", 84], ["Mei", 78]].map(([name, match], n) => (
      <span key={name} className="flex justify-between gap-3">
        <span><span className="mr-2 text-[var(--grey-500)]">{n + 1}</span>{name}</span>
        <span className="font-medium tabular-nums"><span data-count={match}>{match}</span>%</span>
      </span>
    ))}
  </span>
);

/** How a CV score is made up: the product blends two readings, half and half unless the company changes it. */
export const Weights = () => (
  <span className="pipe-box w-[18rem] max-w-full sm:w-[27rem]">
    <span className="block text-[var(--grey-500)]">What the CV score is made of</span>
    <span className="mt-2.5 grid grid-cols-2 gap-x-3">
      {[["Fixed rules", "Skills, experience, education"], ["AI review", "The whole CV against the role"]].map(([name, what], n) => (
        <span key={name}>
          <span className={`mb-2 block h-2 rounded-full ${n ? "bg-ink" : "bg-[var(--orange)]"}`} />
          <span className="font-medium">50% {name}</span>
          <span className="block text-[14px] leading-[1.35] text-[var(--grey-700)]">{what}</span>
        </span>
      ))}
    </span>
  </span>
);

export const Speaker = ({ who }) => (
  <span className="pipe-box">
    <span className="block text-[var(--grey-500)]">{who}</span>
    <Wave className="!h-9 w-[5.5rem] overflow-hidden sm:w-[10rem] [&>*]:shrink-0" />
  </span>
);

export const Line = ({ label, children }) => (
  <span className="pipe-box w-[10rem] sm:w-[14rem]">
    <span className="mb-1 block text-[var(--grey-500)]">{label}</span>
    {children}
  </span>
);

export const Round = ({ name, score, weight }) => (
  <span className="pipe-box text-center sm:min-w-[8.5rem]">
    <span className="block text-[26px] font-medium leading-none tracking-[-0.03em] tabular-nums sm:text-[34px]" data-count={score}>{score}</span>
    <span className="mt-1.5 block">{name}</span>
    <span className="block text-[var(--grey-500)]">counts {weight}%</span>
  </span>
);
