// Practice interviews on the real engine (Module 11): a short form, a 3-minute live voice call, then a report
// scored on interview KPIs, plus the history and progress. Nothing is scored or written locally: the numbers and
// the feedback text come from the server once the call has been evaluated.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Award, Clock, FileText, Loader2, Mic, Play, RefreshCw, Target, Trash2, TrendingUp } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatTile } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import SkillsInput from "@/components/jobs/SkillsInput";
import InterviewInsights from "@/components/app/InterviewInsights";
import { metricLabel } from "@/lib/interviewMetrics";
import LiveInterviewRoom from "@/pages/candidate/LiveInterviewRoom";
import { mockInterviewApi as api } from "@/api/mockInterviewApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const FEEDBACK_TONE = { none: "neutral", generating: "warning", ready: "success", partial: "warning", failed: "danger" };
const OPEN = ["in_progress", "invited", "interrupted"];
const SCORING = ["completed", "incomplete", "evaluating"];

const FIELDS = ["Engineering", "Data", "Product", "Design", "Marketing", "Business", "Other"];
const LEVELS = [{ value: "entry", label: "Entry level" }, { value: "mid", label: "Mid level" }, { value: "senior", label: "Senior" }];
const STYLES = [
  { value: "general", label: "General", hint: "Behavioural: teamwork, challenges, motivation" },
  { value: "technical", label: "Technical", hint: "Practical questions on your stack or field" },
  { value: "mixed", label: "Mixed", hint: "A bit of both" },
];
// Suggestions for the "focus" chips when no catalog role is picked; a catalog role adds its own focus skills.
const FOCUS_SUGGESTIONS = {
  Engineering: ["React", "Node.js", "Python", "Django", "Java", "Spring Boot", ".NET", "Flutter", "AWS", "SQL"],
  Data: ["SQL", "Python", "Pandas", "Power BI", "Machine Learning", "Statistics"],
  Product: ["Roadmaps", "User research", "Agile", "Prioritisation", "Metrics"],
  Design: ["Figma", "UX research", "Design systems", "Prototyping", "Accessibility"],
  Marketing: ["SEO", "Content", "Social media", "Google Ads", "Analytics"],
  Business: ["Business development", "B2B sales", "Negotiation", "CRM", "Operations", "Finance"],
  Other: [],
};
const NOTES_MAX = 500;

const Busy = ({ label }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-stone-500">
    <Loader2 size={18} className="animate-spin text-brand" /> {label}
  </div>
);
const Err = ({ message, onRetry }) => (
  <div role="alert" className="mt-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-800">
    <span className="flex-1">{message}</span>
    {onRetry && <button type="button" onClick={onRetry} className="font-semibold underline">Retry</button>}
  </div>
);

function Choice({ options, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const option = typeof o === "string" ? { value: o, label: o } : o;
        const on = value === option.value;
        return (
          <button key={option.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(option.value)} title={option.hint}
            className={`rounded-full border px-4 py-2 text-[13px] font-semibold ${on ? "border-ink bg-ink text-white" : "border-[var(--line)] bg-white text-stone-600 hover:border-stone-400"}`}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div>
      <p className="text-[13px] font-semibold text-ink">{label}</p>
      {hint && <p className="mb-2 text-[12px] text-stone-500">{hint}</p>}
      <div className={hint ? "" : "mt-2"}>{children}</div>
    </div>
  );
}

const describeDetails = (d) => [d?.field, d?.role, d?.focus?.length ? d.focus.join(", ") : null].filter(Boolean).join(" · ");

export function Setup() {
  const navigate = useNavigate();
  const [field, setField] = useState("Engineering");
  const [roleId, setRoleId] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [focus, setFocus] = useState([]);
  const [level, setLevel] = useState("mid");
  const [style, setStyle] = useState("technical");
  const [notes, setNotes] = useState("");
  const [useCv, setUseCv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState("");
  const roles = useRemote((o) => (field === "Other" ? Promise.resolve({ results: [] }) : api.roles({ category: field }, o)), [field]);
  const catalog = roles.data?.results || [];
  const picked = catalog.find((r) => r.id === roleId);
  const suggestions = useMemo(() => [...(picked?.focus_skills || []), ...FOCUS_SUGGESTIONS[field]], [picked, field]);
  const roleTitle = picked ? picked.title : customRole.trim();

  const chooseField = (value) => {
    setField(value);
    setRoleId("");
    setFocus([]);
  };

  const start = async () => {
    if (!roleTitle) return setError("Choose a role, or type the role you want to practise for.");
    setBusy(true);
    setError("");
    setOpenId("");
    try {
      const session = await api.create({
        details: { field, role: roleTitle, focus, experience_level: level, style, notes: notes.trim() },
        role_id: picked ? picked.id : null,
        use_cv: useCv,
      });
      navigate(`/candidate/interview/room?s=${session.id}`);
    } catch (e) {
      if (e.status === 429) setError("You have reached today's limit of 5 practice interviews. Try again tomorrow.");
      else if (e.code === "session_in_progress") {
        setOpenId(e.field?.("session_id") || "");
        setError("You already have a practice interview open. Resume it or end it first.");
      } else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Practice" title={<>New practice <em>interview</em></>} subtitle="Tell us what to practise. You get a 3-minute spoken interview with an AI interviewer, then a scored report." />
      <Card className="max-w-3xl space-y-6 p-6">
        <Field label="Which field?">
          <Choice label="Field" options={FIELDS} value={field} onChange={chooseField} />
        </Field>
        <Field label="Which role?" hint="Pick one, or type your own.">
          {field !== "Other" && (roles.status === "loading" && !roles.data ? <Busy label="Loading roles" /> : (
            <div className="mb-3 flex flex-wrap gap-2">
              {catalog.map((r) => (
                <button key={r.id} type="button" onClick={() => { setRoleId(r.id === roleId ? "" : r.id); setCustomRole(""); setError(""); }}
                  className={`rounded-xl border px-3 py-2 text-left text-[13px] ${roleId === r.id ? "border-brand bg-brand-soft font-semibold text-ink" : "border-[var(--line)] text-stone-600"}`}>
                  {r.title}
                </button>
              ))}
            </div>
          ))}
          {roles.status === "error" && <Err message={roles.error.message} onRetry={roles.reload} />}
          <input aria-label="Your own role" value={customRole} maxLength={100} onChange={(e) => { setCustomRole(e.target.value); setRoleId(""); setError(""); }}
            className="field" placeholder={field === "Business" ? "For example: Business Developer" : "For example: React Native Developer"} />
        </Field>
        <SkillsInput id="focus" label="Focus, stack or specialisation" hint="What the questions should cover." value={focus} onChange={setFocus} suggestions={suggestions} max={12} />
        <Field label="Your experience level">
          <Choice label="Experience level" options={LEVELS} value={level} onChange={setLevel} />
        </Field>
        <Field label="Interview style">
          <Choice label="Interview style" options={STYLES} value={style} onChange={setStyle} />
          <p className="mt-2 text-[12px] text-stone-500">{STYLES.find((s) => s.value === style)?.hint}</p>
        </Field>
        <div>
          <label htmlFor="notes" className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold text-ink">
            <span>Anything else? <span className="font-normal text-stone-500">(optional)</span></span>
            <span className="text-[12px] font-normal text-stone-400">{notes.length}/{NOTES_MAX}</span>
          </label>
          <textarea id="notes" rows={3} maxLength={NOTES_MAX} value={notes} onChange={(e) => setNotes(e.target.value)} className="field !h-auto py-3"
            placeholder="For example: a fintech company interview next week; I struggle with system design questions." />
        </div>
        <label className="flex items-start gap-2 text-[13px] text-stone-700">
          <input type="checkbox" checked={useCv} onChange={(e) => setUseCv(e.target.checked)} className="mt-0.5" />
          <span>Let the interviewer use my CV (personal details are removed first). Needs a CV on your profile.</span>
        </label>
        {error && <Err message={error} />}
        {openId && <Link to={`/candidate/interview/room?s=${openId}`} className="btn-secondary inline-flex">Resume the open interview</Link>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={start} disabled={busy} className="btn-primary disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} />} Continue to the interview
          </button>
          <span className="flex items-center gap-1.5 text-[12px] text-stone-500"><Clock size={13} /> 3 minutes · microphone needed</span>
        </div>
      </Card>
    </div>
  );
}

export function Room() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const id = params.get("s");
  const remote = useRemote((o) => (id ? api.get(id, o) : Promise.resolve(null)), [id]);
  const session = remote.data;

  useEffect(() => {
    if (session && !OPEN.includes(session.status)) navigate(`/candidate/report/${id}`, { replace: true });
  }, [session, id, navigate]);

  if (!id) return <EmptyState title="No practice session" message="Start one first." action={<Link to="/candidate/interview/setup" className="btn-primary">New practice</Link>} />;
  if (remote.status === "error" && !session) {
    return <div className="mx-auto max-w-2xl p-5"><Err message={remote.error.status === 404 ? "This practice session was not found." : remote.error.message} onRetry={remote.reload} /></div>;
  }
  if (!session || !OPEN.includes(session.status)) return <Busy label="Loading your session" />;
  return <LiveInterviewRoom practice={{ session, getToken: () => api.liveToken(id), reportPath: `/candidate/report/${id}` }} />;
}

export function Report() {
  const { id } = useParams();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const remote = useRemote((o) => api.get(id, o), [id, version]);
  const s = remote.data;
  const scoring = s && SCORING.includes(s.status);

  // While the call is being scored, look again every few seconds.
  useEffect(() => {
    if (!scoring) return undefined;
    const timer = setTimeout(() => setVersion((v) => v + 1), 4000);
    return () => clearTimeout(timer);
  }, [scoring, version]);

  const retry = async () => {
    setBusy(true);
    try {
      await api.retryFeedback(id);
      toast({ title: "Feedback queued" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not retry", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (remote.status === "error" && !s) return <Err message={remote.error.status === 404 ? "This session was not found." : remote.error.message} onRetry={remote.reload} />;
  if (!s) return <Busy label="Loading the report" />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Practice report" title={<>{s.role_title || "General"} <em>practice</em></>} subtitle={`${formatDate(s.date)} · ${describeDetails(s.details)}`}
        actions={<><Link to="/candidate/reports" className="btn-secondary">All sessions</Link><Link to="/candidate/interview/setup" className="btn-primary"><Play size={15} /> Practise again</Link></>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Award} label="Overall score" value={s.overall_score ?? "—"} hint={s.overall_score == null ? (scoring ? "Scoring now" : "Not scored") : "out of 100"} />
        <StatTile icon={Mic} label="Answers" value={s.answered_count} />
        <StatTile icon={Target} label="Style" value={STYLES.find((x) => x.value === s.details?.style)?.label || "—"} />
        <StatTile icon={TrendingUp} label="Level" value={LEVELS.find((x) => x.value === s.details?.experience_level)?.label || "—"} />
      </div>
      {(scoring || s.feedback_status !== "ready") && (
        <Card className="flex flex-wrap items-center gap-3 p-5">
          {scoring && <Loader2 size={16} className="animate-spin text-brand" />}
          <Badge tone={FEEDBACK_TONE[s.feedback_status]}>{scoring ? "scoring" : s.feedback_status}</Badge>
          <p className="flex-1 text-[13px] text-stone-600">{scoring ? "Your interview is being scored. This page updates by itself." : s.feedback_message}</p>
          {["failed", "partial"].includes(s.feedback_status) && (
            <button type="button" onClick={retry} disabled={busy} className="btn-secondary !h-9 text-[12.5px]"><RefreshCw size={14} /> Try feedback again</button>
          )}
        </Card>
      )}
      <InterviewInsights report={s.report} audience="candidate" />
      <Card className="p-5">
        <CardHeader icon={FileText} title="Transcript" subtitle="Everything the interviewer asked and what you said, as transcribed." />
        {s.transcript.length === 0 ? <p className="mt-3 text-[13px] text-stone-500">No answers were recorded.</p> : (
          <ol className="mt-3 space-y-3">
            {s.transcript.map((t) => (
              <li key={t.index} className="rounded-xl border border-[var(--line)] p-3">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Interviewer</p>
                <p className="text-[13px] text-ink">{t.question}</p>
                <p className="mt-2 text-[12px] font-semibold uppercase tracking-wide text-stone-400">You</p>
                <p className="whitespace-pre-line text-[13px] text-stone-700">{t.answer}</p>
                {t.score != null && <p className="mt-2 text-[12px] text-stone-500">Answer score {t.score}/10{t.feedback ? ` · ${t.feedback}` : ""}</p>}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

export function History() {
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const list = useRemote((o) => api.list({}, o), [version]);
  const progress = useRemote((o) => api.progress(o), [version]);
  const rows = list.data?.results || [];
  const p = progress.data;
  const metrics = Object.entries(p?.metric_averages || {});

  const confirmRemove = async () => {
    const row = toDelete;
    if (!row) return;
    setBusy(row.id);
    try {
      await api.remove(row.id);
      setToDelete(null);
      toast({ title: "Session deleted" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not delete", message: e.message });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Practice" title={<>Practice <em>history</em></>} subtitle="Your past sessions and how you are doing." actions={<Link to="/candidate/interview/setup" className="btn-primary"><Play size={15} /> New practice</Link>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Award} label="Scored sessions" value={p?.scored_sessions ?? "—"} />
        <StatTile icon={Target} label="Best" value={p?.best_score ?? "—"} />
        <StatTile icon={Play} label="Latest" value={p?.latest_score ?? "—"} />
        <StatTile icon={TrendingUp} label="Trend" value={p?.trend ?? "—"} hint={p?.trend ? undefined : "Needs 4 scored sessions"} />
      </div>
      {metrics.length > 0 && (
        <Card className="p-5">
          <CardHeader title="Average by KPI" subtitle="0 to 10, over your last 10 scored sessions." />
          <div className="mt-3 flex flex-wrap gap-1.5">{metrics.map(([k, v]) => <Badge key={k} tone={v >= 7 ? "success" : v >= 5 ? "warning" : "danger"}>{metricLabel(k)}: {v}</Badge>)}</div>
        </Card>
      )}
      {list.status === "loading" && !list.data ? <Busy label="Loading your sessions" /> : rows.length === 0 ? (
        <EmptyState title="No practice sessions yet" message="Start one to see it here." action={<Link to="/candidate/interview/setup" className="btn-primary">New practice</Link>} />
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <Card key={row.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-ink">{row.role_title || "General"}</p>
                <p className="text-[11.5px] text-stone-500">{formatDate(row.date)} · {row.answered_count} answers · {row.status.replaceAll("_", " ")}</p>
              </div>
              <Badge tone={FEEDBACK_TONE[row.feedback_status]}>{row.overall_score != null ? `${row.overall_score}` : row.feedback_status}</Badge>
              <Link to={OPEN.includes(row.status) ? `/candidate/interview/room?s=${row.id}` : `/candidate/report/${row.id}`} className="btn-secondary !h-8 !px-3 text-[12px]">{OPEN.includes(row.status) ? "Resume" : "Open"}</Link>
              <button type="button" disabled={busy === row.id} onClick={() => setToDelete(row)} aria-label="Delete session" className="icon-btn flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-red-600"><Trash2 size={14} /></button>
            </Card>
          ))}
        </div>
      )}
      {list.status === "error" && <Err message={list.error.message} onRetry={list.reload} />}
      <ConfirmDialog
        open={!!toDelete}
        title="Delete this practice session?"
        message="Its transcript and feedback are deleted for good. This cannot be undone."
        confirmLabel="Delete"
        danger
        busy={busy === toDelete?.id}
        onConfirm={confirmRemove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
