import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

/** The page's one main button: a black pill. A link when `to` is given; `arrow` adds one that moves on hover. */
export default function PillButton({ to, arrow = false, className = "", children, ...rest }) {
  const props = { ...rest, className: `lp-btn inline-flex h-12 items-center justify-center gap-2 px-6 text-[15px] font-medium ${className}` };
  const content = (
    <>
      {children}
      {arrow && <ArrowRight size={20} strokeWidth={1.75} aria-hidden className="lp-btn-arrow" />}
    </>
  );
  return to ? <Link to={to} {...props}>{content}</Link> : <button type="button" {...props}>{content}</button>;
}
