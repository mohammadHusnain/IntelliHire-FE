import useInView from "@/hooks/useInView";

/** Grey panel holding a piece of the product. Everything in it plays once, when it is seen. `label` says what it shows. */
export default function ProductPanel({ label, className = "", children }) {
  const [ref, inView] = useInView({ threshold: 0.45 });

  return (
    <div ref={ref} role="img" aria-label={`${label} Sample data.`} data-play={inView} className={`lp-stage lp-panel ${className}`}>
      <div className="lp-window" aria-hidden="true">{children}</div>
      <p className="lp-panel-note" aria-hidden="true">Sample data</p>
    </div>
  );
}
