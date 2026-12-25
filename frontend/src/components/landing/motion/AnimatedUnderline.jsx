import { Link } from "react-router-dom";

/** Link with an always-visible underline that redraws on hover. */
export default function AnimatedUnderline({ to, className = "", children, ...rest }) {
  return (
    <Link to={to} className={`lp-underline ${className}`} {...rest}>
      {children}
    </Link>
  );
}
