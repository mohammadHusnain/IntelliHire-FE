import { Chip } from "../parts";
import { PUBLISH } from "../layout";
import { typed } from "../dot";
import { linear, rise, run } from "../time";

const NEEDS = ["React", "TypeScript", "Testing", "2 years of experience"];

/** 1. A role types itself, says what it needs, and is published. */
export default function Role({ t, L: { role } }) {
  const letters = role.lines.join("").length;
  const [shown, end] = [typed(t, letters), 3.35];
  const press = 1 - 0.07 * Math.sin(Math.PI * run(t, 3, 0.3, linear));
  return (
    <>
      <p className="f-soft f-at" style={{ left: role.x + 8, top: role.y - 76, ...rise(t, 0.55, end) }}>New role</p>
      <p className="f-title" style={{ left: role.x, top: role.y, fontSize: role.size, ...rise(t, 0, end) }}>
        {role.lines.map((line, n) => (
          <span key={line} className="f-type">{line.slice(0, Math.max(0, shown - role.lines.slice(0, n).join("").length))}</span>
        ))}
      </p>
      <p className="f-chips f-at" style={{ left: role.chips[0], top: role.chips[1], width: role.chips[2] }}>
        {NEEDS.map((need, n) => <Chip key={need} style={rise(t, 1.75 + n * 0.12, end + n * 0.03)}>{need}</Chip>)}
      </p>
      <div className="f-at" style={{ left: role.publish[0], top: role.publish[1], ...rise(t, 2.2, end + 0.1) }}>
        <span className="f-button" style={{ width: PUBLISH.w, height: PUBLISH.h, transform: `scale(${press})` }}>Publish</span>
      </div>
    </>
  );
}
