import logo from "@/assets/logo/logo.png";
import { inOut, rise, run } from "../time";

/** 9. The dot is back in our name, where the film began. */
export default function Logo({ t, L: { W, logo: { x, y, w, line, text } } }) {
  const [show, end] = [run(t, 28.05, 0.8, inOut), 29.5];
  return (
    <>
      <img src={logo} alt="" decoding="sync" className="f-at" style={{ left: x, top: y, width: w, clipPath: `inset(0 ${(1 - show) * 100}% 0 0)`, opacity: 1 - run(t, end, 0.4, inOut) }} />
      <p className="f-lead f-tagline" style={{ width: W, top: line, fontSize: text, ...rise(t, 28.5, end + 0.05) }}>Interviews that find real talent</p>
    </>
  );
}
