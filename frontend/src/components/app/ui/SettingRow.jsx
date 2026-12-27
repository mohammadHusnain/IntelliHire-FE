import { Toggle } from "./controls";

export function SettingList({ label, children }) {
  return (
    <div>
      {label && <h3 className="mb-2 text-[14px] font-medium text-ink">{label}</h3>}
      <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">{children}</ul>
    </div>
  );
}

/** A thing that can be on or off, with what it does in words. */
export function SettingRow({ title, description, checked, onChange, disabled }) {
  return (
    <li className="flex min-h-[56px] items-center justify-between gap-6 px-4 py-3">
      <div className="min-w-0">
        <p className="text-[14px] font-medium leading-5 text-ink">{title}</p>
        <p className="text-[13px] leading-5 text-stone-500">{description}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} label={title} />
    </li>
  );
}
