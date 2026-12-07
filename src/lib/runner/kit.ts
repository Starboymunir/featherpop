// Small helpers for building the runner's world out of simple shapes.
// Everything is low-poly and coloured per vertex, so a whole prop (or a whole
// kind of prop, drawn many times) costs one draw call.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

let ramp: THREE.DataTexture | null = null;
/** Three flat steps of light, for the cartoon look. */
export function toonRamp(): THREE.DataTexture {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = THREE.NearestFilter;
    ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
}

let shared: THREE.MeshToonMaterial | null = null;
/** One material for every baked prop: the colours live in the geometry. */
export function propMaterial(): THREE.MeshToonMaterial {
  if (!shared) shared = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
  return shared;
}

export interface Part {
  geo: THREE.BufferGeometry;
  color: THREE.ColorRepresentation;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
  /** Colour each vertex from where it is on the shape (before it is moved), e.g. for stripes. */
  paint?: (x: number, y: number, z: number) => THREE.ColorRepresentation;
}

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const vPos = new THREE.Vector3();
const vScale = new THREE.Vector3();

/** Merge coloured shapes into one geometry. */
export function bake(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    const sc = p.scale ?? 1;
    vScale.set(...(typeof sc === "number" ? ([sc, sc, sc] as const) : sc));
    vPos.set(...(p.pos ?? [0, 0, 0]));
    quat.setFromEuler(euler.set(...(p.rot ?? [0, 0, 0])));
    const c = new THREE.Color(p.color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    const at = g.attributes.position;
    for (let i = 0; i < n; i++) {
      if (p.paint) c.set(p.paint(at.getX(i), at.getY(i), at.getZ(i)));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.applyMatrix4(m4.compose(vPos, quat, vScale));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    return g;
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) throw new Error("could not merge geometry");
  return merged;
}

export const ball = (r: number, detail = 12) => new THREE.SphereGeometry(r, detail, Math.max(6, Math.round(detail * 0.7)));
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const tube = (rTop: number, rBottom: number, h: number, sides = 12) => new THREE.CylinderGeometry(rTop, rBottom, h, sides);
export const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);

/** Seeded random, so the scenery is the same on every device. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw on a small canvas and use it as a texture. */
export function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
