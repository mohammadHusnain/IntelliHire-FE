/**
 * Where you are in the registration. A finished step can be opened again.
 * `counted` is false while the number of steps still depends on the account type.
 */
export default function StepBar({ steps, current, counted, onJump }) {
  return (
    <nav aria-label="Registration steps" className="mb-8">
      <p className="text-[15px] sm:sr-only">
        Step {current}{counted && ` of ${steps.length}`}: <span className="font-medium text-ink">{steps[current - 1]}</span>
      </p>
      <ol className="mt-3 flex gap-2 sm:mt-0">
        {steps.map((label, i) => {
          const [done, on] = [i + 1 < current, i + 1 === current];
          return (
            <li key={label} aria-current={on ? "step" : undefined} className="flex-1">
              <button type="button" disabled={!done} onClick={() => onJump(i + 1)} aria-label={done ? `Back to ${label}` : label} className="auth-step group" data-done={done} data-on={on}>
                <span className="hidden sm:block">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
