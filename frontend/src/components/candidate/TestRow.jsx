import { Trash2 } from "lucide-react";
import { ActionMenu, Row, ScoreMark } from "@/components/app/primitives";
import { formatScore } from "@/lib/assessments";

/** One assessment or coding challenge in its list: what it tests, where it stands and the best score. */
export default function TestRow({ row, title, about, to, badge, onDelete, deleting }) {
  const attempts = row.attempts_count > 0 ? `, ${row.attempts_count} attempt${row.attempts_count === 1 ? "" : "s"}` : "";
  const score = row.best_score ?? row.latest_score;
  return (
    <Row
      title={title}
      meta={<>{about[0]}<span className="block">{about[1]}{attempts}</span></>}
      to={to}
      action={row.status === "in_progress" ? "Resume" : "Open"}
      menu={<ActionMenu label={`More for ${title}`} items={[{ label: "Delete", icon: Trash2, danger: true, disabled: deleting, onSelect: onDelete }]} />}
    >
      <span className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="sm:w-24">{badge}</span>
        {score != null ? (
          <span className="sm:w-40">
            <ScoreMark value={score} text={formatScore(score)} />
            {row.attempts_count > 1 && row.latest_score != null && row.latest_score !== score && <span className="block text-right text-[13px] leading-5 text-stone-500">Latest {formatScore(row.latest_score)}</span>}
          </span>
        ) : <span className="hidden w-40 sm:block" />}
      </span>
    </Row>
  );
}
