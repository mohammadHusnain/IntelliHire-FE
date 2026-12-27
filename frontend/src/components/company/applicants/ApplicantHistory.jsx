import { Card, CardHeader } from "@/components/app/primitives";
import { statusLabel } from "@/lib/applicationMap";

const when = (t) => (t ? new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

/** Who moved the candidate, when and why, newest first. */
export default function ApplicantHistory({ history }) {
  return (
    <Card className="p-5">
      <CardHeader title="Status history" />
      <ol className="mt-4 divide-y divide-[var(--line)]">
        {[...history].reverse().map((h, i) => (
          <li key={`${h.at}-${i}`} className="py-3 first:pt-0 last:pb-0">
            <p className="text-[14px] font-medium leading-5 text-ink">{h.from ? `${statusLabel(h.from)} to ${statusLabel(h.to)}` : "Applied"}</p>
            <p className="mt-0.5 text-[13px] leading-5 text-stone-500">{when(h.at)}{h.by && `, by ${h.by}`}</p>
            {h.note && <p className="mt-1 whitespace-pre-line text-[14px] leading-6 text-stone-600 [overflow-wrap:anywhere]">{h.note}</p>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
