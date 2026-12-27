// The coding screen (Module 15). The clock belongs to the server: this page only shows the time the server says is left
// (`remaining_seconds`), saves the code as it is typed, runs it on the visible tests on demand, and sends the final
// submit when the candidate presses the button or the countdown reaches zero. Hidden tests are graded on the server
// after submitting and are never sent here. Closing or reloading the tab loses nothing: starting again resumes.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2, Play } from "lucide-react";
import { Notice, PageState, Segmented } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import ProblemPanel from "@/components/candidate/coding/ProblemPanel";
import ResultsPanel from "@/components/candidate/coding/ResultsPanel";
import { SaveState, TimeLeft } from "@/components/candidate/SittingHeader";
import { codingApi as api } from "@/api/codingApi";
import { useCountdown } from "@/hooks/useCountdown";
import { difficultyLabel, kindLabel, languageLabel, runMessage } from "@/lib/coding";
import { toast } from "@/store/toastStore";

const CodeEditor = lazy(() => import("@/components/candidate/coding/CodeEditor"));

const SAVE_DELAY_MS = 1000;
const RETRY_MS = 8000;
const SUBMIT_RETRY_MS = 3000;
const LOW_SECONDS = 60;
// On a phone there is room for one of the three.
const VIEWS = [{ value: "problem", label: "Problem" }, { value: "code", label: "Code" }, { value: "results", label: "Results" }];

export default function CodingSolvePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [load, setLoad] = useState({ status: "loading", error: null });
  const [attempt, setAttempt] = useState(null);
  const [code, setCode] = useState("");
  const [saveState, setSaveState] = useState("saved");
  const [tab, setTab] = useState("tests");
  const [view, setView] = useState("problem");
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
    setView("results");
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
    const gone = load.error.status === 404;
    return (
      <div className="mx-auto max-w-lg p-6">
        <PageState kind="error" message={gone ? "This sitting was not found." : load.error.message} onRetry={gone ? undefined : retryLoad} action={<Link to="/candidate/coding" className="btn-secondary">All challenges</Link>} />
      </div>
    );
  }
  if (load.status !== "ready" || !attempt) return <div className="mx-auto max-w-lg p-6"><PageState title="Loading your challenge" /></div>;

  const problem = attempt.problem;
  const low = left > 0 && left <= LOW_SECONDS;
  const canRun = !running && !submitting && runsLeft !== 0;
  const only = (name, shown) => (view === name ? shown : "hidden");

  return (
    <div className="flex h-dvh min-h-[560px] flex-col bg-stone-50">
      <header className="z-20 border-b border-[var(--line)] bg-white">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold leading-5 text-ink">{problem.title}</p>
            <p className="truncate text-[13px] leading-5 text-stone-500">{languageLabel(problem.language)}, {difficultyLabel(problem.difficulty).toLowerCase()}, {kindLabel(problem.kind).toLowerCase()}, attempt {attempt.number}</p>
          </div>
          <SaveState state={saveState} />
          <span aria-hidden="true" className="basis-full sm:hidden" />
          <TimeLeft seconds={left} low={low} />
          <button type="button" onClick={() => execute(false)} disabled={!canRun} className="btn-secondary" title="Run the visible tests (Ctrl+Enter)">
            {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Run tests
          </button>
          <button type="button" onClick={() => setConfirm(true)} disabled={submitting} className="btn-primary">{submitting && <Loader2 size={16} className="animate-spin" />} Submit</button>
        </div>
      </header>

      <span className="sr-only" role="status" aria-live="assertive">{announce}</span>

      <main className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:grid lg:grid-cols-[minmax(320px,2fr)_3fr] lg:gap-4 lg:p-4">
        <Segmented ariaLabel="Show" options={VIEWS} value={view} onChange={setView} className="w-full lg:!hidden" />
        {submitError && <Notice tone="danger" className="lg:col-span-2">{submitError}</Notice>}
        <ProblemPanel problem={problem} runs={attempt.runs_count + (runsLeft ?? attempt.runs_left)} className={`flex-1 ${only("problem", "block")} lg:block`} />

        <div className={`min-h-0 flex-1 flex-col gap-3 lg:flex lg:gap-4 ${view === "problem" ? "hidden" : "flex"}`}>
          <div className={`min-h-0 flex-1 flex-col lg:flex lg:flex-[3] ${only("code", "flex")}`}>
            <div className="min-h-0 flex-1">
              <Suspense fallback={<PageState title="Loading the editor" className="h-full" />}>
                <CodeEditor value={code} onChange={edit} mode={problem.editor} height="100%" label={`${languageLabel(problem.language)} code editor`} readOnly={submitting} />
              </Suspense>
            </div>
            <p className="mt-2 hidden text-[13px] leading-5 text-stone-500 lg:block">Tab indents. Press Esc then Tab to move focus out of the editor. Ctrl+Enter runs the visible tests.</p>
          </div>
          <ResultsPanel
            className={`flex-1 lg:flex lg:flex-[2] ${only("results", "flex")}`}
            tab={tab} onTab={setTab} runsLeft={runsLeft} run={run} running={running} error={runError}
            stdin={stdin} onStdin={setStdin} canRun={canRun} onRunCustom={() => execute(true)} isSql={problem.language === "sql"}
          />
        </div>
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
