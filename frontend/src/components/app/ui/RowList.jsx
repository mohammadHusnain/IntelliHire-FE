import { useId } from "react";
import { Link } from "react-router-dom";

export function RowList({ children, className = "", ...rest }) {
  return <ul className={`divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white ${className}`} {...rest}>{children}</ul>;
}

/** One line of a list. All of it opens `to`; `action` is the word for that. `menu` holds what is done rarely. */
export function Row({ picture, title, meta, to, action = "Open", menu, children }) {
  const id = useId();
  return (
    <li className="relative grid min-h-[var(--row)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-stone-50 sm:flex sm:px-5">
      <div className={`flex min-w-0 items-center gap-3 sm:flex-1 ${menu ? "" : "col-span-2"}`}>
        {picture}
        <div className="min-w-0">
          <p id={id} className="text-[14px] font-medium leading-5 text-ink [overflow-wrap:anywhere]">{title}</p>
          {meta && <p className="mt-0.5 text-[13px] leading-5 text-stone-500 [overflow-wrap:anywhere]">{meta}</p>}
        </div>
      </div>
      {children && <div className="order-3 min-w-0 sm:order-none sm:shrink-0">{children}</div>}
      <Link to={to} aria-describedby={id} className="quiet-link order-4 justify-self-end after:absolute after:inset-0 after:content-[''] sm:order-none sm:w-16 sm:text-right">{action}</Link>
      {menu && <div className="relative z-10 order-2 -my-1 -mr-2 justify-self-end sm:order-none">{menu}</div>}
    </li>
  );
}
