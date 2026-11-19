// Platform analytics (GET /platform-admin/analytics/): interview mix, score bands, KPI averages, practice demand,
// requested skills and weekly growth. Every chart is one measure in one hue with its value printed beside each bar,
// and a native tooltip on hover; weekly growth is four small charts (one per measure), never one chart with two scales.
import { BarChart3, Gauge, Layers, Mic, Sparkles, TrendingUp } from "lucide-react";
import { Card, CardHeader, EmptyState } from "@/components/app/primitives";
import { ErrorPanel, Loading } from "@/components/admin/platformParts";
import { metricLabel } from "@/lib/interviewMetrics";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";

const KIND_LABELS = { screening: "Screening", technical: "Technical", mock: "Practice" };
const kindLabel = (kind) => KIND_LABELS[kind] || kind;

/** Horizontal bars: label, a bar scaled to `max`, the value. */
function BarList({ rows, max, format = (v) => v, unit = "" }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-[13px]" title={`${row.label}: ${format(row.value)}${unit}`}>
          <span className="truncate text-stone-600">{row.label}</span>
          <span className="h-2.5 rounded-full bg-stone-100">
            <span className="block h-2.5 rounded-full bg-brand" style={{ width: `${Math.max(2, (row.value / top) * 100)}%` }} />
          </span>
          <span className="text-right font-semibold tabular-nums text-ink">{format(row.value)}{unit}</span>
        </li>
      ))}
    </ul>
  );
}

/** Small column chart for one weekly measure. */
function WeeklyColumns({ title, weeks, field }) {
  const values = weeks.map((w) => w[field]);
  const top = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-[13px] font-semibold text-ink">{title}</p>
        <p className="text-[12px] tabular-nums text-stone-500">{total} in 12 weeks</p>
      </div>
      <div className="mt-2 flex h-20 items-end gap-[2px]" role="img" aria-label={`${title} per week: ${values.join(", ")}`}>
        {weeks.map((w) => (
          <span key={w.week} className="flex-1 rounded-t bg-ink/80 hover:bg-brand" style={{ height: `${Math.max(3, (w[field] / top) * 100)}%` }}
            title={`Week of ${formatDate(w.week, { day: "numeric", month: "short" })}: ${w[field]}`} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-stone-400">
        <span>{formatDate(weeks[0]?.week, { day: "numeric", month: "short" })}</span>
        <span>this week</span>
      </div>
    </div>
  );
}

export default function AnalyticsPanel() {
  const remote = useRemote((o) => platformAdminApi.analytics(o), []);
  if (remote.status === "error" && !remote.data) return <ErrorPanel message={remote.error.message} onRetry={remote.reload} />;
  if (!remote.data) return <Loading label="Loading platform analytics" />;
  const a = remote.data;
  const mix = Object.entries(a.interview_mix || {}).map(([kind, value]) => ({ label: kindLabel(kind), value }));
  const bands = Object.entries(a.score_distribution || {});
  const kpis = Object.entries(a.kpi_averages || {});

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <CardHeader icon={TrendingUp} title="Weekly growth" subtitle="New records per week over the last 12 weeks; hover a column for its week." />
        <div className="mt-5 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <WeeklyColumns title="Users" weeks={a.weekly_growth} field="users" />
          <WeeklyColumns title="Companies" weeks={a.weekly_growth} field="companies" />
          <WeeklyColumns title="Applications" weeks={a.weekly_growth} field="applications" />
          <WeeklyColumns title="Interviews" weeks={a.weekly_growth} field="interviews" />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <CardHeader icon={Mic} title="Interview mix" subtitle="Interviews of each kind, deleted practice sessions excluded." />
          <div className="mt-5">{mix.length ? <BarList rows={mix} /> : <p className="text-[13px] text-stone-500">No interviews yet.</p>}</div>
        </Card>
        <Card className="p-6">
          <CardHeader icon={Layers} title="Most practised roles" subtitle="Practice interviews by the role candidates chose." />
          <div className="mt-5">{a.most_practised_roles?.length ? <BarList rows={a.most_practised_roles.map((r) => ({ label: r.role, value: r.sessions }))} /> : <p className="text-[13px] text-stone-500">No practice interviews yet.</p>}</div>
        </Card>
      </div>

      <Card className="p-6">
        <CardHeader icon={BarChart3} title="Score distribution" subtitle="Evaluated interviews per 10-point band of the overall score, one chart per kind." />
        {bands.length === 0 ? <EmptyState className="mt-4" icon={BarChart3} title="No scored interviews yet" message="Scores appear here once interviews are evaluated." /> : (
          <div className="mt-5 grid gap-6 md:grid-cols-3">
            {bands.map(([kind, counts]) => (
              <div key={kind}>
                <p className="mb-3 text-[13px] font-semibold text-ink">{kindLabel(kind)}</p>
                <BarList rows={Object.entries(counts).map(([band, value]) => ({ label: band, value }))} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-6">
        <CardHeader icon={Gauge} title="Average KPI scores" subtitle="0 to 10, over the most recent evaluated interviews of each kind." />
        {kpis.length === 0 ? <p className="mt-4 text-[13px] text-stone-500">KPI averages appear once interviews are scored by the insights call.</p> : (
          <div className="mt-5 grid gap-6 md:grid-cols-3">
            {kpis.map(([kind, metrics]) => (
              <div key={kind}>
                <p className="mb-3 text-[13px] font-semibold text-ink">{kindLabel(kind)}</p>
                <BarList rows={Object.entries(metrics).map(([key, value]) => ({ label: metricLabel(key), value }))} max={10} format={(v) => v.toFixed(1)} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-6">
        <CardHeader icon={Sparkles} title="Most requested skills" subtitle="Required skills across published roles." />
        <div className="mt-5">{a.top_required_skills?.length ? <BarList rows={a.top_required_skills.map((s) => ({ label: s.skill, value: s.jobs }))} /> : <p className="text-[13px] text-stone-500">No published roles yet.</p>}</div>
      </Card>
    </div>
  );
}
