import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot, extend, useFrame, useThree } from "@react-three/fiber";
import {
  AmbientLight, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Euler, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedMesh, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, Path, Plane, PlaneGeometry, Quaternion, Raycaster, ShadowMaterial, Shape, ShapeGeometry, SRGBColorSpace, Vector2, Vector3,
} from "three";
import { drawn } from "@/lib/turns";
import PaperBurst from "./PaperBurst";
import { EYE, FRONT, LINES_END, PITCH_U, PRINT, RAISED, RAISED_PRINT, SHEETS, SHEET_H, SHEET_W, STAGE_H, STAGE_W, TILT, nameLines, raisedSheet } from "./heroDesk";

// Only what this scene is made of: the ready-made <Canvas> brings all of three.js along.
extend({ AmbientLight, DirectionalLight, Group, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, ShadowMaterial });

const THICKNESS = 3;
const REACH = 150; // how far from the pointer sheets still answer
const RISE = 46;
const LEAN = 0.16;
const TURN = 0.14; // how far the raised sheet turns after the pointer, in radians
const SPEED = 9;

const SEATED = new Quaternion().setFromEuler(new Euler(TILT - Math.PI / 2, 0, 0));
const DESK = new Plane().setFromNormalAndCoplanarPoint(new Vector3(0, Math.cos(TILT), Math.sin(TILT)), new Vector3(0, FRONT, 0));
const FOV = (2 * Math.atan(STAGE_H / 2 / EYE) * 180) / Math.PI;

function rounded(path, w, h, r) {
  const [x, y] = [w / 2, h / 2];
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  path.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2);
  path.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  path.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return path;
}

/** Draws in white on nothing, so a material's colour tints it. */
function printTexture(w, h, k, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w * k;
  canvas.height = h * k;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.userData.redraw = (...args) => {
    const c = canvas.getContext("2d");
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = c.strokeStyle = "#fff";
    draw(c, ...args);
    texture.needsUpdate = true;
  };
  texture.userData.redraw();
  return texture;
}

function stamp(c, { portrait: [x, y, r] }, bars) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  bars.forEach(([bx, by, w, h]) => c.roundRect(bx, by, w, h, h / 2));
  c.fill();
}

function drawRaised(c, role) {
  const { bars, name: [x, y, step] } = RAISED_PRINT;
  stamp(c, RAISED_PRINT, bars.slice(role ? 2 : 0));
  c.font = `600 18px ${getComputedStyle(document.body).fontFamily}`;
  nameLines(role).forEach((line, n) => c.fillText(line, x, y + n * step, 118));
}

/** The theme's colours, read from the page so they are defined once, in landing.css. */
function themeColours(el) {
  const css = getComputedStyle(el);
  const rgb = (name) => new Color(`rgb(${css.getPropertyValue(name).trim().split(/\s+/).join(",")})`);
  const hex = (name) => new Color(css.getPropertyValue(name).trim());
  return { brand: rgb("--brand-rgb"), edge: rgb("--brand-hover-rgb"), soft: rgb("--brand-soft-rgb"), grey: hex("--line-strong"), line: hex("--line"), paper: hex("--paper") };
}

/** Lines running away under the sheets, melting into the page towards the back. */
function deskLines({ line, paper }) {
  const points = [];
  const colours = [];
  for (let n = 0; n < 14; n++) {
    const u = (n - 6.5) * PITCH_U;
    points.push(u, -1, 20, u, -1, -LINES_END);
    colours.push(...line.toArray(), ...paper.toArray());
  }
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)).setAttribute("color", new Float32BufferAttribute(colours, 3));
}

function Desk({ picked, role, onReady }) {
  const { gl, camera, invalidate } = useThree();
  const bodies = useRef(null);
  const prints = useRef([]);
  const raised = useRef(null);
  const burst = useRef(null);
  const pointer = useRef({ desk: null, x: 0, y: 0 });
  const state = useRef(null);
  const aim = useMemo(() => new Object3D(), []);

  const assets = useMemo(() => {
    const colours = themeColours(gl.domElement);
    const body = new ExtrudeGeometry(rounded(new Shape(), SHEET_W, SHEET_H, 5), { depth: THICKNESS, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2);
    const { w, h, depth } = RAISED;
    const outer = rounded(new Shape(), w, h, 17);
    outer.holes.push(rounded(new Path(), w - 14, h - 14, 11));
    return {
      colours,
      body,
      face: new PlaneGeometry(SHEET_W, SHEET_H).rotateX(-Math.PI / 2).translate(0, THICKNESS + 0.4, 0),
      lines: deskLines(colours),
      frame: new ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -depth / 2),
      pane: new ShapeGeometry(rounded(new Shape(), w - 12, h - 12, 12)),
      sheets: PRINT.bars.map((bars) =>
        printTexture(SHEET_W, SHEET_H, 3, (c) => {
          stamp(c, PRINT, bars);
          c.beginPath();
          c.roundRect(0.5, 0.5, SHEET_W - 1, SHEET_H - 1, 5);
          c.stroke();
        }),
      ),
      raised: printTexture(w, h, 4, drawRaised),
      byPrint: PRINT.bars.map((_, n) => SHEETS.filter((s) => s.print === n)),
    };
  }, [gl]);

  useEffect(
    () => () => {
      [assets.body, assets.face, assets.lines, assets.frame, assets.pane, assets.raised, ...assets.sheets].forEach((a) => a.dispose());
    },
    [assets],
  );

  useEffect(() => {
    invalidate();
  }, [picked, role, invalidate]);

  useEffect(() => {
    const ray = new Raycaster();
    const at = new Vector2();
    const hit = new Vector3();
    let last = null;

    const locate = (e) => {
      const r = gl.domElement.getBoundingClientRect();
      at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
      return Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
    };
    const leave = () => {
      if (!last) return;
      last = null;
      pointer.current = { desk: null, x: 0, y: 0 };
      invalidate();
    };
    const move = (e) => {
      if (!locate(e)) return leave();
      ray.setFromCamera(at, camera);
      const desk = ray.ray.intersectPlane(DESK, hit) && { u: hit.x, v: -hit.z / Math.cos(TILT) };
      pointer.current = { desk, x: at.x, y: at.y };
      const now = { x: (at.x * STAGE_W) / 2, y: (at.y * STAGE_H) / 2, t: e.timeStamp };
      if (last) {
        const [dx, dy, dt] = [now.x - last.x, now.y - last.y, Math.max(8, now.t - last.t) / 1000];
        const far = Math.hypot(dx, dy);
        // A quick sweep of the hand throws paper; slow movement does not.
        if (far > 14 && far / dt > 900) burst.current?.emit(now.x, now.y, Math.min(4, Math.round(far / 18)), { vx: (dx / dt) * 0.16, vy: (dy / dt) * 0.16, power: 260 });
      }
      last = now;
      invalidate();
    };
    const press = (e) => {
      if (!locate(e) || e.target.closest?.("a, button, form, header")) return;
      burst.current?.emit((at.x * STAGE_W) / 2, (at.y * STAGE_H) / 2, 34);
      invalidate();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", press, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [gl, camera, invalidate]);

  // Frames are only drawn on request: this asks for the next one until everything has come to rest.
  useFrame((_, delta) => {
    const first = !state.current;
    if (first) {
      state.current = {
        sheets: SHEETS.map(() => ({ y: 0, rx: 0, rz: 0, gone: 0 })),
        up: { t: 0, slot: raisedSheet(picked), role, thrown: false, rx: 0, ry: 0 },
        pose: new Object3D(),
        from: new Vector3(),
        to: new Vector3(...RAISED.at),
        lean: new Quaternion(),
        turn: new Euler(),
      };
    }
    const { sheets, up, pose, from, to, lean, turn } = state.current;
    const dt = Math.min(delta, 1 / 30);
    const ease = (speed) => 1 - Math.exp(-speed * dt);
    let moving = first;
    const follow = (now, goal, speed = SPEED) => {
      for (const key in goal) {
        const gap = goal[key] - now[key];
        if (Math.abs(gap) < (key === "y" ? 0.05 : 0.0005)) now[key] = goal[key];
        else {
          now[key] += gap * ease(speed);
          moving = true;
        }
      }
    };

    // The raised sheet: down to its place first when another role is picked, then up with the new one.
    const wanted = raisedSheet(picked);
    const swap = up.slot !== wanted || up.role !== role;
    if (swap && up.t < 0.03) {
      Object.assign(up, { slot: wanted, role });
      assets.raised.userData.redraw(role);
      moving = true;
    }
    const down = up.slot !== wanted || up.role !== role;
    follow(up, { t: down ? 0 : 1 }, down ? 13 : 4.6);
    follow(up, { rx: -pointer.current.y * TURN * 0.6, ry: pointer.current.x * TURN });
    if (!up.thrown && up.t > 0.55) {
      up.thrown = true;
      burst.current?.emit(RAISED.at[0], RAISED.at[1], 64, { power: 760 });
    }
    const home = SHEETS[up.slot];
    const v = home.v + SHEET_H / 2;
    from.set(home.u, FRONT + v * Math.sin(TILT), -v * Math.cos(TILT));
    raised.current.position.lerpVectors(from, to, up.t);
    raised.current.position.z += Math.sin(up.t * Math.PI) * 90;
    lean.setFromEuler(turn.set(RAISED.turn[0] + up.rx, RAISED.turn[1] + up.ry, RAISED.turn[2]));
    raised.current.quaternion.slerpQuaternions(SEATED, lean, up.t);
    raised.current.scale.setScalar(SHEET_W / RAISED.w + (1 - SHEET_W / RAISED.w) * up.t);

    // The desk.
    const { desk } = pointer.current;
    SHEETS.forEach((s, i) => {
      const goal = { y: 0, rx: 0, rz: 0, gone: i === up.slot ? 1 : 0 };
      if (desk) {
        const du = desk.u - s.u;
        const dv = desk.v - (s.v + SHEET_H / 2);
        const pull = Math.exp(-((du * du + dv * dv) / (REACH * REACH)));
        goal.y = RISE * pull;
        goal.rx = -Math.max(-1, Math.min(1, dv / REACH)) * LEAN * pull;
        goal.rz = -Math.max(-1, Math.min(1, du / REACH)) * LEAN * pull;
      }
      const now = sheets[i];
      follow(now, goal);
      pose.position.set(s.u, now.y, -(s.v + SHEET_H / 2));
      pose.rotation.set(now.rx, 0, now.rz);
      pose.scale.setScalar(1 - now.gone);
      pose.updateMatrix();
      bodies.current.setMatrixAt(i, pose.matrix);
      prints.current[s.print].setMatrixAt(Math.floor(i / PRINT.bars.length), pose.matrix);
    });
    bodies.current.instanceMatrix.needsUpdate = true;
    prints.current.forEach((p) => { p.instanceMatrix.needsUpdate = true; });

    if (moving) invalidate();
    // Tell the page once this first frame is on screen.
    if (first) requestAnimationFrame(() => onReady?.());
  });

  const { colours } = assets;
  return (
    <>
      <ambientLight intensity={2.2} />
      <primitive object={aim} position={[0, FRONT + 120, -160]} />
      <directionalLight
        castShadow
        target={aim}
        position={[-160, 620, 420]}
        intensity={1.2}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-820}
        shadow-camera-right={820}
        shadow-camera-top={420}
        shadow-camera-bottom={-420}
        shadow-camera-near={100}
        shadow-camera-far={1900}
        shadow-radius={3}
        shadow-normalBias={0.6}
      />
      <group position-y={FRONT} rotation-x={TILT}>
        <lineSegments geometry={assets.lines}>
          <lineBasicMaterial vertexColors />
        </lineSegments>
        <mesh receiveShadow position={[0, -0.5, -400]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2200, 1000]} />
          <shadowMaterial transparent opacity={0.12} />
        </mesh>
        <instancedMesh ref={bodies} args={[assets.body, null, SHEETS.length]} castShadow receiveShadow frustumCulled={false}>
          <meshLambertMaterial />
        </instancedMesh>
        {assets.byPrint.map((sheets, n) => (
          <instancedMesh key={n} ref={(el) => { prints.current[n] = el; }} args={[assets.face, null, sheets.length]} frustumCulled={false}>
            <meshBasicMaterial map={assets.sheets[n]} color={colours.grey} transparent depthWrite={false} />
          </instancedMesh>
        ))}
      </group>
      <group ref={raised}>
        <mesh geometry={assets.pane}>
          <meshBasicMaterial color={colours.brand} transparent opacity={0.1} depthWrite={false} side={DoubleSide} />
        </mesh>
        <mesh position-z={2}>
          <planeGeometry args={[RAISED.w, RAISED.h]} />
          <meshBasicMaterial map={assets.raised} color={colours.brand} transparent depthWrite={false} />
        </mesh>
        <mesh geometry={assets.frame}>
          <meshLambertMaterial color={colours.brand} />
        </mesh>
      </group>
      <PaperBurst ref={burst} colours={colours} />
    </>
  );
}

const SCENE = {
  flat: true,
  shadows: "percentage",
  dpr: [1, 1.5],
  gl: { alpha: true, antialias: true, powerPreference: "low-power" },
  camera: { fov: FOV, near: 50, far: 4000, position: [0, 0, EYE] },
};

/** Lets the graphics card prepare the programs on its own, while the page goes on, and only then starts drawing. */
async function warmUp({ gl, scene, camera, setFrameloop, invalidate }) {
  gl.debug.checkShaderErrors = false; // asking for the result would make the page wait for the graphics card
  await drawn();
  await gl.compileAsync(scene, camera);
  setFrameloop("demand");
  invalidate();
}

/** The hero's 3D picture. Draws only while something moves. `onLost` is called if the browser takes the 3D context away. */
export default function HeroCanvas({ picked, role, onReady, onLost }) {
  const canvas = useRef(null);
  const [root, setRoot] = useState(null);
  const [error, setError] = useState(null);
  if (error) throw error; // the still picture stays

  useEffect(() => {
    const el = canvas.current;
    const made = createRoot(el);
    let frameloop = "never"; // until its programs are ready
    const created = (state) => warmUp(state).then(() => { frameloop = "demand"; }, setError);
    const lost = () => onLost?.();
    el.addEventListener("webglcontextlost", lost, { once: true });
    const watch = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (!width || !height) return;
      const size = { width, height, top: 0, left: 0 };
      made.configure({ ...SCENE, frameloop, size, onCreated: created }).then(drawn).then(() => setRoot(made), setError);
    });
    watch.observe(el.parentElement);
    return () => {
      watch.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      made.unmount();
    };
  }, [onLost]);

  useEffect(() => {
    root?.render(<Desk picked={picked} role={role} onReady={onReady} />);
  }, [root, picked, role, onReady]);

  return (
    <div className="h-full w-full" style={{ pointerEvents: "none" }} aria-hidden="true">
      <canvas ref={canvas} className="block" />
    </div>
  );
}
