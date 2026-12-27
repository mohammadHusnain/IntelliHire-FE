import { Card, CardHeader, ScoreRow, TrendChart } from "@/components/app/primitives";

/** How the candidate is doing over time: the scores as one line, with the few numbers that go with it beside the title. facts: [[name, value]], one without a value is left out. */
export function ProgressCard({ points, facts }) {
  const shown = facts.filter(([, value]) => value != null && value !== "");
  const charted = points.length > 1;
  if (!charted && !shown.length) return null;
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        {charted && <h2 className="text-[16px] font-semibold leading-6 text-ink">Score over time</h2>}
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {shown.map(([name, value]) => (
            <div key={name} className="flex items-baseline gap-2 text-[14px] leading-6">
              <dt className="text-stone-500">{name}</dt>
              <dd className="font-semibold tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {charted && <div className="mt-2"><TrendChart points={points} height={220} /></div>}
    </Card>
  );
}

/** The average of each skill, as rulers in two columns. rows are ScoreRow props with a key. */
export function SkillsCard({ title, subtitle, rows }) {
  if (!rows.length) return null;
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader title={title} subtitle={subtitle} />
      <ul className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-2">{rows.map(({ key, ...row }) => <ScoreRow key={key} {...row} />)}</ul>
    </Card>
  );
}
