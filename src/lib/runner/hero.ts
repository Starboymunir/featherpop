// The runner's hero: a stand-in Ms. Feather Pop built from simple shapes —
// blue, pink and purple hair, denim overall dress, white trainers and her
// wings — with her running, jumping, sliding and flying done in code.
// (Stand-in: the plan is to replace this with a proper sculpted model.)
//
// She faces -Z (away from the camera), so what the player mostly sees is her
// back: hair, wings, dress, shoes.

import * as THREE from "three";
import { bake, ball, box, capsule, propMaterial, toonRamp, tube, type Part } from "./kit";
import { FLY_HEIGHT, LANE_WIDTH, type RunnerState } from "./sim";

const SKIN = "#9c5b31";
const DENIM = "#2f5cc0";
const DENIM_DARK = "#23479a";
const WHITE = "#ffffff";
const HAIR_DARK = "#1d1757";
const HAIR_BLUE = "#2f5bff";
const HAIR_PINK = "#ff42a8";
const HAIR_PURPLE = "#8d42ff";
const SHOE_PINK = "#ff4fa8";
const SHOE_BLUE = "#3f8cff";
const GOLD = "#ffc83a";
/** Wing feathers from the top of the fan to the bottom, like her picture. */
const WING = ["#ffffff", "#ffffff", "#ffd9ee", "#ff6dbb", "#58c2ff", "#6f7dff", "#9a4dff"];

const HIP = 0.66;

export interface Hero {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  /** Running-cycle clock. */
  phase: number;
}

function limb(parts: Part[], material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(bake(parts), material);
}

function wingParts(): Part[] {
  const parts: Part[] = [];
  const lengths = [0.78, 0.9, 0.96, 0.9, 0.78, 0.64, 0.5];
  lengths.forEach((len, i) => {
    const a = 1.05 - i * 0.3; // fan: up-and-out round to down-and-out
    parts.push({
      geo: ball(1, 10),
      color: WING[i],
      scale: [len / 2, 0.1, 0.03],
      pos: [Math.cos(a) * (len / 2 + 0.05), Math.sin(a) * (len / 2 + 0.05), i * 0.004],
      rot: [0, 0, a],
    });
  });
  // Short white feathers over the base of the fan.
  [0.8, 0.35, -0.1, -0.5].forEach((a, i) => {
    parts.push({ geo: ball(1, 8), color: WHITE, scale: [0.22, 0.085, 0.035], pos: [Math.cos(a) * 0.24, Math.sin(a) * 0.24, -0.03 - i * 0.003], rot: [0, 0, a] });
  });
  return parts;
}

export function buildHero(): Hero {
  const mat = propMaterial();
  const wingMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide });

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = HIP;
  root.add(body);

  // Dress, T-shirt, straps. Front is -Z.
  body.add(
    limb(
      [
        { geo: tube(0.25, 0.41, 0.52, 14), color: DENIM, pos: [0, 0.17, 0] },
        { geo: tube(0.415, 0.415, 0.035, 14), color: DENIM_DARK, pos: [0, -0.085, 0] },
        { geo: tube(0.215, 0.25, 0.36, 12), color: WHITE, pos: [0, 0.57, 0] },
        { geo: ball(0.13, 10), color: WHITE, pos: [-0.27, 0.68, 0] },
        { geo: ball(0.13, 10), color: WHITE, pos: [0.27, 0.68, 0] },
        { geo: box(0.3, 0.26, 0.06), color: DENIM, pos: [0, 0.52, -0.2] },
        { geo: box(0.075, 0.36, 0.05), color: DENIM, pos: [-0.11, 0.58, 0.2], rot: [0, 0, -0.12] },
        { geo: box(0.075, 0.36, 0.05), color: DENIM, pos: [0.11, 0.58, 0.2], rot: [0, 0, 0.12] },
        { geo: box(0.3, 0.1, 0.05), color: DENIM, pos: [0, 0.42, 0.22] },
        { geo: ball(0.03, 6), color: GOLD, pos: [-0.12, 0.62, -0.235] },
        { geo: ball(0.03, 6), color: GOLD, pos: [0.12, 0.62, -0.235] },
        { geo: tube(0.075, 0.075, 0.1, 8), color: SKIN, pos: [0, 0.8, 0] },
      ],
      mat,
    ),
  );

  // Head: skin, hair with its coloured streaks, face.
  const head = new THREE.Group();
  head.position.y = 1.0;
  head.add(
    limb(
      [
        { geo: ball(0.4, 16), color: SKIN },
        { geo: ball(0.43, 16), color: HAIR_DARK, pos: [0, 0.07, 0.09], scale: [1.03, 0.98, 1] },
        { geo: ball(0.4, 14), color: HAIR_DARK, pos: [0, -0.26, 0.24], scale: [1.0, 1.0, 0.52] },
        // streaks down the back (what the camera sees)
        { geo: capsule(0.085, 0.62), color: HAIR_PINK, pos: [-0.26, -0.2, 0.4], rot: [0.1, 0, 0.07], scale: [1, 1, 0.55] },
        { geo: capsule(0.09, 0.66), color: HAIR_BLUE, pos: [-0.09, -0.2, 0.44], rot: [0.1, 0, 0.02], scale: [1, 1, 0.55] },
        { geo: capsule(0.09, 0.66), color: HAIR_PURPLE, pos: [0.09, -0.2, 0.44], rot: [0.1, 0, -0.02], scale: [1, 1, 0.55] },
        { geo: capsule(0.085, 0.62), color: HAIR_BLUE, pos: [0.26, -0.2, 0.4], rot: [0.1, 0, -0.07], scale: [1, 1, 0.55] },
        { geo: ball(0.2, 10), color: HAIR_PINK, pos: [-0.2, 0.36, 0.12], scale: [1, 0.5, 1.3] },
        { geo: ball(0.2, 10), color: HAIR_BLUE, pos: [0.17, 0.38, 0.1], scale: [1.1, 0.5, 1.3] },
        // sides
        { geo: ball(0.24, 10), color: HAIR_PINK, pos: [-0.37, -0.2, 0.06], scale: [0.55, 1.7, 0.9] },
        { geo: ball(0.24, 10), color: HAIR_BLUE, pos: [0.37, -0.2, 0.06], scale: [0.55, 1.7, 0.9] },
        // fringe
        { geo: box(0.2, 0.16, 0.08), color: HAIR_PURPLE, pos: [-0.17, 0.25, -0.33], rot: [0.2, 0, 0.5] },
        { geo: box(0.22, 0.16, 0.08), color: HAIR_BLUE, pos: [0.06, 0.28, -0.35], rot: [0.2, 0, -0.3] },
        { geo: box(0.16, 0.14, 0.08), color: HAIR_PINK, pos: [0.25, 0.2, -0.3], rot: [0.2, 0, -0.7] },
        // face
        { geo: ball(0.058, 8), color: "#1a0f2e", pos: [-0.14, -0.02, -0.365], scale: [1, 1.3, 0.5] },
        { geo: ball(0.058, 8), color: "#1a0f2e", pos: [0.14, -0.02, -0.365], scale: [1, 1.3, 0.5] },
        { geo: ball(0.02, 6), color: WHITE, pos: [-0.125, 0.01, -0.395] },
        { geo: ball(0.02, 6), color: WHITE, pos: [0.155, 0.01, -0.395] },
        { geo: ball(0.075, 8), color: "#e0705a", pos: [-0.25, -0.13, -0.3], scale: [1, 0.7, 0.4] },
        { geo: ball(0.075, 8), color: "#e0705a", pos: [0.25, -0.13, -0.3], scale: [1, 0.7, 0.4] },
        { geo: new THREE.TorusGeometry(0.1, 0.022, 6, 12, Math.PI), color: "#7a1f2b", pos: [0, -0.12, -0.375], rot: [0, 0, Math.PI] },
        { geo: new THREE.TorusGeometry(0.06, 0.016, 6, 10), color: GOLD, pos: [-0.4, -0.14, -0.02], rot: [0, Math.PI / 2, 0] },
        { geo: new THREE.TorusGeometry(0.06, 0.016, 6, 10), color: GOLD, pos: [0.4, -0.14, -0.02], rot: [0, Math.PI / 2, 0] },
      ],
      mat,
    ),
  );
  body.add(head);

  const arm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.3, 0.66, 0);
    g.add(limb([{ geo: capsule(0.07, 0.28), color: SKIN, pos: [0, -0.2, 0] }, { geo: ball(0.088, 8), color: SKIN, pos: [0, -0.42, 0] }], mat));
    body.add(g);
    return g;
  };
  const leg = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.13, 0, 0);
    g.add(
      limb(
        [
          { geo: capsule(0.095, 0.26), color: SKIN, pos: [0, -0.24, 0] },
          { geo: tube(0.1, 0.1, 0.13, 10), color: WHITE, pos: [0, -0.46, 0] },
          { geo: tube(0.104, 0.104, 0.035, 10), color: SHOE_PINK, pos: [0, -0.43, 0] },
          { geo: box(0.2, 0.13, 0.36), color: WHITE, pos: [0, -0.565, -0.06] },
          { geo: box(0.2, 0.11, 0.11), color: SHOE_BLUE, pos: [0, -0.555, 0.12] },
          { geo: box(0.215, 0.045, 0.38), color: SHOE_PINK, pos: [0, -0.64, -0.06] },
        ],
        mat,
      ),
    );
    body.add(g);
    return g;
  };

  // Wings: the right one is built, the left one is its mirror.
  const wingGeo = bake(wingParts());
  const wing = (side: -1 | 1) => {
    const mount = new THREE.Group();
    mount.position.set(side * 0.09, 0.62, 0.21);
    mount.scale.x = side;
    const pivot = new THREE.Group();
    pivot.add(new THREE.Mesh(wingGeo, wingMat));
    mount.add(pivot);
    body.add(mount);
    return pivot;
  };

  const hero: Hero = { root, body, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1), wingL: wing(-1), wingR: wing(1), phase: 0 };
  root.scale.setScalar(0.94);
  return hero;
}

const ease = (current: number, target: number, rate: number, dt: number) => current + (target - current) * Math.min(1, rate * dt);

/** Pose her for this frame from the state of the run. */
export function animateHero(h: Hero, s: RunnerState, time: number, dt: number): void {
  const running = s.phase === "running";
  const flying = s.flying > 0 || s.y > FLY_HEIGHT * 0.55;
  const sliding = s.sliding > 0 && s.y <= 0.01;
  const inAir = !flying && s.y > 0.05;
  if (running) h.phase += dt * (8.5 + s.speed * 0.42);
  const swing = Math.sin(h.phase);

  let lean = -0.16; // body tilt: forward is negative
  let hip = HIP + Math.abs(swing) * 0.05;
  let legL = swing * 0.95;
  let legR = -swing * 0.95;
  let armL = -swing * 0.85;
  let armR = swing * 0.85;
  let wingUp = 0.1 + Math.sin(h.phase * 0.5) * 0.1; // wing tips up/down
  let wingBack = 0.8; // folded back along her body

  if (!running) {
    // Standing: breathe, wings slowly opening and closing.
    lean = 0;
    hip = HIP + Math.sin(time * 2) * 0.015;
    legL = legR = 0;
    armL = armR = Math.sin(time * 2) * 0.06;
    wingUp = 0.25 + Math.sin(time * 2.2) * 0.14;
    wingBack = 0.2;
  } else if (flying) {
    lean = -1.25;
    hip = HIP;
    legL = -0.15 + Math.sin(time * 5) * 0.08;
    legR = -0.15 - Math.sin(time * 5) * 0.08;
    armL = armR = 2.95;
    wingUp = Math.sin(time * 10) * 0.6 + 0.15;
    wingBack = 0;
  } else if (sliding) {
    lean = 1.12;
    hip = 0.34;
    legL = 0.25;
    legR = 0.05;
    armL = armR = -0.5;
    wingUp = -0.25;
    wingBack = 0.9;
  } else if (inAir) {
    lean = -0.05;
    hip = HIP;
    legL = 0.85;
    legR = -0.55;
    armL = armR = 2.5;
    wingUp = 0.5 + Math.sin(time * 7) * 0.2;
    wingBack = 0.05;
  }

  h.body.rotation.x = ease(h.body.rotation.x, lean, 14, dt);
  h.body.position.y = ease(h.body.position.y, hip, 18, dt);
  // Lean into a lane change.
  const dx = s.lane * LANE_WIDTH - s.x;
  h.body.rotation.z = ease(h.body.rotation.z, THREE.MathUtils.clamp(-dx * 0.22, -0.3, 0.3), 12, dt);
  h.legL.rotation.x = ease(h.legL.rotation.x, legL, 22, dt);
  h.legR.rotation.x = ease(h.legR.rotation.x, legR, 22, dt);
  h.armL.rotation.x = ease(h.armL.rotation.x, armL, 20, dt);
  h.armR.rotation.x = ease(h.armR.rotation.x, armR, 20, dt);
  h.head.rotation.x = ease(h.head.rotation.x, flying ? 0.9 : sliding ? -0.6 : 0.1, 12, dt);
  for (const w of [h.wingL, h.wingR]) {
    w.rotation.z = ease(w.rotation.z, wingUp, 18, dt);
    w.rotation.y = ease(w.rotation.y, -wingBack, 10, dt);
  }

  h.root.position.set(s.x, s.y, 0);
  // Blink while she is safe after a bump.
  h.root.visible = !(running && s.safe > 0 && s.flying <= 0 && Math.floor(time * 14) % 2 === 0);
}
