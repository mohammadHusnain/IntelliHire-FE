// The coding screen (Module 15). The clock belongs to the server: this page only shows the time the server says is left
// (`remaining_seconds`), saves the code as it is typed, runs it on the visible tests on demand, and sends the final
// submit when the candidate presses the button or the countdown reaches zero. Hidden tests are graded on the server
// after submitting and are never sent here. Closing or reloading the tab loses nothing: starting again resumes.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, CloudOff, Loader2, Play, Send, Terminal, Timer } from "lucide-react";
import { Badge } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { Busy, CaseBadge, CaseCard, Err, Pre } from "@/components/candidate/coding/parts";
import { codingApi as api } from "@/api/codingApi";
import { useCountdown } from "@/hooks/useCountdown";
import { difficultyLabel, formatClock, kindLabel, languageLabel, runMessage, runSummary } from "@/lib/coding";
import { toast } from "@/store/toastStore";

const CodeEditor = lazy(() => import("@/components/candidate/coding/CodeEditor"));

const SAVE_DELAY_MS = 1000;
const RETRY_MS = 8000;
const SUBMIT_RETRY_MS = 3000;
const LOW_SECONDS = 60;

export default function CodingSolvePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [load, setLoad] = useState({ status: "loading", error: null });
  const [attempt, setAttempt] = useState(null);
  const [code, setCode] = useState("");
  const [saveState, setSaveState] = useState("saved");
  const [tab, setTab] = useState("tests");
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState(null);
  const [runError, setRunError] = useState("");
  const [runsLeft, setRunsLeft] = useState(null);
  const [stdin, setStdin] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [announce, setAnnounce] = useState("");
  const [left, startCountdown] = useCountdown();
  const [clockOn, setClockOn] = useState(false);

  const codeRef = useRef("");
  const dirty = useRef(false);
  const chain = useRef(Promise.resolve());
  const saveTimer = useRef(null);
  const retryTimer = useRef(null);
  const finished = useRef(false);
  const announced = useRef(new Set());

  const goToReport = useCallback(() => navigate(`/candidate/coding-attempts/${id}/report`, { replace: true }), [navigate, id]);

  // ── load (or resume) the sitting ───────────────────────────────────────────────
  const loadAttempt = useCallback((signal) => api.attempt(id, { signal })
    .then((data) => {
      if (data.status !== "in_progress") {
        goToReport();
        return;
      }
      codeRef.current = data.code;
      setCode(data.code);
      setAttempt(data);
      setRunsLeft(data.runs_left);
      setLoad({ status: "ready", error: null });
      startCountdown(data.remaining_seconds);
      setClockOn(true);
    })
    .catch((error) => {
      if (error?.code !== "aborted") setLoad({ status: "error", error });
    }), [id, goToReport, startCountdown]);

  useEffect(() => {
    const controller = new AbortController();
    loadAttempt(controller.signal);
    return () => controller.abort();
  }, [loadAttempt]);

  const retryLoad = () => {
    setLoad({ status: "loading", error: null });
    loadAttempt();
  };

  // ── saving the code ────────────────────────────────────────────────────────────
  const flush = useCallback(() => {
    chain.current = chain.current.then(async () => {
      if (finished.current || !dirty.current) return;
      const sending = codeRef.current;
      dirty.current = false;
      setSaveState("saving");
      try {
        await api.saveCode(id, sending);
        setSaveState(dirty.current ? "saving" : "saved");
      } catch (error) {
        if (error?.code === "attempt_closed") {
          finished.current = true;
          toast({ type: "info", title: "Time is up", message: "Your solution was submitted with the code you had saved." });
          goToReport();
          return;
        }
        dirty.current = true;
        setSaveState("error");
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(flush, RETRY_MS);
      }
    });
    return chain.current;
  }, [id, goToReport]);

  const edit = (next) => {
    if (finished.current) return;
    codeRef.current = next;
    setCode(next);
    dirty.current = true;
    setSaveState("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  // ── running ────────────────────────────────────────────────────────────────────
  const execute = useCallback(async (custom) => {
    if (finished.current || running) return;
    setRunning(true);
    setRunError("");
    clearTimeout(saveTimer.current);
    try {
      await chain.current; // a save in flight lands first; the run itself keeps the code too
      dirty.current = false;
      const result = await api.run(id, codeRef.current, custom ? stdin : undefined);
      setRun(result);
      setRunsLeft(result.runs_left);
      setSaveState("saved");
      setTab(custom ? "custom" : "tests");
    } catch (error) {
      if (error?.code === "attempt_closed") {
        finished.current = true;
        toast({ type: "info", title: "Time is up", message: "Your solution was submitted with the code you had saved." });
        goToReport();
        return;
      }
      dirty.current = true;
      setRunError(error.isNetwork ? "We could not reach the server. Your code is kept in the editor; try again." : runMessage(error));
      if (error?.code === "run_limit") setRunsLeft(0);
    } finally {
      setRunning(false);
    }
  }, [id, running, stdin, goToReport]);

  // ── submitting ─────────────────────────────────────────────────────────────────
  const finish = useCallback(async (auto) => {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(saveTimer.current);
    clearTimeout(retryTimer.current);
    setConfirm(false);
    setSubmitting(true);
    setSubmitError("");
    for (;;) {
      try {
        await chain.current;
        await api.submit(id, codeRef.current);
        goToReport();
        return;
      } catch (error) {
        if (error?.status === 404) {
          setSubmitting(false);
          setSubmitError("This sitting was not found.");
          return;
        }
        if (!auto) {
          finished.current = false;
          setSubmitting(false);
          setSubmitError(error.isNetwork ? "We could not reach the server. Your code is saved; try submitting again." : error.message);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, SUBMIT_RETRY_MS)); // time is up: keep trying until the server has it
      }
    }
  }, [id, goToReport]);

  // Time is up.
  useEffect(() => {
    if (clockOn && left === 0 && !finished.current) finish(true);
  }, [clockOn, left, finish]);

  // Spoken warnings at 5 minutes and 1 minute, once each, when the sitting is long enough for them to mean something.
  useEffect(() => {
    for (const [mark, text] of [[300, "5 minutes left"], [60, "1 minute left"]]) {
      if (clockOn && left > 0 && left <= mark && !announced.current.has(mark) && (attempt?.duration_minutes || 0) * 60 > mark) {
        announced.current.add(mark);
        setAnnounce(text);
      }
    }
  }, [left, clockOn, attempt]);

  // Do not lose the tab by accident.
  useEffect(() => {
    if (load.status !== "ready") return undefined;
    const warn = (e) => {
      if (!finished.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [load.status]);

  useEffect(() => () => {
    clearTimeout(saveTimer.current);
    clearTimeout(retryTimer.current);
  }, []);

  // Ctrl/Cmd + Enter runs the visible tests from anywhere on the page.
  useEffect(() => {
    if (load.status !== "ready") return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        execute(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [load.status, execute]);

  if (load.status === "error") {
    return (
      <div className="mx-auto max-w-lg p-6">
        <Err message={load.error.status === 404 ? "This sitting was not found." : load.error.message} onRetry={load.error.status === 404 ? undefined : retryLoad} />
      </div>
    );
  }
  if (load.status !== "ready" || !attempt) return <Busy label="Loading your challenge" />;

  const problem = attempt.problem;
  const low = left > 0 && left <= LOW_SECONDS;
  const canRun = !running && !submitting && runsLeft !== 0;
  const isSql = problem.language === "sql";

  return (
    <div className="flex h-screen min-h-[640px] flex-col bg-[var(--bg,#faf9f7)]">
      <header className="z-20 border-b border-[var(--line)] bg-white">
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-ink">{problem.title}</p>
            <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-stone-500">
              <Badge tone="brand">{languageLabel(problem.language)}</Badge>
              {difficultyLabel(problem.difficulty)} · {kindLabel(problem.kind)} · Attempt {attempt.number}
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-[12px] text-stone-500" aria-live="polite">
            {saveState === "error" ? <><CloudOff size={14} className="text-red-600" /> Not saved, retrying</> : saveState === "saving" ? <><Loader2 size={14} className="animate-spin" /> Saving</> : <><Check size={14} className="text-emerald-600" /> Saved</>}
          </span>
          <span role="timer" aria-label="Time left" className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[15px] font-semibold tabular-nums ${low ? "bg-red-50 text-red-700" : "bg-stone-100 text-ink"}`}>
            <Timer size={15} /> {formatClock(left)}
          </span>
          <button type="button" onClick={() => execute(false)} disabled={!canRun} className="btn-secondary !h-10" title="Run the visible tests (Ctrl+Enter)">
            {running ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} Run tests
          </button>
          <button type="button" onClick={() => setConfirm(true)} disabled={submitting} className="btn-primary !h-10">
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Submit
          </button>
        </div>
      </header>

      <span className="sr-only" role="status" aria-live="assertive">{announce}</span>

      <main className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[minmax(320px,2fr)_3fr]">
        <section aria-label="Problem" className="min-h-0 overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-5">
          <h1 className="text-[17px] font-semibold text-ink">{problem.title}</h1>
          <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-stone-700">{problem.statement}</p>
          {problem.input_format && <div className="mt-4"><p className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Input</p><p className="mt-1 whitespace-pre-line text-[13.5px] text-stone-700">{problem.input_format}</p></div>}
          {problem.output_format && <div className="mt-4"><p className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Output</p><p className="mt-1 whitespace-pre-line text-[13.5px] text-stone-700">{problem.output_format}</p></div>}
          {problem.constraints.length > 0 && (
            <div className="mt-4">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Constraints</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[13.5px] text-stone-700">{problem.constraints.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          )}
          {isSql && problem.sql_schema && <div className="mt-4"><Pre label="Tables">{problem.sql_schema}</Pre><p className="mt-1 text-[12px] text-stone-500">{problem.order_matters ? "The order of the rows is checked." : "The order of the rows does not matter."} Print values with a plain SELECT.</p></div>}
          <div className="mt-5 space-y-3">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Examples</p>
            {problem.visible_tests.map((t) => (
              <div key={t.id} className="grid gap-2 sm:grid-cols-2">
                <Pre label={isSql ? `Example ${t.position}: data` : `Example ${t.position}: input`}>{t.input}</Pre>
                <Pre label="Expected output">{t.expected_output}</Pre>
              </div>
            ))}
          </div>
          <p className="mt-5 rounded-xl bg-stone-50 p-3 text-[12.5px] text-stone-600">
            {problem.hidden_tests_count} more hidden test{problem.hidden_tests_count === 1 ? "" : "s"} grade your submission. Run as often as you like (up to {attempt.runs_count + (runsLeft ?? attempt.runs_left)} runs) before the time ends; the hidden tests only run when you submit.
          </p>
        </section>

        <section aria-label="Code and results" className="flex min-h-0 flex-col gap-3">
          <Suspense fallback={<Busy label="Loading the editor" />}>
            <CodeEditor value={code} onChange={edit} mode={problem.editor} height="min(46vh, 420px)" label={`${languageLabel(problem.language)} code editor`} readOnly={submitting} />
          </Suspense>
          <p className="-mt-1 text-[11.5px] text-stone-400">Tab indents. Press Esc then Tab to move focus out of the editor. Ctrl+Enter runs the visible tests.</p>

          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-[var(--line)] bg-white">
            <div className="flex items-center gap-1 border-b border-[var(--line)] px-3 pt-2" role="tablist" aria-label="Results">
              {[["tests", "Test results"], ["custom", "Custom input"]].map(([value, label]) => (
                <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                  className={`rounded-t-lg px-3.5 py-2 text-[13px] font-semibold ${tab === value ? "border-b-2 border-brand text-ink" : "text-stone-500"}`}>
                  {label}
                </button>
              ))}
              <span className="ml-auto pb-2 text-[11.5px] text-stone-400">{runsLeft == null ? "" : `${runsLeft} run${runsLeft === 1 ? "" : "s"} left`}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3" role="tabpanel">
              {runError && <Err message={runError} />}
              {tab === "tests" && (
                running ? <Busy label="Running your code" /> : !run || run.kind !== "tests" ? (
                  <p className="flex items-center gap-2 py-6 text-[13px] text-stone-500"><Terminal size={16} /> Press <strong>Run tests</strong> to try your code on the examples.</p>
                ) : (
                  <div>
                    <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink" role="status">
                      {runSummary(run)} <Badge tone={run.outcome === "passed" ? "success" : "danger"}>{run.outcome === "passed" ? "All passed" : run.outcome === "failed" ? "Not yet" : "Problem"}</Badge>
                    </p>
                    <ul className="space-y-2">{run.results.map((r) => <CaseCard key={r.test_id} result={r} number={r.position} />)}</ul>
                  </div>
                )
              )}
              {tab === "custom" && (
                <div className="space-y-3">
                  <label htmlFor="custom-input" className="text-[12.5px] font-semibold text-ink">{isSql ? "Extra data (INSERT statements)" : "Your own input"}</label>
                  <textarea id="custom-input" value={stdin} onChange={(e) => setStdin(e.target.value)} rows={4} maxLength={20000} className="field !h-auto font-mono text-[12.5px]" spellCheck={false} />
                  <button type="button" onClick={() => execute(true)} disabled={!canRun} className="btn-secondary !h-9 text-[12.5px]">
                    {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Run with this input
                  </button>
                  {run?.kind === "custom" && !running && (
                    <div className="space-y-2" role="status">
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">{runSummary(run)} {run.custom.status !== "ok" && <CaseBadge status={run.custom.status === "runtime_error" ? "error" : run.custom.status} />}</p>
                      <Pre label="Output">{run.custom.stdout}</Pre>
                      {run.custom.stderr && <Pre label="Error" tone="error">{run.custom.stderr}</Pre>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {submitError && <Err message={submitError} />}
        </section>
      </main>

      <ConfirmDialog
        open={confirm}
        title="Submit your solution?"
        message="Your code will be graded against all the tests, including the hidden ones. You cannot change it after submitting."
        confirmLabel="Submit solution"
        busy={submitting}
        onConfirm={() => finish(false)}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}
