import { useId, useRef, useState } from "react";
import { ArrowUpDown, ChevronDown, Search } from "lucide-react";
import Floating from "./Floating";
import OptionList, { Dot } from "./OptionList";
import { asOption, keyMove, matching, next } from "./options";

const LONG = 9; // more choices than this can be searched
const byTouch = () => window.matchMedia?.("(pointer: coarse)").matches;

/**
 * Pick one from a list. It works like the browser's own select (arrows, Home, End, typing a word, Enter, Escape) and
 * looks the same everywhere. `options` as in ./options; `placeholder` is shown while nothing is picked. A long list gets
 * a search box; `sort` marks one that orders a list. Name it with `label`, or with a <label htmlFor> and `id`.
 */
export default function Select({ id, label, value, onChange, options, placeholder = "Select…", searchLabel = "Search", search, sort, disabled, invalid, width, autoFocus, className = "", ...rest }) {
  const own = useId();
  const listId = `${id || own}-list`;
  const button = useRef(null);
  const typed = useRef({ word: "", at: 0 });
  const [anchor, setAnchor] = useState(null); // open while there is one
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);

  const all = options.map(asOption);
  const picked = all.find((o) => o.value === value);
  const searchable = search ?? all.length > LONG;
  const shown = anchor && searchable ? matching(all, query) : all;

  const open = (word = "") => {
    if (disabled) return;
    setQuery(searchable ? word : "");
    setActive(word && searchable ? 0 : Math.max(all.indexOf(picked), next(all, -1, 1)));
    setAnchor(button.current);
    button.current.focus({ preventScroll: true }); // Safari does not focus a button that is pressed
  };
  const close = () => { setAnchor(null); setQuery(""); };
  const leave = () => { close(); button.current?.focus({ preventScroll: true }); };
  const pick = (o) => { leave(); if (o.value !== value) onChange(o.value); };

  /** Typing "re" goes to "Rejected". The same letter again goes to the next one that starts with it. */
  const toWord = (key) => {
    const now = Date.now(), last = typed.current;
    const word = now - last.at < 700 ? last.word + key.toLowerCase() : key.toLowerCase();
    typed.current = { word, at: now };
    const same = [...word].every((c) => c === word[0]);
    const find = same ? word[0] : word;
    const from = same ? active + 1 : Math.max(0, active);
    const order = [...all.keys()].map((i) => (i + from) % all.length);
    const hit = order.find((i) => !all[i].disabled && all[i].label.toLowerCase().startsWith(find));
    if (hit !== undefined) setActive(hit);
  };

  const onKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey && !/^Arrow/.test(e.key)) return;
    const letter = e.key.length === 1 && e.key !== " ";
    const inBox = e.target.tagName === "INPUT";
    if (!anchor) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); open(); }
      else if (letter) { e.preventDefault(); open(e.key); if (!searchable) toWord(e.key); }
      return;
    }
    if (e.key === "Tab") { if (inBox) { e.preventDefault(); leave(); } else close(); return; }
    // The open list has the key: a dialog around it must not close with it, a form must not be sent.
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); leave(); return; }
    if (e.key === "Enter" || (e.key === " " && !inBox)) {
      e.preventDefault();
      if (shown[active] && !shown[active].disabled) pick(shown[active]);
      return;
    }
    if (!inBox && (e.key === "Home" || e.key === "End")) { e.preventDefault(); setActive(e.key === "Home" ? next(shown, -1, 1) : next(shown, shown.length, -1)); return; }
    const to = keyMove(e.key, shown, active);
    if (to !== null) { e.preventDefault(); setActive(to); }
    else if (letter && !inBox && !searchable) { e.preventDefault(); toWord(e.key); }
  };

  const pointsAt = anchor && shown[active] ? `${listId}-${active}` : undefined;
  return (
    <>
      <button
        {...rest}
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? listId : undefined}
        aria-activedescendant={pointsAt}
        aria-invalid={invalid ? "true" : undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        onClick={() => (anchor ? leave() : open())}
        onKeyDown={onKeyDown}
        className={`field pick ${className}`}
      >
        {sort && <ArrowUpDown size={14} aria-hidden className="shrink-0 text-stone-500" />}
        {picked?.tone && <Dot tone={picked.tone} />}
        <span className={`min-w-0 flex-1 truncate ${picked ? "" : "pick-blank"}`}>{picked?.label ?? (value || placeholder)}</span>
        <ChevronDown size={16} aria-hidden className="pick-arrow" />
      </button>
      {anchor && (
        <Floating anchor={anchor} onClose={close} width={width ?? (all.some((o) => o.hint) ? 280 : 0)} onKeyDown={onKeyDown}>
          {searchable && (
            <div className="pick-search">
              <Search size={16} aria-hidden className="shrink-0 text-stone-400" />
              {/* On a phone the keyboard would cover the list, so there it waits for a tap. */}
              <input
                type="text"
                role="combobox"
                ref={(el) => { if (el && !el.dataset.ready) { el.dataset.ready = "1"; if (!byTouch()) el.focus({ preventScroll: true }); } }}
                aria-label={searchLabel}
                aria-expanded="true"
                aria-autocomplete="list"
                aria-controls={listId}
                aria-activedescendant={pointsAt}
                autoComplete="off"
                spellCheck={false}
                placeholder={searchLabel}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0); }}
              />
            </div>
          )}
          <OptionList id={listId} label={label || searchLabel} options={shown} active={active} value={value} onPoint={setActive} onPick={pick} empty={query ? `Nothing matches “${query.trim()}”.` : undefined} />
        </Floating>
      )}
    </>
  );
}
