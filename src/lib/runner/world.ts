// The world the runner goes through: the Sky Road of Strudelay.
// A stone road with gold edges floating above a sea of clouds, with star
// posts, floating islands and hot-air balloons. It comes in two looks:
//   night — deep purple sky, moon, stars and a castle on the horizon, in the
//           colours of the client's website (the default);
//   day   — blue sky and a rainbow.
//
// Nothing here is loaded from a file: every shape is built in code, and each
// kind of thing is drawn in one go (instancing), which is what keeps it
// smooth on a modest phone.

import * as THREE from "three";
import { bake, ball, box, paint, propMaterial, seeded, toonRamp, tube, type Part } from "./kit";
import { LANE_WIDTH, type ObstacleKind } from "./sim";

export const ROAD_HALF = LANE_WIDTH * 1.5 + 0.5;
const ROAD_LENGTH = 250;
const BEHIND = 18;

export type ThemeName = "night" | "day";
interface Theme {
  skyTop: string; skyMid: string; skyLow: string; fog: string;
  hemiSky: string; hemiGround: string; hemi: number; sun: string; sunPower: number;
  road: string; roadLine: string; roadShine: string; lane: string; under: string;
  cloud: string; cloudGlow: string; cloudGlowPower: number;
  rainbow: number;
}
const THEMES: Record<ThemeName, Theme> = {
  night: {
    skyTop: "#0b0328", skyMid: "#8a2aa8", skyLow: "#2a0d5c", fog: "#6a2399",
    hemiSky: "#cdbfff", hemiGround: "#ff8fd6", hemi: 1.2, sun: "#ffe9c9", sunPower: 1.7,
    road: "#3a2187", roadLine: "#5b3fc0", roadShine: "rgba(190,160,255,0.35)", lane: "rgba(255, 207, 69, 0.9)", under: "#1c0b4a",
    cloud: "#8a63e0", cloudGlow: "#ff4fb4", cloudGlowPower: 0.3,
    rainbow: 0.24,
  },
  day: {
    skyTop: "#3f9dff", skyMid: "#ffe3f2", skyLow: "#ffc4e4", fog: "#ffe3f2",
    hemiSky: "#d9ecff", hemiGround: "#ffd3ec", hemi: 1.25, sun: "#fff3d6", sunPower: 1.9,
    road: "#fff1dc", roadLine: "#f1d6b6", roadShine: "rgba(255,255,255,0.5)", lane: "rgba(255, 196, 90, 0.6)", under: "#7448dc",
    cloud: "#ffffff", cloudGlow: "#ffb8dc", cloudGlowPower: 0.16,
    rainbow: 0.82,
  },
};

const dummy = new THREE.Object3D();

/** Things placed along the road that slide towards the camera and come round again. */
class Strip {
  private items: { x: number; y: number; a: number; s: [number, number, number]; r: number; spin: number }[] = [];
  constructor(
    readonly mesh: THREE.InstancedMesh,
    private length: number,
    private parallax = 1,
    private bob = 0,
  ) {}
  add(x: number, y: number, a: number, s: [number, number, number] | number, r = 0, spin = 0): void {
    this.items.push({ x, y, a, s: typeof s === "number" ? [s, s, s] : s, r, spin });
  }
  finish(): this {
    this.mesh.count = this.items.length;
    this.mesh.frustumCulled = false;
    return this;
  }
  update(distance: number, time: number): void {
    const L = this.length;
    this.items.forEach((it, i) => {
      // `a` = how far ahead. Wraps from just behind the camera back to the far end.
      const a = ((((it.a - distance * this.parallax + BEHIND) % L) + L) % L) - BEHIND;
      dummy.position.set(it.x, it.y + (this.bob ? Math.sin(time * 0.8 + i) * this.bob : 0), -a);
      dummy.rotation.set(0, it.r + it.spin * time, 0);
      dummy.scale.set(...it.s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

function roadTexture(th: Theme): THREE.CanvasTexture {
  const t = paint(256, 256, (c) => {
    c.fillStyle = th.road;
    c.fillRect(0, 0, 256, 256);
    // Stone slabs.
    const rnd = seeded(7);
    c.strokeStyle = th.roadLine;
    c.lineWidth = 3;
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(256, y);
      c.stroke();
      const shift = row % 2 ? 43 : 0;
      for (let x = shift; x < 256; x += 86) {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (rnd() - 0.5) * 8, y + 64);
        c.stroke();
      }
      for (let k = 0; k < 5; k++) {
        c.fillStyle = th.roadShine;
        c.fillRect(rnd() * 250, y + rnd() * 58, 10 + rnd() * 30, 3);
      }
    }
    // Lane lines (gold dashes).
    c.fillStyle = th.lane;
    const half = ROAD_HALF;
    for (const edge of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
      const u = ((edge + half) / (half * 2)) * 256;
      c.fillRect(u - 2, 20, 4, 84);
      c.fillRect(u - 2, 148, 4, 84);
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, ROAD_LENGTH / (ROAD_HALF * 2));
  t.anisotropy = 4;
  return t;
}

/** Shapes for the four things in her way. Each sits on the ground, centred on its lane. */
export function obstacleGeometry(kind: ObstacleKind): THREE.BufferGeometry {
  const g = obstacleShape(kind);
  g.scale(LANE_WIDTH / 1.8, 1, 1); // drawn for a 1.8-wide lane
  return g;
}

function obstacleShape(kind: ObstacleKind): THREE.BufferGeometry {
  const ico = (r: number) => new THREE.IcosahedronGeometry(r, 0);
  if (kind === "rock") {
    return bake([
      { geo: ico(0.72), color: "#9a86f0", pos: [-0.12, 0.6, 0], rot: [0.3, 0.5, 0.1], scale: [1, 1.15, 0.9] },
      { geo: ico(0.5), color: "#b3a2fa", pos: [0.42, 0.4, 0.1], rot: [0.9, 0.2, 0.4] },
      { geo: ico(0.36), color: "#7d68de", pos: [-0.5, 0.28, 0.2], rot: [0.2, 1.1, 0.7] },
      { geo: new THREE.ConeGeometry(0.16, 0.6, 5), color: "#ff8fd0", pos: [0.2, 1.25, -0.05], rot: [0.1, 0, -0.25] },
      { geo: new THREE.ConeGeometry(0.11, 0.4, 5), color: "#ffc0e6", pos: [-0.3, 1.2, 0.05], rot: [0, 0, 0.35] },
      { geo: ball(0.26, 8), color: "#ffffff", pos: [0.55, 0.12, 0.42] },
      { geo: ball(0.22, 8), color: "#ffffff", pos: [-0.62, 0.1, 0.44] },
      { geo: ball(0.2, 8), color: "#ffffff", pos: [0.1, 0.1, 0.55] },
    ]);
  }
  if (kind === "log") {
    return bake([
      { geo: tube(0.36, 0.36, 1.56, 12), color: "#b06a30", pos: [0, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.375, 0.375, 0.12, 12), color: "#8a4f20", pos: [-0.42, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.375, 0.375, 0.12, 12), color: "#8a4f20", pos: [0.42, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.3, 0.3, 0.02, 12), color: "#f0c183", pos: [-0.785, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: tube(0.3, 0.3, 0.02, 12), color: "#f0c183", pos: [0.785, 0.4, 0], rot: [0, 0, Math.PI / 2] },
      { geo: ball(0.16, 8), color: "#5fd96a", pos: [0.1, 0.76, 0.05], scale: [1.3, 0.6, 1] },
      { geo: ball(0.08, 6), color: "#ff8fd0", pos: [0.16, 0.86, 0.06] },
      { geo: ball(0.07, 6), color: "#ffe066", pos: [-0.02, 0.84, 0.0] },
    ]);
  }
  if (kind === "arch") {
    const flags: Part[] = [];
    const flagColors = ["#ff5fb0", "#ffd23e", "#4fc3ff", "#9a5cff", "#ff5fb0"];
    flagColors.forEach((color, i) => {
      flags.push({ geo: new THREE.ConeGeometry(0.16, 0.34, 3), color, pos: [-0.56 + i * 0.28, 1.42, 0], rot: [Math.PI, Math.PI / 6, 0], scale: [1, 1, 0.25] });
    });
    return bake([
      { geo: tube(0.09, 0.11, 1.95, 8), color: "#7a4be0", pos: [-0.8, 0.97, 0] },
      { geo: tube(0.09, 0.11, 1.95, 8), color: "#7a4be0", pos: [0.8, 0.97, 0] },
      { geo: box(1.9, 0.26, 0.26), color: "#c98a4a", pos: [0, 1.78, 0] },
      { geo: box(1.9, 0.07, 0.3), color: "#ffc24a", pos: [0, 1.93, 0] },
      { geo: ball(0.2, 8), color: "#ffffff", pos: [-0.8, 0.12, 0.1] },
      { geo: ball(0.2, 8), color: "#ffffff", pos: [0.8, 0.12, 0.1] },
      { geo: ball(0.17, 8), color: "#3ed0b5", pos: [-0.8, 2.05, 0] },
      { geo: ball(0.17, 8), color: "#3ed0b5", pos: [0.8, 2.05, 0] },
      ...flags,
    ]);
  }
  // web: two posts, the web between them, and the spider.
  const parts: Part[] = [
    { geo: tube(0.08, 0.1, 2.0, 8), color: "#5b3bb8", pos: [-0.82, 1.0, 0] },
    { geo: tube(0.08, 0.1, 2.0, 8), color: "#5b3bb8", pos: [0.82, 1.0, 0] },
    { geo: ball(0.12, 6), color: "#ff8fd0", pos: [-0.82, 2.05, 0] },
    { geo: ball(0.12, 6), color: "#ff8fd0", pos: [0.82, 2.05, 0] },
  ];
  const cy = 1.02;
  for (let i = 0; i < 4; i++) {
    parts.push({ geo: box(1.62, 0.035, 0.03), color: "#f6f2ff", pos: [0, cy, 0], rot: [0, 0, (i * Math.PI) / 4] });
  }
  for (const r of [0.3, 0.55, 0.78]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const len = 2 * r * Math.sin(Math.PI / 8);
      parts.push({ geo: box(len, 0.03, 0.03), color: "#f6f2ff", pos: [Math.cos(a) * r * Math.cos(Math.PI / 8), cy + Math.sin(a) * r * Math.cos(Math.PI / 8), 0], rot: [0, 0, a + Math.PI / 2] });
    }
  }
  // The spider: round, purple, more cheeky than scary.
  parts.push(
    { geo: ball(0.24, 10), color: "#3a2163", pos: [0, cy, 0.12] },
    { geo: ball(0.17, 10), color: "#4b2c80", pos: [0, cy + 0.26, 0.14] },
    { geo: ball(0.065, 8), color: "#ffffff", pos: [-0.07, cy + 0.3, 0.27] },
    { geo: ball(0.065, 8), color: "#ffffff", pos: [0.07, cy + 0.3, 0.27] },
    { geo: ball(0.03, 6), color: "#1a0f2e", pos: [-0.07, cy + 0.3, 0.325] },
    { geo: ball(0.03, 6), color: "#1a0f2e", pos: [0.07, cy + 0.3, 0.325] },
  );
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      parts.push({ geo: box(0.36, 0.035, 0.035), color: "#3a2163", pos: [side * 0.32, cy + 0.12 - i * 0.09, 0.12], rot: [0, 0, side * (0.5 - i * 0.3)] });
    }
  }
  return bake(parts);
}

/** A golden feather to collect. */
export function featherGeometry(): THREE.BufferGeometry {
  return bake([
    { geo: ball(1, 10), color: "#ffd23e", scale: [0.2, 0.46, 0.07], pos: [0, 0.1, 0], rot: [0, 0, -0.25] },
    { geo: ball(1, 8), color: "#fff3b0", scale: [0.1, 0.34, 0.08], pos: [0.02, 0.12, 0], rot: [0, 0, -0.25] },
    { geo: tube(0.02, 0.026, 0.52, 5), color: "#ffffff", pos: [-0.07, -0.27, 0], rot: [0, 0, -0.25] },
  ]);
}

function islandGeometry(variant: number): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: tube(3, 2.7, 0.6, 9), color: "#69db62", pos: [0, 0, 0] },
    { geo: new THREE.ConeGeometry(2.7, 4.6, 7), color: "#7f5bdc", pos: [0, -2.6, 0], rot: [Math.PI, 0.3, 0] },
    { geo: new THREE.ConeGeometry(1.2, 2.4, 6), color: "#9779ea", pos: [1.1, -2.2, 0.8], rot: [Math.PI, 0, 0] },
  ];
  const tree = (x: number, z: number, color: string, h = 1) => {
    parts.push({ geo: tube(0.14, 0.18, 1.1 * h, 6), color: "#a5652f", pos: [x, 0.3 + 0.55 * h, z] });
    parts.push({ geo: ball(0.75 * h, 8), color, pos: [x, 0.3 + 1.35 * h, z] });
    parts.push({ geo: ball(0.5 * h, 8), color, pos: [x + 0.45 * h, 0.3 + 1.0 * h, z + 0.2] });
  };
  if (variant === 0) {
    tree(-0.9, 0.2, "#ff8fd0", 1.2);
    tree(1.0, -0.6, "#3ed0b5", 0.9);
  } else if (variant === 1) {
    tree(0.2, 0, "#3ed0b5", 1.4);
    parts.push({ geo: ball(0.6, 8), color: "#ffffff", pos: [-1.6, 0.4, 0.9] }, { geo: ball(0.45, 8), color: "#ffffff", pos: [-1.0, 0.35, 1.3] });
  } else {
    tree(-1.2, -0.4, "#ffd23e", 1.0);
    tree(0.2, 0.7, "#ff8fd0", 0.8);
    tree(1.3, -0.2, "#b98cff", 1.1);
  }
  return bake(parts);
}

function balloonGeometry(a: string, b: string): THREE.BufferGeometry {
  return bake([
    {
      geo: ball(1.5, 16),
      color: a,
      scale: [1, 1.18, 1],
      pos: [0, 0, 0],
      paint: (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 10) % 2 ? a : b),
    },
    { geo: new THREE.ConeGeometry(1.05, 1.5, 12, 1, true), color: a, pos: [0, -1.9, 0], rot: [Math.PI, 0, 0] },
    { geo: tube(0.5, 0.5, 0.14, 10), color: "#ffc24a", pos: [0, -2.65, 0] },
    { geo: box(0.62, 0.5, 0.62), color: "#b06a30", pos: [0, -3.2, 0] },
  ]);
}

/** A castle for the horizon: dark towers with lit windows, like the one on her website. */
function castleGeometry(): THREE.BufferGeometry {
  const wall = "#2a1168";
  const roof = "#43208f";
  const lit = "#ffd66b";
  const parts: Part[] = [{ geo: box(46, 20, 10), color: wall, pos: [0, 10, 0] }];
  const tower = (x: number, h: number, r: number) => {
    parts.push({ geo: tube(r, r * 1.08, h, 8), color: wall, pos: [x, h / 2, 0] });
    parts.push({ geo: new THREE.ConeGeometry(r * 1.35, r * 3.2, 8), color: roof, pos: [x, h + r * 1.6, 0] });
    for (let i = 0; i < 3; i++) parts.push({ geo: box(r * 0.5, r * 0.9, 0.6), color: lit, pos: [x, h * (0.45 + i * 0.18), r + 0.1] });
  };
  tower(-24, 34, 5);
  tower(24, 30, 5);
  tower(-10, 46, 4.4);
  tower(9, 54, 5.2);
  tower(0, 70, 4.2);
  for (let i = -3; i <= 3; i++) parts.push({ geo: box(2.2, 3.4, 0.6), color: lit, pos: [i * 5.6, 9, 5.2] });
  parts.push({ geo: box(8, 12, 0.6), color: "#ff9ad6", pos: [0, 6, 5.3] });
  return bake(parts);
}

export interface World {
  /** Move the scenery for how far she has run. */
  update(distance: number, time: number, camera: THREE.Camera): void;
}

export function buildWorld(scene: THREE.Scene, themeName: ThemeName = "night"): World {
  const th = THEMES[themeName];
  const night = themeName === "night";
  const rnd = seeded(2026);
  const mat = propMaterial();
  scene.fog = new THREE.Fog(th.fog, 70, 215);
  scene.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemi));
  const sun = new THREE.DirectionalLight(th.sun, th.sunPower);
  sun.position.set(-5, 12, 9);
  scene.add(sun);

  // --- Sky: a gradient dome, the sun's glow and the rainbow. They travel with the camera.
  const far = new THREE.Group();
  scene.add(far);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(480, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(th.skyTop) }, mid: { value: new THREE.Color(th.skyMid) }, low: { value: new THREE.Color(th.skyLow) } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vDir; void main(){ float h = normalize(vDir).y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.62, h)) : mix(mid, low, smoothstep(0.0, -0.35, h)); gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }",
    }),
  );
  dome.renderOrder = -2;
  far.add(dome);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: paint(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.25, "rgba(255,244,190,0.85)");
        g.addColorStop(1, "rgba(255,230,160,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  glow.position.set(night ? 176 : 190, night ? 168 : 190, -400);
  glow.scale.setScalar(night ? 150 : 150);
  if (night) glow.material.opacity = 0.55;
  glow.renderOrder = -1;
  far.add(glow);

  if (night) {
    // The moon, sitting in its own glow.
    const moon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: paint(256, 256, (c) => {
          const g = c.createRadialGradient(108, 100, 10, 128, 128, 120);
          g.addColorStop(0, "#fff8dc");
          g.addColorStop(0.7, "#ffd98a");
          g.addColorStop(1, "#f3b25a");
          c.fillStyle = g;
          c.beginPath();
          c.arc(128, 128, 118, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "rgba(235, 160, 80, 0.45)";
          for (const [x, y, r] of [[90, 96, 22], [160, 150, 30], [150, 78, 14], [84, 168, 16], [196, 108, 11]]) {
            c.beginPath();
            c.arc(x, y, r, 0, Math.PI * 2);
            c.fill();
          }
        }),
        depthWrite: false,
        fog: false,
      }),
    );
    moon.position.set(176, 168, -399);
    moon.scale.setScalar(58);
    moon.renderOrder = -1;
    far.add(moon);

    // Stars over the upper sky.
    const starCount = 420;
    const sp = new Float32Array(starCount * 3);
    const sc = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const a = rnd() * Math.PI * 2;
      const up = 0.06 + rnd() * 0.9;
      const r = 440;
      const flat = Math.sqrt(1 - up * up);
      sp.set([Math.cos(a) * flat * r, up * r, Math.sin(a) * flat * r], i * 3);
      const tint = [[1, 1, 1], [1, 0.9, 0.6], [0.7, 0.9, 1], [1, 0.7, 0.95]][Math.floor(rnd() * 4)];
      const b = 0.5 + rnd() * 0.5;
      sc.set([tint[0] * b, tint[1] * b, tint[2] * b], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
    stars.renderOrder = -1;
    far.add(stars);

    // The castle the road leads to.
    const castle = new THREE.Mesh(castleGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    castle.position.set(-6, -14, -445);
    castle.scale.setScalar(1.25);
    castle.renderOrder = -1;
    far.add(castle);
  }

  const rainbow = new THREE.Group();
  ["#ff5fa8", "#ffb347", "#ffe55c", "#6fe38a", "#5cc8ff", "#9a7bff"].forEach((color, i) => {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(205 - i * 11, 5.5, 6, 56, Math.PI),
      new THREE.MeshBasicMaterial({ color, fog: false, transparent: true, opacity: th.rainbow, depthWrite: false }),
    );
    arc.renderOrder = -1;
    rainbow.add(arc);
  });
  rainbow.position.set(26, -78, -430);
  far.add(rainbow);

  // --- The road.
  const tex = roadTexture(th);
  // Unlit, so the road keeps the colours it was painted with.
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, ROAD_LENGTH), new THREE.MeshBasicMaterial({ map: tex }));
  road.rotation.x = -Math.PI / 2;
  road.position.z = -(ROAD_LENGTH / 2 - BEHIND);
  scene.add(road);
  const rimMat = new THREE.MeshToonMaterial({ color: "#ffbf3f", gradientMap: toonRamp() });
  const sideMat = new THREE.MeshToonMaterial({ color: th.under, gradientMap: toonRamp() });
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(box(0.3, 0.3, ROAD_LENGTH), rimMat);
    rim.position.set(side * (ROAD_HALF + 0.1), 0.02, road.position.z);
    scene.add(rim);
  }
  const under = new THREE.Mesh(box(ROAD_HALF * 2 + 0.3, 2.6, ROAD_LENGTH), sideMat);
  under.position.set(0, -1.42, road.position.z);
  scene.add(under);

  // --- Clouds: puffs hugging the road, a sea of them below, a few high up.
  const cloudMat = new THREE.MeshToonMaterial({ color: th.cloud, gradientMap: toonRamp(), emissive: th.cloudGlow, emissiveIntensity: th.cloudGlowPower });
  const puff = ball(1, 9);
  const edge = new Strip(new THREE.InstancedMesh(puff, cloudMat, 150), 230);
  for (let i = 0; i < 150; i++) {
    const side = i % 2 ? 1 : -1;
    const s = 0.45 + rnd() * 0.8;
    edge.add(side * (ROAD_HALF + 0.55 + rnd() * 2.4), -1.05 + rnd() * 0.5, rnd() * 230, [s * 1.3, s * 0.75, s * 1.3]);
  }
  const sea = new Strip(new THREE.InstancedMesh(puff, cloudMat, 90), 260, 0.75);
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1;
    const s = 3 + rnd() * 6;
    sea.add(side * (7 + rnd() * 46), -9 + rnd() * 5, rnd() * 260, [s * 1.4, s * 0.6, s * 1.2]);
  }
  const high = new Strip(new THREE.InstancedMesh(puff, cloudMat, 16), 520, 0.18, 0.4);
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const s = 4 + rnd() * 6;
    high.add(side * (24 + rnd() * 70), 16 + rnd() * 22, rnd() * 520, [s * 1.8, s * 0.55, s]);
  }

  // --- Star posts along both edges.
  const star = new THREE.ExtrudeGeometry(starShape(0.34, 0.15), { depth: 0.1, bevelEnabled: false });
  star.translate(0, 0, -0.05);
  const postGeo = bake([
    { geo: tube(0.07, 0.09, 1.0, 6), color: "#7a4be0", pos: [0, 0.5, 0] },
    { geo: ball(0.24, 8), color: "#ffffff", pos: [0, 0.14, 0], scale: [1.2, 0.8, 1.2] },
    { geo: star, color: "#ffd23e", pos: [0, 1.3, 0] },
  ]);
  const posts = new Strip(new THREE.InstancedMesh(postGeo, mat, 36), 234);
  for (let i = 0; i < 36; i++) posts.add((i % 2 ? 1 : -1) * (ROAD_HALF + 0.42), 0.05, Math.floor(i / 2) * 13 + (i % 2) * 6.5, 1, 0, 1.4);

  // --- Floating islands and balloons, further out.
  const islands: Strip[] = [0, 1, 2].map((variant) => {
    const strip = new Strip(new THREE.InstancedMesh(islandGeometry(variant), mat, 4), 420, 0.6, 0.25);
    for (let i = 0; i < 4; i++) {
      const side = (i + variant) % 2 ? 1 : -1;
      strip.add(side * (11 + rnd() * 16), -3 + rnd() * 7, rnd() * 420, 0.8 + rnd() * 0.9, rnd() * 6);
    }
    return strip;
  });
  const palettes: [string, string][] = [["#ff5fa8", "#ffffff"], ["#ffc24a", "#ff8a3d"], ["#4fc3ff", "#ffffff"], ["#9a5cff", "#ffb3ec"], ["#3ed0b5", "#fff3a6"]];
  const balloons: Strip[] = palettes.map(([a, b], i) => {
    const strip = new Strip(new THREE.InstancedMesh(balloonGeometry(a, b), mat, 1), 560, 0.3, 0.9);
    strip.add((i % 2 ? 1 : -1) * (10 + rnd() * 22), 7 + rnd() * 11, 60 + i * 105 + rnd() * 40, 1 + rnd() * 0.8, rnd() * 6);
    return strip;
  });

  const strips = [edge, sea, high, posts, ...islands, ...balloons].map((s) => s.finish());
  for (const s of strips) scene.add(s.mesh);

  return {
    update(distance, time, camera) {
      far.position.copy(camera.position);
      tex.offset.y = (distance / (ROAD_HALF * 2)) % 1;
      for (const s of strips) s.update(distance, time);
    },
  };
}
