/** The small label that opens every section. */
export default function SectionPill({ children, className = "" }) {
  return <p className={`lp-pill ${className}`}>{children}</p>;
}
