// The report family: a practice interview, an assessment and a coding challenge are read the same way.
// First the score beside each skill, then what to do next beside what went well, then everything else, folded.
import { Card, CardHeader } from "@/components/app/primitives";

export function ReportTop({ tile, children }) {
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:items-start lg:gap-6">
      {tile}
      <div className="min-w-0 space-y-4 lg:space-y-6">{children}</div>
    </div>
  );
}

/** Facts under the score, on black. items: [[name, value]]. */
export const TileFacts = ({ items }) => (
  <dl className="space-y-1.5 text-[14px] leading-5">
    {items.map(([name, value]) => (
      <div key={name} className="flex justify-between gap-4"><dt className="text-white/70">{name}</dt><dd className="text-right font-medium tabular-nums">{value}</dd></div>
    ))}
  </dl>
);

/** The last line of the tile: better or worse than the attempt before. */
export const TileChange = ({ children }) => <p className="mt-4 border-t border-white/20 pt-4 text-[14px] leading-5 text-white/80">{children}</p>;

/** Two cards side by side; one alone takes the whole width. */
export function ReportPair({ children }) {
  return <div className="grid gap-4 md:grid-cols-2 md:items-start md:[&>:only-child]:col-span-2 lg:gap-6">{children}</div>;
}

export function ReportCard({ title, subtitle, children }) {
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <CardHeader title={title} subtitle={subtitle} />
      <div className="mt-4 space-y-5">{children}</div>
    </Card>
  );
}

export function PointList({ title, items }) {
  if (!items?.length) return null;
  return (
    <div>
      {title && <p className="text-[14px] font-medium leading-6 text-ink">{title}</p>}
      <ul className="list-disc space-y-1.5 pl-5 text-[14px] leading-6 text-stone-700 marker:text-stone-400">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}
