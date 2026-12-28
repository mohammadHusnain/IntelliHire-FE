import { useState } from "react";
import { initials } from "@/lib/candidateStats";

/** A company beside its name: its whole logo on white, or the first letters while it has none. */
export default function CompanyMark({ name, logo, size = 40, className = "" }) {
  const [broken, setBroken] = useState(null);
  const box = `shrink-0 rounded-[10px] ${className}`;
  if (logo && logo !== broken) {
    return <img src={logo} alt="" width={size} height={size} onError={() => setBroken(logo)} className={`${box} bg-white object-contain p-0.5 ring-1 ring-[var(--line)]`} style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden="true" className={`${box} flex items-center justify-center bg-[#E7E2DB] font-medium text-ink`} style={{ width: size, height: size, fontSize: Math.max(11, size * 0.34) }}>
      {initials(name || "?")}
    </span>
  );
}
