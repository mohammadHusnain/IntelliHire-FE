import LiquidDrop from "@/components/shared/LiquidDrop";

/** Every role on one line. A drop of ink runs to the live one. Underneath it is an ordinary range input, so keys and fingers work as everywhere. */
export default function RoleSlider({ names, live, onChange }) {
  const last = names.length - 1;
  return (
    <div className="lp-slider">
      <span aria-hidden className="lp-slider-marks">{names.map((name, n) => <i key={name} data-on={n === live} />)}</span>
      <LiquidDrop at={live} r={7} place={(box) => [7 + (live / last) * (box.clientWidth - 14), box.clientHeight / 2]} />
      <input type="range" min={0} max={last} step={1} value={live} onChange={(e) => onChange(Number(e.target.value))} aria-label="Role" aria-valuetext={`${names[live]}, ${live + 1} of ${names.length}`} />
    </div>
  );
}
