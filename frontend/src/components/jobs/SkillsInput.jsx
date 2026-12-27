import { useState } from "react";
import { X } from "lucide-react";
import { LIMITS } from "@/lib/jobMap";

/** A list of short tags (skills): type and press Enter, click a suggestion, remove with the x. Duplicates are ignored. */
export default function SkillsInput({ id, label, hint, value, onChange, suggestions = [], max = LIMITS.skills, error, disabled = false }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");

  const add = (raw) => {
    const skill = raw.trim();
    if (!skill) return;
    if (skill.length > LIMITS.skill) return setNote(`Keep each skill under ${LIMITS.skill} characters.`);
    if (value.some((x) => x.toLowerCase() === skill.toLowerCase())) return setNote(`${skill} is already in the list.`);
    if (value.length >= max) return setNote(`At most ${max} skills.`);
    setNote("");
    onChange([...value, skill]);
    setText("");
  };

  const open = suggestions.filter((s) => !value.some((x) => x.toLowerCase() === s.toLowerCase())).slice(0, 10);

  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-[13px] font-medium leading-5 text-ink">
        <span>{label}</span>
        <span className="text-[12px] font-normal tabular-nums text-stone-500">{value.length}/{max}</span>
      </label>
      {hint && <p className="text-[13px] leading-5 text-stone-500">{hint}</p>}
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {value.map((s) => (
            <span key={s} className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-stone-100 pl-3 pr-1 text-[14px] text-ink [overflow-wrap:anywhere]">
              {s}
              {!disabled && (
                <button type="button" onClick={() => onChange(value.filter((x) => x !== s))} aria-label={`Remove ${s}`} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-200 hover:text-ink">
                  <X size={14} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {!disabled && (
        <div className="relative mt-2">
          <input
            id={id}
            value={text}
            maxLength={LIMITS.skill}
            onChange={(e) => { setText(e.target.value); setNote(""); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                add(text);
              }
            }}
            aria-invalid={error ? "true" : undefined}
            placeholder="Type a skill and press Enter"
            className="field pr-20"
          />
          <button type="button" onClick={() => add(text)} disabled={!text.trim()} aria-label={`Add ${label.toLowerCase()}`} className="absolute right-1 top-1/2 flex h-8 -translate-y-1/2 items-center rounded-lg px-3 text-[14px] font-medium text-ink hover:bg-stone-100 disabled:opacity-0">
            Add
          </button>
        </div>
      )}
      {open.length > 0 && !disabled && (
        <div className="mt-3 flex flex-wrap gap-2">
          {open.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="min-h-[32px] rounded-xl border border-[#D6D3D1] bg-white px-3 text-[13px] text-stone-600 transition-colors hover:border-[#A8A29E] hover:text-ink">+ {s}</button>
          ))}
        </div>
      )}
      {(error || note) && <p role="alert" className="mt-2 text-[13px] text-red-700">{error || note}</p>}
    </div>
  );
}
