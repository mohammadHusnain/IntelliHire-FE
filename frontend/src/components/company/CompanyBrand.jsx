import { useState } from "react";
import { Link } from "react-router-dom";

/** The company's own logo at the top of its menu. A wide logo has the name in it, so the name is written only beside a square one. */
export default function CompanyBrand({ name, logo, to, onBroken }) {
  const [wide, setWide] = useState(false);
  return (
    <Link to={to} aria-label={`${name} dashboard`} className="flex min-w-0 max-w-full items-center gap-3 rounded-lg">
      <img
        src={logo}
        alt=""
        height={36}
        onLoad={(e) => setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 2.2)}
        onError={onBroken}
        className={`h-9 shrink-0 rounded-[10px] bg-white object-contain ${wide ? "w-auto max-w-full px-1.5 py-1" : "w-9 p-0.5 ring-1 ring-[var(--side-line)]"}`}
      />
      {!wide && <span className="truncate text-[15px] font-semibold text-[var(--side-strong)]">{name}</span>}
    </Link>
  );
}
