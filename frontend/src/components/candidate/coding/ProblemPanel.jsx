import { Pre } from "./parts";

const Part = ({ title, children }) => (
  <div className="mt-6">
    <h2 className="text-[14px] font-semibold leading-6 text-ink">{title}</h2>
    {children}
  </div>
);
const text = "whitespace-pre-line text-[14px] leading-6 text-stone-700";

/** What to solve: the text, the rules, the examples. `runs` is how many runs the sitting allows. */
export default function ProblemPanel({ problem, runs, className = "" }) {
  const isSql = problem.language === "sql";
  return (
    <section aria-label="Problem" className={`min-h-0 overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6 ${className}`}>
      <h1 className="text-[20px] font-semibold leading-7 text-ink">{problem.title}</h1>
      <p className={`mt-3 ${text}`}>{problem.statement}</p>
      {problem.input_format && <Part title="Input"><p className={text}>{problem.input_format}</p></Part>}
      {problem.output_format && <Part title="Output"><p className={text}>{problem.output_format}</p></Part>}
      {problem.constraints.length > 0 && (
        <Part title="Constraints">
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] leading-6 text-stone-700 marker:text-stone-400">{problem.constraints.map((c) => <li key={c}>{c}</li>)}</ul>
        </Part>
      )}
      {isSql && problem.sql_schema && (
        <div className="mt-6">
          <Pre label="Tables">{problem.sql_schema}</Pre>
          <p className="mt-2 text-[13px] leading-5 text-stone-500">{problem.order_matters ? "The order of the rows is checked." : "The order of the rows does not matter."} Print values with a plain SELECT.</p>
        </div>
      )}
      <Part title="Examples">
        <div className="mt-2 space-y-4">
          {problem.visible_tests.map((t) => (
            <div key={t.id} className="grid gap-3 sm:grid-cols-2">
              <Pre label={isSql ? `Example ${t.position}: data` : `Example ${t.position}: input`}>{t.input}</Pre>
              <Pre label="Expected output">{t.expected_output}</Pre>
            </div>
          ))}
        </div>
      </Part>
      <p className="mt-6 border-t border-[var(--line)] pt-4 text-[13px] leading-5 text-stone-500">
        {problem.hidden_tests_count} more hidden test{problem.hidden_tests_count === 1 ? "" : "s"} grade your submission. Run as often as you like (up to {runs} runs) before the time ends; the hidden tests only run when you submit.
      </p>
    </section>
  );
}
