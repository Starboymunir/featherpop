// The world the runner goes through: the trail through Feather Forest.
//
// The client asked for the game to leave the road ("off the street and in
// the jungle as in the storybook"), so there is no road here at all: a sandy
// trail winds between giant trees with pink and lilac crowns, ferns, flowers,
// glowing mushrooms and hanging vines, with streams to cross and a signpost
// now and then. The colours follow the app's own Feather Forest picture
// (public/media/scenes/zone-feather-forest.png).
//
// Nothing is loaded from a file: every shape is built in code, and each kind
// of thing is drawn in one go (instancing), which keeps it smooth on a phone.

import * as THREE from "three";
import { bake, ball, box, paint, propMaterial, seeded, toonRamp, tube, type Part } from "./kit";
import { LANE_WIDTH, type ObstacleKind } from "./sim";
import { BEHIND, ROAD_HALF, ROAD_LENGTH, Strip } from "./strip";

const SKY = { top: "#4fb2ff", mid: "#fff1d0", low: "#ffe3ef" };
const FOG = "#ffe4ee";
const GRASS = "#a9dd5e";
const TRUNK = "#6f4aa6";
const TRUNK_DARK = "#553488";
const WOOD = "#b06a30";
/** How far the painted ground under the trail reaches past the lanes on each side. */
const SHOULDER = 1.7;
const TRAIL_W = ROAD_HALF * 2 + SHOULDER * 2;
const ico = (r: number) => new THREE.IcosahedronGeometry(r, 0);
/** The cheapest round thing (8 faces), for small leaves and dots that are drawn hundreds of times. */
const gem = (r: number) => new THREE.OctahedronGeometry(r, 0);
const cone = (r: number, h: number, sides = 5) => new THREE.ConeGeometry(r, h, sides);

/** The trail and the grass beside it, painted as one strip that repeats. */
function trailTexture(): THREE.CanvasTexture {
  const S = 512;
  const t = paint(S, S, (c) => {
    const rnd = seeded(11);
    const u = (metres: number) => ((metres + TRAIL_W / 2) / TRAIL_W) * S;
    c.fillStyle = GRASS;
    c.fillRect(0, 0, S, S);
    // Tufts and little flowers on the grass shoulders.
    for (let i = 0; i < 260; i++) {
      const left = rnd() < 0.5;
      const x = left ? rnd() * u(-ROAD_HALF + 0.1) : u(ROAD_HALF - 0.1) + rnd() * (S - u(ROAD_HALF - 0.1));
      const y = rnd() * S;
      c.fillStyle = ["#93cf4e", "#bfe872", "#86c649", "#c9ee82"][Math.floor(rnd() * 4)];
      c.fillRect(x, y, 2 + rnd() * 3, 5 + rnd() * 7);
    }
    // The sandy trail: its two edges wander, and close up again where the strip repeats.
    const edge = (side: number, y: number) =>
      u(side * (ROAD_HALF + 0.28)) + side * (7 * Math.sin((2 * Math.PI * y) / S + side) + 4 * Math.sin((4 * Math.PI * y) / S + 1.3));
    const band = (grow: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      for (let y = 0; y <= S; y += 8) c.lineTo(edge(-1, y) - grow, y);
      for (let y = S; y >= 0; y -= 8) c.lineTo(edge(1, y) + grow, y);
      c.closePath();
      c.fill();
    };
    band(7, "#c9a865"); // damp, darker rim
    band(0, "#f1dba6");
    band(-16, "#f7e6bb"); // the well-trodden middle is lighter
    // Speckles, pebbles and worn patches. Drawn twice where they cross the join.
    const blob = (x: number, y: number, rx: number, ry: number, fill: string) => {
      c.fillStyle = fill;
      for (const dy of [0, -S, S]) {
        c.beginPath();
        c.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
      }
    };
    const inside = () => u(-ROAD_HALF) + rnd() * (u(ROAD_HALF) - u(-ROAD_HALF));
    for (let i = 0; i < 70; i++) blob(inside(), rnd() * S, 10 + rnd() * 22, 5 + rnd() * 9, "rgba(226, 196, 136, 0.5)");
    for (let i = 0; i < 46; i++) blob(inside(), rnd() * S, 3 + rnd() * 5, 2.5 + rnd() * 3.5, ["#cdb48c", "#b9a6c9", "#fff3d6"][i % 3]);
    // Between the lanes: a line of flat stepping stones, not painted road lines.
    for (const boundary of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
      for (let y = 20; y < S; y += 64) {
        const x = u(boundary) + (rnd() - 0.5) * 7;
        blob(x, y + (rnd() - 0.5) * 10, 9 + rnd() * 3, 5.5 + rnd() * 2, "#c3b3dd");
        blob(x - 1.5, y - 1.5, 6.5, 3.6, "#dcd0f0");
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, ROAD_LENGTH / TRAIL_W);
  t.anisotropy = 4;
  return t;
}

/** The wide meadow under everything else. */
function grassTexture(): THREE.CanvasTexture {
  const t = paint(256, 256, (c) => {
    const rnd = seeded(5);
    c.fillStyle = GRASS;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = ["rgba(147, 207, 78, 0.55)", "rgba(196, 236, 120, 0.5)", "rgba(126, 196, 86, 0.45)"][i % 3];
      const x = rnd() * 256;
      const y = rnd() * 256;
      const r = 10 + rnd() * 26;
      for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
        c.beginPath();
        c.ellipse(x + dx, y + dy, r, r * 0.6, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (let i = 0; i < 40; i++) {
      c.fillStyle = ["#ffffff", "#ffd6ec", "#fff2a6"][i % 3];
      c.fillRect(rnd() * 254, rnd() * 254, 2.4, 2.4);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A giant tree: a tall purple trunk with roots and a crown of round clumps. */
function treeGeometry(crown: [string, string, string], variant: number): THREE.BufferGeometry {
  const [main, light, shade] = crown;
  const lean = variant % 2 ? 0.06 : -0.05;
  const parts: Part[] = [
    { geo: tube(0.36, 0.66, 5.6, 8), color: TRUNK, pos: [0, 2.8, 0], rot: [0, 0, lean] },
    { geo: cone(0.42, 1.5), color: TRUNK_DARK, pos: [0.52, 0.5, 0.1], rot: [0, 0, -0.6] },
    { geo: cone(0.4, 1.4), color: TRUNK_DARK, pos: [-0.5, 0.45, -0.1], rot: [0, 0, 0.62] },
    { geo: cone(0.36, 1.3), color: TRUNK, pos: [0.05, 0.42, 0.52], rot: [0.62, 0, 0] },
    { geo: tube(0.13, 0.2, 2.2, 6), color: TRUNK, pos: [0.85, 5.1, 0], rot: [0, 0, -0.95] },
    { geo: tube(0.12, 0.18, 2, 6), color: TRUNK_DARK, pos: [-0.8, 4.7, 0.2], rot: [0.2, 0, 0.9] },
  ];
  const clumps: [number, number, number, number, string][] =
    variant % 2
      ? [[0, 7.4, 0, 2.3, main], [1.9, 6.5, 0.4, 1.7, light], [-1.8, 6.3, -0.3, 1.8, shade], [0.4, 6.1, 1.5, 1.5, main], [-0.5, 8.5, -0.6, 1.5, light]]
      : [[0.2, 7.1, 0, 2.5, main], [-2, 6.6, 0.5, 1.6, light], [2, 6.2, -0.4, 1.7, shade], [-0.3, 8.6, 0.3, 1.6, light], [0.5, 6, -1.6, 1.4, shade]];
  for (const [x, y, z, r, color] of clumps) parts.push({ geo: ball(r, 6), color, pos: [x, y, z], scale: [1, 0.74, 1] });
  // Vines hanging from the crown.
  const vines: [number, number, number, number][] = variant % 2 ? [[1.9, 5.6, 0.5, 2.6], [-1.3, 5.5, -0.9, 1.9]] : [[-2, 5.7, 0.6, 2.9], [1.7, 5.4, -0.5, 2.1], [0.4, 5.2, 1.5, 1.6]];
  for (const [x, top, z, length] of vines) {
    parts.push({ geo: tube(0.035, 0.035, length, 4), color: "#3f9f4a", pos: [x, top - length / 2, z] });
    for (let i = 1; i <= 3; i++) parts.push({ geo: gem(0.15), color: i % 2 ? "#57c05a" : "#86d86a", pos: [x + (i % 2 ? 0.11 : -0.11), top - (length * i) / 3.3, z], scale: [1.3, 0.45, 0.9] });
    parts.push({ geo: gem(0.13), color: "#ff8ac6", pos: [x, top - length - 0.02, z] });
  }
  return bake(parts);
}

/** A tree further off: simpler, and paler, the way the distance looks in the storybook picture. */
function farTreeGeometry(crown: string, trunk: string): THREE.BufferGeometry {
  return bake([
    { geo: tube(0.3, 0.5, 6, 6), color: trunk, pos: [0, 3, 0] },
    { geo: ball(2.6, 6), color: crown, pos: [0, 7.6, 0], scale: [1, 0.8, 1] },
    { geo: ball(1.8, 6), color: crown, pos: [1.6, 6.3, 0.3], scale: [1, 0.8, 1] },
  ]);
}

function fernGeometry(a: string, b: string): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const turn = (i / 7) * Math.PI * 2;
    parts.push({ geo: cone(0.13, 1.05, 4), color: i % 2 ? a : b, pos: [Math.cos(turn) * 0.3, 0.42, Math.sin(turn) * 0.3], rot: [Math.sin(turn) * 0.85, 0, -Math.cos(turn) * 0.85], scale: [1, 1, 0.35] });
  }
  return bake(parts);
}

function flowerGeometry(petal: string): THREE.BufferGeometry {
  return bake([
    { geo: tube(0.025, 0.03, 0.5, 4), color: "#4fae4a", pos: [0, 0.25, 0] },
    { geo: ico(0.17), color: petal, pos: [0, 0.55, 0], scale: [1, 0.5, 1] },
    { geo: gem(0.085), color: "#ffe066", pos: [0, 0.61, 0] },
    { geo: gem(0.11), color: "#63c45a", pos: [0.1, 0.16, 0.02], scale: [1.4, 0.35, 0.8] },
  ]);
}

function mushroomGeometry(): THREE.BufferGeometry {
  const cap = new THREE.SphereGeometry(0.42, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const small = new THREE.SphereGeometry(0.24, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  return bake([
    { geo: tube(0.11, 0.15, 0.46, 6), color: "#fff1dc", pos: [0, 0.23, 0] },
    { geo: cap, color: "#ff5fae", pos: [0, 0.42, 0], scale: [1, 0.82, 1] },
    { geo: gem(0.075), color: "#ffffff", pos: [0.17, 0.66, 0.12] },
    { geo: gem(0.065), color: "#ffffff", pos: [-0.2, 0.6, -0.05] },
    { geo: gem(0.055), color: "#ffffff", pos: [0.0, 0.73, -0.14] },
    { geo: tube(0.07, 0.09, 0.26, 5), color: "#fff1dc", pos: [0.42, 0.13, 0.2] },
    { geo: small, color: "#ff8ac6", pos: [0.42, 0.24, 0.2], scale: [1, 0.82, 1] },
  ]);
}

function boulderGeometry(): THREE.BufferGeometry {
  return bake([
    { geo: ico(0.8), color: "#8f86d8", pos: [0, 0.5, 0], rot: [0.3, 0.6, 0.1], scale: [1.15, 0.8, 1] },
    { geo: ico(0.5), color: "#a9a2ea", pos: [0.7, 0.32, 0.25], rot: [0.9, 0.2, 0.4] },
    { geo: ball(0.55, 6), color: "#6cc85a", pos: [-0.05, 0.95, 0], scale: [1.2, 0.3, 1] },
  ]);
}

function tuftGeometry(): THREE.BufferGeometry {
  return bake([
    { geo: cone(0.07, 0.5, 3), color: "#7fca4c", pos: [0, 0.25, 0] },
    { geo: cone(0.06, 0.38, 3), color: "#9ddb5c", pos: [0.1, 0.19, 0.04], rot: [0, 0, -0.35] },
    { geo: cone(0.06, 0.4, 3), color: "#6dbb44", pos: [-0.1, 0.2, -0.03], rot: [0, 0, 0.35] },
  ]);
}

/** A stream crossing the trail, with a little plank bridge over it. */
function streamGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: box(70, 0.05, 3.2), color: "#7fd8ff", pos: [0, 0.015, 0] },
    { geo: box(70, 0.055, 0.5), color: "#c9f1ff", pos: [0, 0.018, -0.7] },
    { geo: box(70, 0.055, 0.34), color: "#b3e9ff", pos: [0, 0.018, 0.85] },
  ];
  for (let i = 0; i < 9; i++) parts.push({ geo: box(TRAIL_W - 1.6, 0.1, 0.36), color: i % 2 ? "#c98a4a" : "#b87a3c", pos: [0, 0.09, -1.6 + i * 0.4] });
  for (const side of [-1, 1]) {
    parts.push({ geo: tube(0.13, 0.13, 3.6, 6), color: "#8a5a2c", pos: [side * (TRAIL_W / 2 - 0.75), 0.16, 0], rot: [Math.PI / 2, 0, 0] });
    parts.push({ geo: ico(0.42), color: "#a9a2ea", pos: [side * (TRAIL_W / 2 + 0.6), 0.14, 1.2], scale: [1.2, 0.6, 1] });
    parts.push({ geo: ico(0.34), color: "#8f86d8", pos: [side * (TRAIL_W / 2 + 1.5), 0.1, -1.1], scale: [1.2, 0.6, 1] });
  }
  return bake(parts);
}

/** The feather-shaped signpost from the storybook's trail. */
function signGeometry(): THREE.BufferGeometry {
  return bake([
    { geo: tube(0.09, 0.12, 2.1, 6), color: "#8a5a2c", pos: [0, 1.05, 0] },
    { geo: box(1.5, 0.5, 0.1), color: "#d79a58", pos: [0.15, 1.75, 0.02] },
    { geo: cone(0.36, 0.7, 4), color: "#ff5fae", pos: [1.2, 1.75, 0.02], rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.3] },
    { geo: box(0.4, 0.5, 0.11), color: "#8a4bff", pos: [0.72, 1.75, 0.03] },
    { geo: ico(0.2), color: "#a9a2ea", pos: [0.2, 0.1, 0.2], scale: [1.4, 0.7, 1] },
  ]);
}

/** A flat-topped hill for the far distance. */
function mesaGeometry(): THREE.BufferGeometry {
  return bake([
    { geo: tube(26, 34, 46, 9), color: "#b8c2f4", pos: [0, 23, 0] },
    { geo: tube(27, 26, 5, 9), color: "#a6e08a", pos: [0, 47.5, 0] },
    { geo: tube(15, 20, 30, 8), color: "#c7cff8", pos: [38, 15, 6] },
    { geo: tube(16, 15, 4, 8), color: "#b3e69a", pos: [38, 31, 6] },
  ]);
}

/** The four things in her way, as they are in the forest. Same sizes as on the sky road. */
export function jungleObstacle(kind: ObstacleKind): THREE.BufferGeometry {
  if (kind === "rock") {
    // A mossy boulder with a mushroom on it.
    return bake([
      { geo: ico(0.74), color: "#8f86d8", pos: [-0.1, 0.58, 0], rot: [0.3, 0.5, 0.1], scale: [1, 1.12, 0.9] },
      { geo: ico(0.5), color: "#a9a2ea", pos: [0.44, 0.38, 0.12], rot: [0.9, 0.2, 0.4] },
      { geo: ico(0.36), color: "#7b70c8", pos: [-0.52, 0.27, 0.2], rot: [0.2, 1.1, 0.7] },
      { geo: ball(0.56, 7), color: "#6cc85a", pos: [-0.1, 1.2, 0], scale: [1.1, 0.32, 1] },
      { geo: ball(0.36, 6), color: "#86d86a", pos: [0.46, 0.8, 0.1], scale: [1.1, 0.32, 1] },
      { geo: tube(0.06, 0.08, 0.3, 5), color: "#fff1dc", pos: [0.05, 1.42, 0.1] },
      { geo: new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), color: "#ff5fae", pos: [0.05, 1.55, 0.1], scale: [1, 0.85, 1] },
      { geo: cone(0.07, 0.42, 3), color: "#7fca4c", pos: [0.62, 0.2, 0.46] },
      { geo: cone(0.07, 0.36, 3), color: "#9ddb5c", pos: [-0.66, 0.18, 0.46] },
    ]);
  }
  if (kind === "log") {
    // A fallen log, mossy on top, with shelf mushrooms.
    return bake([
      { geo: tube(0.36, 0.36, 1.56, 12), color: WOOD, pos: [0, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.375, 0.375, 0.12, 12), color: "#8a4f20", pos: [-0.42, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.375, 0.375, 0.12, 12), color: "#8a4f20", pos: [0.42, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.3, 0.3, 0.02, 12), color: "#f0c183", pos: [-0.785, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.3, 0.3, 0.02, 12), color: "#f0c183", pos: [0.785, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: ball(0.3, 7), color: "#6cc85a", pos: [0.05, 0.74, 0], scale: [2.1, 0.3, 0.9] },
      { geo: new THREE.SphereGeometry(0.15, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), color: "#ff8ac6", pos: [-0.3, 0.5, 0.36], scale: [1, 0.6, 1] },
      { geo: new THREE.SphereGeometry(0.12, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), color: "#ffe066", pos: [0.26, 0.42, 0.37], scale: [1, 0.6, 1] },
      { geo: cone(0.06, 0.34, 3), color: "#86d86a", pos: [0.5, 0.9, 0] },
    ]);
  }
  if (kind === "arch") {
    // A low branch across the trail, held by two leaning trunks, with leaves and vines hanging from it.
    const parts: Part[] = [
      { geo: tube(0.11, 0.16, 2.05, 7), color: TRUNK, pos: [-0.84, 0.98, 0], rot: [0, 0, -0.08] },
      { geo: tube(0.11, 0.16, 2.05, 7), color: TRUNK, pos: [0.84, 0.98, 0], rot: [0, 0, 0.08] },
      { geo: tube(0.17, 0.2, 2.1, 8), color: TRUNK_DARK, pos: [0, 1.8, 0], rot: [0, 0, Math.PI / 2] },
      { geo: ball(0.3, 7), color: "#ff7fc0", pos: [-0.86, 2.12, 0], scale: [1.2, 0.6, 0.8] },
      { geo: ball(0.3, 7), color: "#b58cff", pos: [0.86, 2.12, 0], scale: [1.2, 0.6, 0.8] },
      { geo: ball(0.2, 6), color: "#ffa8d8", pos: [0, 2.0, 0.03], scale: [1.6, 0.5, 0.8] },
      { geo: cone(0.07, 0.4, 3), color: "#7fca4c", pos: [-0.95, 0.2, 0.2] },
      { geo: cone(0.07, 0.4, 3), color: "#7fca4c", pos: [0.95, 0.2, 0.2] },
    ];
    [-0.5, -0.17, 0.17, 0.5].forEach((x, i) => {
      const len = i % 2 ? 0.34 : 0.26;
      parts.push({ geo: tube(0.02, 0.02, len, 4), color: "#3f9f4a", pos: [x, 1.63 - len / 2, 0.04] });
      parts.push({ geo: ico(0.085), color: i % 2 ? "#86d86a" : "#ffe066", pos: [x, 1.6 - len, 0.04] });
    });
    return bake(parts);
  }
  // web: stretched between two bamboo canes, with the spider from her story in the middle.
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) parts.push({ geo: tube(0.075, 0.085, 0.5, 7), color: k % 2 ? "#63c45a" : "#4fae4a", pos: [side * 0.82, 0.25 + k * 0.5, 0] });
    for (let k = 1; k < 4; k++) parts.push({ geo: tube(0.095, 0.095, 0.04, 7), color: "#3f9f4a", pos: [side * 0.82, k * 0.5, 0] });
    parts.push({ geo: ico(0.16), color: "#86d86a", pos: [side * 0.95, 2.05, 0], scale: [1.6, 0.4, 0.9] });
    parts.push({ geo: ico(0.14), color: "#63c45a", pos: [side * 0.7, 2.12, 0.05], scale: [1.5, 0.4, 0.9] });
  }
  const cy = 1.02;
  for (let i = 0; i < 4; i++) parts.push({ geo: box(1.62, 0.035, 0.03), color: "#ffffff", pos: [0, cy, 0], rot: [0, 0, (i * Math.PI) / 4] });
  for (const r of [0.3, 0.55, 0.78]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const len = 2 * r * Math.sin(Math.PI / 8);
      parts.push({ geo: box(len, 0.03, 0.03), color: "#ffffff", pos: [Math.cos(a) * r * Math.cos(Math.PI / 8), cy + Math.sin(a) * r * Math.cos(Math.PI / 8), 0], rot: [0, 0, a + Math.PI / 2] });
    }
  }
  parts.push(
    { geo: ball(0.24, 10), color: "#3a2163", pos: [0, cy, 0.12] },
    { geo: ball(0.17, 10), color: "#4b2c80", pos: [0, cy + 0.26, 0.14] },
    { geo: ball(0.065, 8), color: "#ffffff", pos: [-0.07, cy + 0.3, 0.27] },
    { geo: ball(0.065, 8), color: "#ffffff", pos: [0.07, cy + 0.3, 0.27] },
    { geo: ball(0.03, 6), color: "#1a0f2e", pos: [-0.07, cy + 0.3, 0.325] },
    { geo: ball(0.03, 6), color: "#1a0f2e", pos: [0.07, cy + 0.3, 0.325] },
  );
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) parts.push({ geo: box(0.36, 0.035, 0.035), color: "#3a2163", pos: [side * 0.32, cy + 0.12 - i * 0.09, 0.12], rot: [0, 0, side * (0.5 - i * 0.3)] });
  }
  return bake(parts);
}

export function buildJungle(scene: THREE.Scene): { update(distance: number, time: number, camera: THREE.Camera): void } {
  const rnd = seeded(2027);
  const mat = propMaterial();
  scene.fog = new THREE.Fog(FOG, 42, 185);
  scene.add(new THREE.HemisphereLight("#fff6e4", "#c7a8ff", 1.3));
  const sun = new THREE.DirectionalLight("#fff0c8", 1.75);
  sun.position.set(-6, 14, -4);
  scene.add(sun);

  // --- Far things travel with the camera: the sky, the sun's glow, clouds and flat-topped hills.
  const far = new THREE.Group();
  scene.add(far);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(480, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(SKY.top) }, mid: { value: new THREE.Color(SKY.mid) }, low: { value: new THREE.Color(SKY.low) } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vDir; void main(){ float h = normalize(vDir).y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.5, h)) : mix(mid, low, smoothstep(0.0, -0.35, h)); gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }",
    }),
  );
  dome.renderOrder = -3;
  far.add(dome);

  const glowMap = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.3, "rgba(255,244,200,0.8)");
    g.addColorStop(1, "rgba(255,232,170,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  // The trail runs towards the light.
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.9 }));
  glow.position.set(0, 46, -420);
  glow.scale.setScalar(230);
  glow.renderOrder = -2;
  far.add(glow);

  const backdrop = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesa = mesaGeometry();
  for (const [x, z, s, turn] of [[-250, -380, 1.5, 0.4], [215, -400, 1.25, 2.2], [-95, -440, 0.9, 1.1], [395, -300, 1.6, 3.4], [-420, -250, 1.7, 5]]) {
    const hill = new THREE.Mesh(mesa, backdrop);
    hill.position.set(x, -12, z);
    hill.scale.setScalar(s);
    hill.rotation.y = turn;
    hill.renderOrder = -2;
    far.add(hill);
  }
  const cloudMat = new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false });
  const cloud = bake([
    { geo: ball(10, 8), color: "#ffffff", pos: [0, 0, 0], scale: [1.6, 0.6, 1] },
    { geo: ball(7, 8), color: "#ffffff", pos: [11, -1, 2], scale: [1.5, 0.6, 1] },
    { geo: ball(6, 8), color: "#ffffff", pos: [-11, -1.5, -1], scale: [1.5, 0.6, 1] },
  ]);
  const clouds: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(cloud, cloudMat);
    m.position.set(-330 + i * 110 + rnd() * 40, 120 + rnd() * 90, -360 - rnd() * 60);
    m.scale.setScalar(1.2 + rnd() * 1.6);
    m.renderOrder = -2;
    far.add(m);
    clouds.push(m);
  }

  // --- The ground: a wide meadow, and over it the painted trail with its grass shoulders.
  const grassTex = grassTexture();
  const GRASS_TILE = 18;
  const meadowWidth = 190;
  grassTex.repeat.set(meadowWidth / GRASS_TILE, ROAD_LENGTH / GRASS_TILE);
  const meadow = new THREE.Mesh(new THREE.PlaneGeometry(meadowWidth, ROAD_LENGTH), new THREE.MeshBasicMaterial({ map: grassTex }));
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.set(0, -0.02, -(ROAD_LENGTH / 2 - BEHIND));
  scene.add(meadow);
  const trailTex = trailTexture();
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(TRAIL_W, ROAD_LENGTH), new THREE.MeshBasicMaterial({ map: trailTex }));
  trail.rotation.x = -Math.PI / 2;
  trail.position.z = meadow.position.z;
  scene.add(trail);

  // --- Along the trail.
  const strips: Strip[] = [];
  const strip = (geo: THREE.BufferGeometry, count: number, length: number, material: THREE.Material = mat) => {
    const s = new Strip(new THREE.InstancedMesh(geo, material, count), length);
    strips.push(s);
    return s;
  };
  const sideOf = (i: number) => (i % 2 ? 1 : -1);
  const beside = ROAD_HALF + SHOULDER;

  // Giant trees close to the trail, three kinds of crown.
  const crowns: [string, string, string][] = [["#ff7fc0", "#ffa8d8", "#e85aa8"], ["#b58cff", "#d4bcff", "#8f66e0"], ["#3ed0b5", "#8fe8d6", "#22a892"]];
  crowns.forEach((crown, v) => {
    const s = strip(treeGeometry(crown, v), v === 2 ? 16 : 26, 236);
    const n = v === 2 ? 16 : 26;
    for (let i = 0; i < n; i++) s.add(sideOf(i + v) * (beside + 2.4 + rnd() * 6.5), 0, (i / n) * 236 + rnd() * 5, 0.8 + rnd() * 0.55, rnd() * 6.28);
  });
  // The forest behind them, paler with distance.
  const pale: [string, string][] = [["#ffc4e4", "#a98fd6"], ["#d9c9ff", "#a394d8"], ["#bff0df", "#9aa6dd"], ["#ffe9a6", "#b39ad2"]];
  pale.forEach(([crown, trunk], v) => {
    const s = strip(farTreeGeometry(crown, trunk), 42, 244);
    for (let i = 0; i < 42; i++) s.add(sideOf(i + v) * (beside + 8 + rnd() * 34), -0.2, (i / 42) * 244 + rnd() * 5, 0.9 + rnd() * 1.5, rnd() * 6.28);
  });
  // Now and then a much bigger tree stands right at the edge, and its crown reaches over the trail.
  crowns.slice(0, 2).forEach((crown, v) => {
    const s = strip(treeGeometry(crown, v + 1), 4, 240);
    for (let i = 0; i < 4; i++) s.add(sideOf(i + v) * (beside + 1.6 + rnd() * 1.4), 0, 24 + i * 60 + v * 30 + rnd() * 8, 1.75 + rnd() * 0.35, rnd() * 6.28);
  });
  // Low things: ferns, flowers, grass, boulders.
  [["#2fb8a0", "#57d6b8"], ["#58b947", "#8fd85e"], ["#f0b53a", "#ffd76a"]].forEach(([a, b], v) => {
    const n = v === 2 ? 30 : 70;
    const s = strip(fernGeometry(a, b), n, 232);
    for (let i = 0; i < n; i++) s.add(sideOf(i) * (beside - 0.5 + rnd() * rnd() * 9), 0, rnd() * 232, 0.7 + rnd() * 0.9, rnd() * 6.28);
  });
  ["#ff6fb5", "#ffd84d", "#6fc3ff", "#ffffff"].forEach((petal, v) => {
    const s = strip(flowerGeometry(petal), 38, 226);
    for (let i = 0; i < 38; i++) s.add(sideOf(i + v) * (ROAD_HALF + 0.55 + rnd() * rnd() * 7), 0, rnd() * 226, 0.8 + rnd() * 0.7, rnd() * 6.28);
  });
  const tufts = strip(tuftGeometry(), 200, 234);
  for (let i = 0; i < 200; i++) tufts.add(sideOf(i) * (ROAD_HALF + 0.35 + rnd() * rnd() * 10), 0, rnd() * 234, 0.7 + rnd() * 1.1, rnd() * 6.28);
  const boulders = strip(boulderGeometry(), 40, 238);
  for (let i = 0; i < 40; i++) boulders.add(sideOf(i) * (beside + rnd() * 9), 0, rnd() * 238, 0.6 + rnd() * 1.2, rnd() * 6.28);
  // Mushrooms glow a little, as they do in the picture.
  const shroomMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), emissive: "#ff5fae", emissiveIntensity: 0.28 });
  const shrooms = strip(mushroomGeometry(), 64, 230, shroomMat);
  for (let i = 0; i < 64; i++) {
    const out = rnd() * rnd() * 7;
    shrooms.add(sideOf(i) * (ROAD_HALF + 0.9 + out), 0, rnd() * 230, 0.7 + rnd() * 0.5 + Math.min(1.2, out * 0.3), rnd() * 6.28);
  }
  // Streams to cross, and a signpost now and then.
  const streams = strip(streamGeometry(), 3, 258);
  for (let i = 0; i < 3; i++) streams.add(0, 0, 60 + i * 86, 1);
  const signs = strip(signGeometry(), 3, 246);
  for (let i = 0; i < 3; i++) signs.add(sideOf(i) * (beside - 0.4), 0, 28 + i * 82, 1, sideOf(i) > 0 ? Math.PI : 0);

  // Shafts of sunlight coming down between the crowns.
  const shaftMap = paint(64, 256, (c) => {
    const down = c.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, "rgba(255,246,205,0)");
    down.addColorStop(0.2, "rgba(255,246,205,0.5)");
    down.addColorStop(1, "rgba(255,246,205,0)");
    c.fillStyle = down;
    c.fillRect(0, 0, 64, 256);
    const across = c.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, "rgba(0,0,0,1)");
    across.addColorStop(0.5, "rgba(0,0,0,0)");
    across.addColorStop(1, "rgba(0,0,0,1)");
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = across;
    c.fillRect(0, 0, 64, 256);
  });
  const shaftMat = new THREE.MeshBasicMaterial({ map: shaftMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.5 });
  [-0.36, 0.3].forEach((tilt, v) => {
    const geo = new THREE.PlaneGeometry(3.4, 17);
    geo.rotateZ(tilt);
    geo.translate(0, 7.4, 0);
    const s = strip(geo, 7, 222, shaftMat);
    for (let i = 0; i < 7; i++) s.add(sideOf(i + v) * (2.5 + rnd() * 7), 0, (i / 7) * 222 + v * 14 + rnd() * 10, [1 + rnd() * 0.8, 1, 1]);
  });
  for (const s of strips) scene.add(s.finish().mesh);

  // --- Drifting in the air: pollen and little lights, and petals coming down.
  const MOTES = 170;
  const motePos = new Float32Array(MOTES * 3);
  const moteCol = new Float32Array(MOTES * 3);
  const moteSeed: { x: number; y: number; a: number; fall: number; sway: number }[] = [];
  for (let i = 0; i < MOTES; i++) {
    const petal = i % 3 === 0;
    moteSeed.push({ x: (rnd() - 0.5) * 20, y: 0.4 + rnd() * 8, a: rnd() * 130, fall: petal ? 0.5 + rnd() * 0.6 : 0, sway: rnd() * 6.28 });
    const tint = petal ? [1, 0.62, 0.82] : i % 3 === 1 ? [1, 0.93, 0.55] : [1, 1, 1];
    moteCol.set(tint, i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(moteCol, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      size: 0.16,
      map: paint(32, 32, (c) => {
        const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.5, "rgba(255,255,255,0.6)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 32, 32);
      }),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  motes.frustumCulled = false;
  scene.add(motes);

  return {
    update(distance, time, camera) {
      far.position.copy(camera.position);
      trailTex.offset.y = (distance / TRAIL_W) % 1;
      grassTex.offset.y = (distance / GRASS_TILE) % 1;
      clouds.forEach((m, i) => (m.position.x += Math.sin(time * 0.05 + i) * 0.004));
      for (const s of strips) s.update(distance, time);
      for (let i = 0; i < MOTES; i++) {
        const m = moteSeed[i];
        const a = ((((m.a - distance + BEHIND) % 130) + 130) % 130) - BEHIND;
        const y = m.fall ? 9 - ((time * m.fall + m.y) % 9) : m.y + Math.sin(time * 0.9 + m.sway) * 0.35;
        motePos.set([m.x + Math.sin(time * 0.6 + m.sway) * 0.5, y, -a], i * 3);
      }
      moteGeo.attributes.position.needsUpdate = true;
    },
  };
}
