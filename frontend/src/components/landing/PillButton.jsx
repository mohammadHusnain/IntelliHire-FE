import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

/** Tells the ink where the pointer came in, or left. */
const inkFrom = (e) => {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--ix", `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty("--iy", `${e.clientY - box.top}px`);
};

/** The page's one main button: a black pill. A link when `to` is given; `arrow` adds one that moves on hover; `ink` fills it from the pointer. */
export default function PillButton({ to, arrow = false, ink = false, className = "", children, ...rest }) {
  const props = {
    ...rest,
    ...(ink && { onPointerEnter: (e) => { inkFrom(e); rest.onPointerEnter?.(e); }, onPointerLeave: (e) => { inkFrom(e); rest.onPointerLeave?.(e); } }),
    className: `lp-btn inline-flex h-12 items-center justify-center gap-2 px-6 text-[15px] font-medium ${ink ? "lp-btn-ink" : ""} ${className}`,
  };
  const content = (
    <>
      {children}
      {arrow && <ArrowRight size={20} strokeWidth={1.75} aria-hidden className="lp-btn-arrow" />}
    </>
  );
  return to ? <Link to={to} {...props}>{content}</Link> : <button type="button" {...props}>{content}</button>;
}
