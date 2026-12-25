import { OVERALL, ROUNDS } from "@/components/landing/panels/sampleHire";
import { reportRing } from "../dot";
import { roundBar } from "../layout";
import { Note, Ring, Title } from "../parts";
import { rise, run } from "../time";

/** 6. Three rounds join into one score. The bar of the last one is what is left of the dark room. */
export default function Report({ t, L }) {
  const { report, size } = L;
  const [x, y, w] = report.card;
  const end = 22.3;
  return (
    <>
      <Title t={t} at={19.95} end={end} lines={["One report"]} xy={report.title} size={size} />
      <Ring at={report.ring} value={OVERALL} p={reportRing(t)} style={rise(t, 20, end)}>
        <span className="f-verdict" style={rise(t, 21.35)}>AI recommends: <strong>Strong yes</strong></span>
      </Ring>
      <div className="f-at" style={rise(t, 0, end)}>
        <div className="f-card f-at" style={{ left: x, top: y, width: w, height: 132 + report.row * 3, opacity: run(t, 19.75, 0.4) }}>
          <p className="f-bar" style={{ height: 100 }}><strong>Aisha Khan</strong><span>Frontend Developer</span></p>
        </div>
        {ROUNDS.map(({ name, score, weight }, n) => {
          const bar = roundBar(L, n);
          return (
            <div key={name} className="f-round f-at" style={{ left: bar.x, top: bar.y, width: bar.w }}>
              <p style={rise(t, 20.05 + n * 0.1)}><strong>{name}</strong><span>counts {weight}%</span><b>{score}</b></p>
              <span className="f-meter" style={{ opacity: run(t, 19.9, 0.4) }}><i style={{ width: `${score}%`, transform: `scaleX(${n === 2 ? 1 : run(t, 20.1 + n * 0.12, 0.8)})` }} /></span>
            </div>
          );
        })}
      </div>
      <Note opacity={run(t, 20.2, 0.5) * (1 - run(t, 24.8, 0.2))} />
    </>
  );
}
