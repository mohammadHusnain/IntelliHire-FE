// The test screen (Module 14). The clock belongs to the server: this page only shows the time the server says is left
// (`remaining_seconds`), saves every pick as it is made, and sends the final submit when the candidate presses the
// button or the countdown reaches zero. Closing or reloading the tab loses nothing: starting again resumes the sitting.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Notice, PageState } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { SaveState, TimeLeft } from "@/components/candidate/SittingHeader";
import { assessmentsApi as api } from "@/api/assessmentsApi";
import { useCountdown } from "@/hooks/useCountdown";
import { OPTION_LETTERS, answeredCount, paletteState, pendingItems } from "@/lib/assessments";
import { toast } from "@/store/toastStore";

const SAVE_DELAY_MS = 500;
const RETRY_MS = 8000;
const SUBMIT_RETRY_MS = 3000;
const LOW_SECONDS = 60;

export default function AssessmentTakePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [load, setLoad] = useState({ status: "loading", error: null });
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [current, setCurrent] = useState(0);
  const [saveState, setSaveState] = useState("saved");
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [announce, setAnnounce] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [left, startCountdown] = useCountdown();
  const [clockOn, setClockOn] = useState(false);

  const answersRef = useRef({});
  const dirty = useRef(new Set());
  const chain = useRef(Promise.resolve());
  const saveTimer = useRef(null);
  const retryTimer = useRef(null);
  const finished = useRef(false);
  const announced = useRef(new Set());

  const goToReport = useCallback(() => navigate(`/candidate/assessment-attempts/${id}/report`, { replace: true }), [navigate, id]);

  // ── load (or resume) the sitting ───────────────────────────────────────────────
  const loadAttempt = useCallback((signal) => api.attempt(id, { signal })
    .then((data) => {
      if (data.status !== "in_progress") {
        goToReport();
        return;
      }
      answersRef.current = { ...data.answers };
      setAnswers({ ...data.answers });
      setAttempt(data);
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

  // ── saving picks ───────────────────────────────────────────────────────────────
  const flush = useCallback(() => {
    chain.current = chain.current.then(async () => {
      if (finished.current || !dirty.current.size) return;
      const ids = [...dirty.current];
      const items = pendingItems(ids, answersRef.current);
      ids.forEach((q) => dirty.current.delete(q));
      setSaveState("saving");
      try {
        await api.saveAnswers(id, items);
        setSaveState(dirty.current.size ? "saving" : "saved");
      } catch (error) {
        if (error?.code === "attempt_closed") {
          finished.current = true;
          toast({ type: "info", title: "Time is up", message: "Your test was submitted with the answers you had saved." });
          goToReport();
          return;
        }
        ids.forEach((q) => dirty.current.add(q));
        setSaveState("error");
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(flush, RETRY_MS);
      }
    });
    return chain.current;
  }, [id, goToReport]);

  const choose = (question, index) => {
    if (finished.current) return;
    const next = answersRef.current[question.id] === index ? null : index; // pressing the picked option again clears it
    answersRef.current = { ...answersRef.current, [question.id]: next };
    setAnswers(answersRef.current);
    dirty.current.add(question.id);
    setSaveState("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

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
        await chain.current; // let a save in flight land first
        await api.submit(id, pendingItems(dirty.current, answersRef.current));
        goToReport();
        return;
      } catch (error) {
        if (error?.status === 404) {
          setSubmitting(false);
          setSubmitError("This test was not found.");
          return;
        }
        if (!auto) {
          finished.current = false;
          setSubmitting(false);
          setSubmitError(error.isNetwork ? "We could not reach the server. Your answers are saved; try submitting again." : error.message);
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

  // Spoken warnings at 5 minutes and 1 minute, once each.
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

  // Keyboard: 1-4 or A-D picks an option, the arrows move between questions.
  useEffect(() => {
    if (load.status !== "ready" || !attempt) return undefined;
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea, [role=alertdialog]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const q = attempt.questions[current];
      const pick = "1234".indexOf(e.key) >= 0 ? "1234".indexOf(e.key) : "abcd".indexOf(e.key.toLowerCase());
      if (pick >= 0 && pick < q.options.length && e.key.length === 1) choose(q, pick);
      else if (e.key === "ArrowRight") setCurrent((c) => Math.min(c + 1, attempt.questions.length - 1));
      else if (e.key === "ArrowLeft") setCurrent((c) => Math.max(c - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load.status, attempt, current]);

  if (load.status === "error") {
    const gone = load.error.status === 404;
    return (
      <div className="mx-auto max-w-lg p-6">
        <PageState kind="error" message={gone ? "This test was not found." : load.error.message} onRetry={gone ? undefined : retryLoad} action={<Link to="/candidate/assessments" className="btn-secondary">All assessments</Link>} />
      </div>
    );
  }
  if (load.status !== "ready" || !attempt) return <div className="mx-auto max-w-lg p-6"><PageState title="Loading your test" /></div>;

  const questions = attempt.questions;
  const question = questions[current];
  const done = answeredCount(questions, answers);
  const unanswered = questions.length - done;
  const low = left > 0 && left <= LOW_SECONDS;
  const picked = answers[question.id];
  const last = current === questions.length - 1;

  return (
    <div className="flex min-h-dvh flex-col bg-stone-50">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white">
        <div className="mx-auto flex max-w-[1104px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold leading-5 text-ink">{attempt.title}</p>
            <p className="text-[13px] leading-5 text-stone-500" aria-live="polite">Question {current + 1} of {questions.length}, {done} answered</p>
          </div>
          <SaveState state={saveState} />
          <span aria-hidden="true" className="basis-full sm:hidden" />
          <TimeLeft seconds={left} low={low} />
          <button type="button" onClick={() => setConfirm(true)} disabled={submitting} className="btn-secondary">{submitting && <Loader2 size={16} className="animate-spin" />} Submit</button>
        </div>
        <div className="h-1 bg-stone-100" aria-hidden><div className="h-full bg-ink" style={{ width: `${(done / questions.length) * 100}%` }} /></div>
      </header>

      <span className="sr-only" role="status" aria-live="assertive">{announce}</span>

      <main className="mx-auto flex w-full max-w-[1104px] flex-1 flex-col gap-4 px-4 pt-4 sm:px-6 sm:pt-8 lg:grid lg:content-start lg:grid-cols-[minmax(0,1fr)_240px] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-1 flex-col lg:block">
          <section aria-labelledby="question-text" className="surface mb-4 p-5 sm:p-8">
            <p className="text-[13px] leading-5 text-stone-500">{question.topic}</p>
            <h1 id="question-text" className="mt-1 whitespace-pre-line text-[20px] font-semibold leading-7 text-ink [overflow-wrap:anywhere]">{question.text}</h1>
            <div role="radiogroup" aria-labelledby="question-text" className="mt-6 space-y-3">
              {question.options.map((option, index) => {
                const on = picked === index;
                return (
                  <button key={index} type="button" role="radio" aria-checked={on} onClick={() => choose(question, index)} disabled={submitting}
                    className={`flex min-h-[56px] w-full items-center gap-4 rounded-2xl border px-4 py-3 text-left text-[14px] leading-6 transition-colors ${on ? "border-ink bg-stone-50 text-ink shadow-[inset_0_0_0_1px_#0D0D0D]" : "border-[#D6D3D1] bg-white text-stone-700 hover:border-[#A8A29E] hover:text-ink"}`}>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${on ? "bg-ink text-white" : "bg-stone-100 text-stone-600"}`}>{OPTION_LETTERS[index]}</span>
                    <span className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{option}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-5 text-[13px] leading-5 text-stone-500">Choose the option again to clear your answer.<span className="hidden lg:inline"> On a keyboard: 1 to 4 to answer, the left and right arrow keys to move.</span></p>
          </section>
          {submitError && <Notice tone="danger" className="mb-4">{submitError}</Notice>}
          <div className="action-bar !z-10 !mt-auto flex gap-3 sm:!-mx-6 sm:!px-6 lg:!static lg:!mx-0 lg:justify-between lg:!border-0 lg:!bg-transparent lg:!px-0">
            <button type="button" onClick={() => setCurrent((c) => c - 1)} disabled={current === 0} className="btn-secondary lg:!w-auto"><ChevronLeft size={16} /> Previous</button>
            {last
              ? <button type="button" onClick={() => setConfirm(true)} disabled={submitting} className="btn-primary lg:!w-auto">Finish</button>
              : <button type="button" onClick={() => setCurrent((c) => c + 1)} className="btn-primary lg:!w-auto">Next <ChevronRight size={16} /></button>}
          </div>
        </div>

        <aside aria-label="Question navigator" className="order-first lg:sticky lg:top-[104px] lg:order-none">
          <button type="button" aria-expanded={listOpen} aria-controls="question-list" onClick={() => setListOpen((v) => !v)} className="btn-secondary w-full justify-between lg:!hidden">
            All questions <ChevronDown size={16} aria-hidden className={`transition-transform duration-150 ${listOpen ? "rotate-180" : ""}`} />
          </button>
          <div id="question-list" className={`${listOpen ? "mt-2" : "hidden"} surface p-4 lg:mt-0 lg:block`}>
            <p className="text-[14px] font-semibold text-ink">Questions</p>
            <div className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-5">
              {questions.map((q, i) => {
                const state = paletteState(q, answers, i === current);
                return (
                  <button key={q.id} type="button" onClick={() => { setCurrent(i); setListOpen(false); }} aria-label={`Question ${i + 1}, ${state === "open" ? "unanswered" : state === "answered" ? "answered" : "current"}`}
                    aria-current={i === current ? "true" : undefined}
                    className={`h-11 rounded-xl border text-[13px] font-medium tabular-nums transition-colors lg:h-9 ${state === "current" ? "border-ink bg-ink text-white" : state === "answered" ? "border-transparent bg-[#E7E5E4] text-ink" : "border-[#D6D3D1] bg-white text-stone-500 hover:border-[#A8A29E]"}`}>
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-stone-500">
              <span className="flex items-center gap-2"><i className="h-3 w-3 rounded bg-[#E7E5E4]" /> Answered</span>
              <span className="flex items-center gap-2"><i className="h-3 w-3 rounded border border-[#D6D3D1]" /> Not answered</span>
            </div>
          </div>
        </aside>
      </main>

      <ConfirmDialog
        open={confirm}
        title="Submit your test?"
        message={unanswered ? `You have ${unanswered} unanswered question${unanswered === 1 ? "" : "s"}. They will count as unanswered. You cannot change your answers after submitting.` : "You answered every question. You cannot change your answers after submitting."}
        confirmLabel="Submit test"
        busy={submitting}
        onConfirm={() => finish(false)}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}
