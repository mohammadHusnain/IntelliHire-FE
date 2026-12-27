/** Hand-drawn arrow that draws itself once. */
export default function HandArrow({ className = "" }) {
  return (
    <svg viewBox="0 0 92 56" className={`lp-hand ${className}`} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path pathLength="1" d="M3 34C14 12 34 3 45 11c11 9 1 32-11 29-11-3-2-25 15-26 16-1 29 11 36 27" />
      <path pathLength="1" className="lp-hand-tip" d="M71 38l15 6 2-17" />
    </svg>
  );
}
