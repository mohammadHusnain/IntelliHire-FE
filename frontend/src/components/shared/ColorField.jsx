import { useId, useState } from "react";
import { parseHex } from "@/lib/brandTheme";

/** One colour: pick it, or write its code. `value` is "#RRGGBB" or "" (then `fallback` shows what is used instead). */
export default function ColorField({ label, hint, value = "", fallback, onChange, error, disabled }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  // Changed somewhere else (discarded, set back): the box follows.
  if (value !== seen) {
    setSeen(value);
    if (parseHex(text) !== value) setText(value);
  }
  const type = (next) => {
    setText(next);
    const hex = next.trim() ? parseHex(next) : "";
    if (hex !== null && hex !== value) onChange(hex);
  };
  const done = () => {
    const hex = text.trim() ? parseHex(text, { short: true }) ?? value : "";
    setText(hex);
    if (hex !== value) onChange(hex);
  };
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">{label}</label>
      <div className="relative">
        <input
          type="color"
          aria-label={`Pick the ${label.toLowerCase()}`}
          value={(value || fallback).toLowerCase()}
          onChange={(e) => type(e.target.value.toUpperCase())}
          disabled={disabled}
          className="color-swatch absolute left-2 top-1/2 h-7 w-7 -translate-y-1/2 cursor-pointer disabled:cursor-not-allowed"
        />
        <input
          id={id}
          value={text}
          onChange={(e) => type(e.target.value)}
          onBlur={done}
          placeholder={fallback}
          maxLength={9}
          spellCheck={false}
          autoComplete="off"
          disabled={disabled}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={`${id}-hint`}
          className="field !pl-12 tabular-nums"
        />
      </div>
      <p id={`${id}-hint`} className={`mt-1.5 text-[13px] leading-5 ${error ? "text-red-700" : "text-stone-500"}`}>{error || hint}</p>
    </div>
  );
}
