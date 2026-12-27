import { useImperativeHandle, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Object3D } from "three";
import { FRONT } from "./heroDesk";

const COUNT = 120;
const GRAVITY = 820;
const LIFE = 1.5;
const spread = (n) => (Math.random() - 0.5) * n;

/** Scraps of paper thrown from a point of the stage. They fall back to the desk and are gone. `ref.current.emit(x, y, count, { vx, vy, power })`. */
export default function PaperBurst({ ref, colours }) {
  const mesh = useRef(null);
  const next = useRef(0);
  const live = useRef(false);
  const pose = useMemo(() => new Object3D(), []);
  const pieces = useMemo(() => Array.from({ length: COUNT }, () => ({ left: 0, p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], spin: [0, 0, 0], size: 1 })), []);

  useImperativeHandle(ref, () => ({
    emit(x, y, count, { vx = 0, vy = 0, power = 520 } = {}) {
      for (let n = 0; n < count; n++) {
        const i = next.current;
        next.current = (i + 1) % COUNT;
        Object.assign(pieces[i], {
          left: LIFE * (0.6 + Math.random() * 0.4),
          p: [x + spread(24), y + spread(24), 90 + spread(40)],
          v: [vx + spread(power), vy + spread(power) + power * 0.35, spread(power * 0.6)],
          r: [spread(6), spread(6), spread(6)],
          spin: [spread(14), spread(14), spread(14)],
          size: 0.6 + Math.random() * 0.9,
        });
        mesh.current.setColorAt(i, Math.random() < 0.72 ? colours.brand : Math.random() < 0.5 ? colours.edge : colours.soft);
      }
      mesh.current.instanceColor.needsUpdate = true;
      live.current = true;
    },
  }), [pieces, colours]);

  useFrame(({ invalidate }, delta) => {
    if (!live.current && mesh.current.visible === false) return;
    const dt = Math.min(delta, 1 / 30);
    let any = false;
    pieces.forEach((piece, i) => {
      if (piece.left > 0) {
        piece.left -= dt;
        piece.v[1] -= GRAVITY * dt;
        const drag = Math.exp(-1.6 * dt);
        for (let a = 0; a < 3; a++) {
          piece.v[a] *= drag;
          piece.p[a] += piece.v[a] * dt;
          piece.r[a] += piece.spin[a] * dt;
        }
        if (piece.p[1] < FRONT) piece.left = 0;
        any = true;
      }
      pose.position.set(...piece.p);
      pose.rotation.set(...piece.r);
      pose.scale.setScalar(piece.left > 0 ? piece.size * Math.min(1, piece.left * 3) : 0);
      pose.updateMatrix();
      mesh.current.setMatrixAt(i, pose.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.visible = any;
    live.current = any;
    if (any) invalidate();
  });

  return (
    <instancedMesh ref={mesh} args={[null, null, COUNT]} frustumCulled={false} visible={false}>
      <planeGeometry args={[9, 12.4]} />
      <meshLambertMaterial side={DoubleSide} />
    </instancedMesh>
  );
}
