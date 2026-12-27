// Platform analytics (GET /platform-admin/analytics/): weekly growth, interview mix, practice demand, score bands,
// averages per skill and requested skills. Every chart is one measure in one colour with its value printed beside each
// bar; weekly growth is four small charts (one per measure), never one chart with two scales.
import { Card, CardHeader, PageState } from "@/components/app/primitives";
import { metricLabel } from "@/lib/interviewMetrics";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";
import { countLabel } from "@/lib/platformMap";

const shortDate = (day) => formatDate(day, { day: "numeric", month: "short" });

/** Horizontal bars: label, a bar scaled to `max`, the value. */
function BarList({ rows, max, format = (v) => v, empty }) {
  if (!rows.length) return <p className="text-[14px] leading-6 text-stone-500">{empty}</p>;
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_2.5rem] items-center gap-3 py-1 text-[14px] leading-5" title={`${row.label}: ${format(row.value)}`}>
          <span className="text-stone-600 [overflow-wrap:anywhere]">{row.label}</span>
          <span aria-hidden className="h-4 overflow-hidden rounded bg-stone-100"><span className="block h-full origin-left rounded-r bg-ink" style={{ transform: `scaleX(${row.value / top})` }} /></span>
          <span className="text-right font-semibold tabular-nums text-ink">{format(row.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Small column chart for one weekly measure. This week is the orange one. */
function WeeklyColumns({ title, weeks, field }) {
  const values = weeks.map((w) => w[field]);
  const top = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <div>
      <p className="text-[14px] font-medium leading-5 text-ink">{title}</p>
      <p className="text-[13px] leading-5 tabular-nums text-stone-500">{total} in 12 weeks</p>
      <div className="mt-3 flex h-24 items-end gap-0.5 border-b border-[var(--line)]" role="img" aria-label={`${title} per week: ${values.join(", ")}`}>
        {weeks.map((w, i) => (
          <span key={w.week} className="flex h-full flex-1 items-end" title={`Week of ${shortDate(w.week)}: ${w[field]}`}>
            <span className={`block w-full rounded-t ${i === weeks.length - 1 ? "bg-brand" : "bg-ink"}`} style={{ height: `${(w[field] / top) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[12px] leading-4 text-stone-500"><span>{shortDate(weeks[0]?.week)}</span><span>This week</span></div>
    </div>
  );
}

/** One group of bars per kind of interview, side by side. */
function PerKind({ title, subtitle, data, rowsOf, empty, ...bars }) {
  const kinds = Object.entries(data || {}).sort(([a], [b]) => a.localeCompare(b)); // the same order in every card
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader title={title} subtitle={subtitle} />
      {kinds.length === 0 ? <p className="mt-4 text-[14px] leading-6 text-stone-500">{empty}</p> : (
        <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
          {kinds.map(([kind, values]) => (
            <div key={kind} className="min-w-0">
              <h3 className="mb-2 text-[14px] font-medium leading-5 text-ink">{countLabel(kind)}</h3>
              <BarList rows={rowsOf(values)} {...bars} />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function BarCard({ title, subtitle, ...bars }) {
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <CardHeader title={title} subtitle={subtitle} className="mb-4" />
      <BarList {...bars} />
    </Card>
  );
}

export default function AnalyticsPanel() {
  const remote = useRemote((o) => platformAdminApi.analytics(o), []);
  const a = remote.data;
  if (!a) return remote.status === "error" ? <PageState kind="error" message={remote.error.message} onRetry={remote.reload} /> : <PageState title="Loading the analytics" />;

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <CardHeader title="Weekly growth" subtitle="What was new in each of the last 12 weeks" />
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:gap-x-8 xl:grid-cols-4">
          <WeeklyColumns title="Users" weeks={a.weekly_growth} field="users" />
          <WeeklyColumns title="Companies" weeks={a.weekly_growth} field="companies" />
          <WeeklyColumns title="Applications" weeks={a.weekly_growth} field="applications" />
          <WeeklyColumns title="Interviews" weeks={a.weekly_growth} field="interviews" />
        </div>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <BarCard title="Interviews of each kind" subtitle="Without practice sessions that were deleted" rows={Object.entries(a.interview_mix || {}).map(([kind, value]) => ({ label: countLabel(kind), value }))} empty="No interviews yet." />
          <BarCard title="Most practised roles" subtitle="The roles candidates chose to practise" rows={(a.most_practised_roles || []).map((r) => ({ label: r.role, value: r.sessions }))} empty="No practice interviews yet." />
        </div>
        <BarCard title="Most requested skills" subtitle="Required skills of published roles" rows={(a.top_required_skills || []).map((s) => ({ label: s.skill, value: s.jobs }))} empty="No published roles yet." />
      </div>

      <PerKind
        title="Score distribution"
        subtitle="Evaluated interviews in each band of ten points"
        data={a.score_distribution}
        rowsOf={(counts) => Object.entries(counts).map(([band, value]) => ({ label: band, value }))}
        empty="Scores appear here once interviews are evaluated."
      />
      <PerKind
        title="Average per skill"
        subtitle="From 0 to 10, over the latest evaluated interviews"
        data={a.kpi_averages}
        rowsOf={(metrics) => Object.entries(metrics).map(([key, value]) => ({ label: metricLabel(key), value }))}
        max={10}
        format={(v) => v.toFixed(1)}
        empty="Averages appear once interviews are scored."
      />
    </div>
  );
}
