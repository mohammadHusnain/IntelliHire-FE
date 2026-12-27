// Who a post, a comment or a message mentions: people of this community, found by name.
import { useEffect, useRef, useState } from "react";
import { AtSign, X } from "lucide-react";
import { communityHubApi } from "@/api/communityHubApi";
import useDismiss from "@/hooks/useDismiss";
import { useHub } from "./HubContext";
import { PersonAvatar } from "./parts";

/** The people chosen so far, each with a way to take them out. */
export function MentionChips({ value, onChange }) {
  if (value.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Mentioned people">
      {value.map((p) => (
        <li key={p.id} className="flex items-center gap-1 rounded-xl bg-stone-100 pl-2.5 text-[13px] text-ink">
          @{p.fullName}
          <button type="button" aria-label={`Remove mention of ${p.fullName}`} onClick={() => onChange(value.filter((x) => x.id !== p.id))} className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-500 hover:text-ink"><X size={14} /></button>
        </li>
      ))}
    </ul>
  );
}

/** Adds people to `value` ([{id, fullName}]). `small`: only the sign, beside a line of text; its list opens upwards. */
export function MentionPicker({ value, onChange, small = false }) {
  const { communityId, me } = useHub();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const button = useRef(null);
  const box = useDismiss(open, () => setOpen(false));
  const max = me.limits?.mentions ?? 10;
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (text) => {
    setQuery(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setBusy(true);
      try {
        setRows((await communityHubApi.members(communityId, { q: text, pageSize: 8 })).results);
      } catch {
        setRows([]);
      } finally {
        setBusy(false);
      }
    }, 250);
  };
  const toggle = () => {
    if (!open && rows.length === 0) search("");
    setOpen((v) => !v);
  };
  const add = (person) => {
    button.current.focus({ preventScroll: true });
    setOpen(false);
    if (value.some((p) => p.id === person.id) || value.length >= max) return;
    onChange([...value, { id: person.id, fullName: person.fullName }]);
  };

  return (
    <div ref={box} className="relative" onKeyDown={(e) => { if (open && e.key === "Escape") button.current.focus(); }}>
      <button ref={button} type="button" onClick={toggle} aria-expanded={open} aria-label="Mention people" title="Mention people" className={small ? "btn-icon" : "btn-ghost !px-2"}>
        <AtSign size={16} aria-hidden /> {!small && "Mention"}
      </button>
      {open && (
        <div className={`absolute left-0 z-30 w-72 rounded-2xl border border-[var(--line)] bg-white p-2 shadow-float ${small ? "bottom-full mb-1" : "top-full mt-1"}`}>
          <input autoFocus value={query} onChange={(e) => search(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="Search members by name" aria-label="Search members to mention" className="field" />
          <ul className="mt-2 max-h-48 overflow-y-auto">
            {rows.length === 0 && <li className="px-2 py-2 text-[13px] text-stone-500">{busy ? "Searching…" : "Nobody found."}</li>}
            {rows.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => add(p)} className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2 text-left text-[14px] text-ink hover:bg-stone-100 focus-visible:!outline-offset-[-2px]">
                  <PersonAvatar person={p} size={28} /> <span className="truncate">{p.fullName}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
