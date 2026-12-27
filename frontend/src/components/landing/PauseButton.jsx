import { Pause, Play } from "lucide-react";

/** Stops and restarts something that moves on its own. */
export default function PauseButton({ paused, onToggle, what, className = "" }) {
  const Icon = paused ? Play : Pause;
  return (
    <button type="button" onClick={onToggle} aria-label={`${paused ? "Play" : "Pause"} ${what}`} className={`lp-pause ${className}`}>
      <Icon size={14} strokeWidth={2} aria-hidden />
    </button>
  );
}
