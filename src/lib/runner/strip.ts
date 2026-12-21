// Shared by the runner's worlds: how wide and long the ground is, and Strip,
// which lays things out along it and slides them towards the camera.

import * as THREE from "three";
import { LANE_WIDTH } from "./sim";

export const ROAD_HALF = LANE_WIDTH * 1.5 + 0.5;
export const ROAD_LENGTH = 250;
export const BEHIND = 18;

const dummy = new THREE.Object3D();

/** Things placed along the road that slide towards the camera and come round again. */
export class Strip {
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
