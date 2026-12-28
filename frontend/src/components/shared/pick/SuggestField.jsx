import { useId, useState } from "react";
import AuthField from "@/components/shared/AuthField";
import Floating from "./Floating";
import OptionList from "./OptionList";
import { asOption, keyMove, matching } from "./options";

/** A text field that offers words used before. Anything else may be written too. `onPick(word)` gets the chosen one. */
export default function SuggestField({ options, value, onPick, onChange, ...props }) {
  const listId = `${useId()}-list`;
  const [anchor, setAnchor] = useState(null);
  const [active, setActive] = useState(-1);
  const all = options.map(asOption);
  // A word that is on the list already shows the whole list, to change it.
  const shown = all.some((o) => o.label === value) ? all : matching(all, value || "");
  const open = Boolean(anchor) && shown.length > 0;
  const close = () => { setAnchor(null); setActive(-1); };
  const show = (e) => { if (!e.currentTarget.disabled) setAnchor(e.currentTarget); };

  return (
    <>
      <AuthField
        {...props}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        onClick={show}
        onBlur={close}
        onChange={(e) => { onChange(e); show(e); setActive(-1); }}
        onKeyDown={(e) => {
          if (!open) { if (e.key === "ArrowDown") { e.preventDefault(); show(e); } return; }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
          if (e.key === "Enter" && shown[active]) { e.preventDefault(); onPick(shown[active].value); close(); return; }
          const to = keyMove(e.key, shown, active);
          if (to !== null) { e.preventDefault(); setActive(to); }
        }}
      />
      {open && (
        <Floating anchor={anchor} onClose={close} height={280}>
          <OptionList id={listId} label={props.label} options={shown} active={active} value={value} onPoint={setActive} onPick={(o) => { onPick(o.value); close(); }} />
        </Floating>
      )}
    </>
  );
}
