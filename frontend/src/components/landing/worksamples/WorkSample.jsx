import { createElement } from "react";
import { WORK_SAMPLES } from "./index";

/** A small drawing of the work a role is asked about. It plays once while its card is pointed at, or at once with `play`. */
export default function WorkSample({ role, play = false, className = "" }) {
  return (
    <svg viewBox="0 0 320 220" className={`${play ? "ws-play" : ""} ${className}`} aria-hidden="true" focusable="false">
      {createElement(WORK_SAMPLES.get(role))}
    </svg>
  );
}
