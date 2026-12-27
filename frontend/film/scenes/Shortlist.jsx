import { APPLICANTS } from "@/components/landing/panels/sampleHire";
import { sorted } from "../dot";
import { Meter, Title } from "../parts";
import { mix, rise, run } from "../time";

/** 4. The five applicants change places into their order. */
export default function Shortlist({ t, L: { rank } }) {
  const [x, y, w] = rank.list;
  const [order, end] = [sorted(t), 14.45];
  return (
    <>
      <Title t={t} at={12.3} end={end} lines={["A ranked", "shortlist"]} xy={rank.title} size={rank.size} />
      <div className="f-card f-at" style={{ left: x, top: y, width: w, height: rank.head + rank.row * 5, ...rise(t, 12.1, Infinity, 90) }}>
        <p className="f-bar" style={{ height: rank.head }}><strong>Frontend Developer</strong><span>5 applicants</span></p>
        {APPLICANTS.map(({ name, match, applied }, n) => {
          const [enter, kept] = [run(t, 12.3 + applied * 0.07, 0.55), n < 3];
          return (
            <div key={name} className="f-row" style={{ height: rank.row, top: rank.head + rank.row * mix(applied, n, order), zIndex: 5 - n, opacity: enter * (kept ? 1 : 1 - 0.62 * run(t, 13.85, 0.4)) }}>
              <span className="f-rank" style={{ opacity: run(t, 13.7, 0.3) }}>{n + 1}</span>
              <strong>{name}</strong>
              <Meter value={match} p={run(t, 12.5 + applied * 0.07, 0.7)} />
              <b>{match}%</b>
            </div>
          );
        })}
      </div>
    </>
  );
}
