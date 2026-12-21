// Draws the run and keeps it going: owns the three.js scene, steps the rules
// (sim.ts) every frame and shows the result. The screen around it (buttons,
// score, swipes) lives in React and talks to this through a few methods.

import * as THREE from "three";
import { animateHero, buildHero, type Hero } from "./hero";
import { paint, propMaterial } from "./kit";
import {
  FLY_HEIGHT,
  LANE_WIDTH,
  autopilot,
  createRunner,
  press,
  startRun,
  step,
  type Hint,
  type Move,
  type ObstacleKind,
  type RunnerEvent,
  type RunnerState,
} from "./sim";
import { buildWorld, featherGeometry, obstacleGeometry, type ThemeName, type World } from "./world";

export interface Hud {
  phase: RunnerState["phase"];
  distance: number;
  feathers: number;
  hearts: number;
  word: string;
  lettersGot: number;
  /** Seconds of flying left (0 when on the ground). */
  flying: number;
  /** Which move the next teaching obstacle needs, while it is close. */
  hint: Hint | null;
  fps: number;
}

export interface RunnerOptions {
  onHud: (hud: Hud) => void;
  onEvent: (event: RunnerEvent, state: RunnerState) => void;
  seed?: number;
  /** Start with the three teaching obstacles. */
  teach?: boolean;
  /** The world. The jungle trail unless told otherwise. */
  theme?: ThemeName;
}

const KINDS: ObstacleKind[] = ["rock", "web", "log", "arch"];
const MAX_PER_KIND = 40;
const MAX_FEATHERS = 170;
const MAX_SPARKS = 140;
const dummy = new THREE.Object3D();
const ease = (current: number, target: number, rate: number, dt: number) => current + (target - current) * Math.min(1, rate * dt);

export class RunnerEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(64, 1, 0.3, 1200);
  private world: World;
  private hero: Hero;
  private shadow: THREE.Mesh;
  private obstacleMeshes = new Map<ObstacleKind, THREE.InstancedMesh>();
  private feathers: THREE.InstancedMesh;
  private letterSprites: THREE.Sprite[] = [];
  private windSprite: THREE.Sprite;
  private letterTextures = new Map<string, THREE.Texture>();
  private sparks: THREE.Points;
  private sparkData = { pos: new Float32Array(MAX_SPARKS * 3), vel: new Float32Array(MAX_SPARKS * 3), life: new Float32Array(MAX_SPARKS), tint: new Float32Array(MAX_SPARKS * 3), color: new Float32Array(MAX_SPARKS * 3), next: 0 };
  private knocked = new Map<number, number>();

  private state: RunnerState;
  private time = 0;
  private last = 0;
  private raf = 0;
  private paused = false;
  private auto = false;
  private shake = 0;
  private turn = Math.PI; // she faces the camera until the run starts
  private camPos = new THREE.Vector3(0, 2.4, 5);
  private camLook = new THREE.Vector3(0, 1.3, -4);
  private maxRatio = 2;
  private frames = 0;
  private frameTime = 0;
  private fps = 60;
  private hudTimer = 0;
  private disposed = false;
  private jungle = true;

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: RunnerOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.state = createRunner(opts.seed ?? Date.now(), { teach: opts.teach });

    const theme = opts.theme ?? "jungle";
    this.jungle = theme === "jungle";
    this.world = buildWorld(this.scene, theme);
    this.hero = buildHero();
    this.scene.add(this.hero.root);

    // A soft round shadow under her.
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({
        map: paint(64, 64, (c) => {
          const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
          g.addColorStop(0, this.jungle ? "rgba(70,50,20,0.42)" : "rgba(60,20,110,0.5)");
          g.addColorStop(1, this.jungle ? "rgba(70,50,20,0)" : "rgba(60,20,110,0)");
          c.fillStyle = g;
          c.fillRect(0, 0, 64, 64);
        }),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.03;
    this.scene.add(this.shadow);

    const mat = propMaterial();
    for (const kind of KINDS) {
      const mesh = new THREE.InstancedMesh(obstacleGeometry(kind, theme), mat, MAX_PER_KIND);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.obstacleMeshes.set(kind, mesh);
      this.scene.add(mesh);
    }
    this.feathers = new THREE.InstancedMesh(
      featherGeometry(),
      new THREE.MeshToonMaterial({ vertexColors: true, emissive: "#ffb300", emissiveIntensity: 0.45, side: THREE.DoubleSide }),
      MAX_FEATHERS,
    );
    this.feathers.count = 0;
    this.feathers.frustumCulled = false;
    this.scene.add(this.feathers);

    for (let i = 0; i < 3; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
      sprite.visible = false;
      this.letterSprites.push(sprite);
      this.scene.add(sprite);
    }
    this.windSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: windTexture(), transparent: true, depthWrite: false }));
    this.windSprite.visible = false;
    this.scene.add(this.windSprite);

    // Sparkles: one pool of points for every little burst.
    const geo = new THREE.BufferGeometry();
    this.sparkData.pos.fill(-999);
    geo.setAttribute("position", new THREE.BufferAttribute(this.sparkData.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.sparkData.color, 3));
    this.sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.34, map: sparkTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }),
    );
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);

    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---- controls from the screen ----

  get phase(): RunnerState["phase"] {
    return this.state.phase;
  }
  start(): void {
    startRun(this.state);
    this.pushHud(true);
  }
  /** A fresh run. */
  reset(opts: { seed?: number; teach?: boolean } = {}): void {
    this.state = createRunner(opts.seed ?? Date.now(), { teach: opts.teach ?? false });
    this.knocked.clear();
    this.hero.phase = 0;
    this.pushHud(true);
  }
  press(move: Move): void {
    if (!this.paused) press(this.state, move);
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.last = performance.now();
  }
  /** Let the game play itself (preview / testing). */
  setAuto(on: boolean): void {
    this.auto = on;
  }
  /** Jump ahead in the run with the perfect player (testing and screenshots). */
  skip(seconds: number): void {
    startRun(this.state);
    for (let i = 0; i < seconds * 60 && this.state.phase === "running"; i++) {
      autopilot(this.state);
      step(this.state, 1 / 60);
      this.state.events.length = 0;
    }
  }
  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.maxRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  /** Where she is right now (for the frame-counter mode and for tests). */
  peek(): { lane: number; y: number; sliding: boolean; flying: boolean; hearts: number; distance: number } {
    const s = this.state;
    return { lane: s.lane, y: s.y, sliding: s.sliding > 0, flying: s.flying > 0, hearts: s.hearts, distance: s.distance };
  }
  /** What the renderer is doing, for the on-screen frame counter. */
  stats(): { fps: number; calls: number; triangles: number; ratio: number } {
    const info = this.renderer.info.render;
    return { fps: Math.round(this.fps), calls: info.calls, triangles: info.triangles, ratio: this.maxRatio };
  }
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const one of Array.isArray(m) ? m : m ? [m] : []) {
        (one as THREE.MeshBasicMaterial).map?.dispose?.();
        one.dispose();
      }
    });
    for (const t of this.letterTextures.values()) t.dispose();
    this.renderer.dispose();
  }

  // ---- every frame ----

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const raw = (now - this.last) / 1000;
    this.last = now;
    if (this.paused) return;
    const dt = Math.min(0.05, Math.max(0, raw));
    this.time += dt;
    const s = this.state;
    if (this.auto) autopilot(s);
    step(s, dt);
    for (const e of s.events) this.handle(e);
    s.events.length = 0;
    this.draw(dt);
    this.renderer.render(this.scene, this.camera);
    this.watchSpeed(raw);
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) this.pushHud(false);
  };

  private handle(e: RunnerEvent): void {
    const s = this.state;
    if (e.type === "feather") this.burst(s.x, s.y + 1.1, -0.2, 3, [1, 0.82, 0.25], 1.8);
    else if (e.type === "letter") this.burst(s.x, s.y + 1.2, 0, 16, [1, 0.45, 0.85], 4);
    else if (e.type === "word") {
      for (let i = 0; i < 5; i++) this.burst(s.x + (i - 2) * 0.5, s.y + 1.6, -0.5, 9, [[1, 0.4, 0.7], [1, 0.85, 0.3], [0.4, 0.8, 1], [0.7, 0.5, 1], [0.5, 1, 0.6]][i] as [number, number, number], 6);
    } else if (e.type === "wind") this.burst(s.x, s.y + 1.2, 0, 26, [0.6, 0.9, 1], 5.5);
    else if (e.type === "hit") {
      this.knocked.set(e.id, this.time);
      this.shake = 0.45;
      this.burst(s.x, s.y + 0.9, -0.4, 14, [1, 1, 1], 4.5);
    }
    this.opts.onEvent(e, s);
    if (e.type !== "feather" && e.type !== "lane" && e.type !== "land") this.pushHud(true);
  }

  private burst(x: number, y: number, z: number, count: number, tint: [number, number, number], power: number): void {
    const d = this.sparkData;
    for (let i = 0; i < count; i++) {
      const k = d.next;
      d.next = (d.next + 1) % MAX_SPARKS;
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      d.pos.set([x, y, z], k * 3);
      d.vel.set([Math.cos(a) * power * (0.4 + Math.random() * 0.6), (0.6 + up) * power * 0.7, Math.sin(a) * power * 0.4 - 2], k * 3);
      d.tint.set(tint, k * 3);
      d.life[k] = 0.5 + Math.random() * 0.35;
    }
  }

  private draw(dt: number): void {
    const s = this.state;
    const running = s.phase === "running";
    this.world.update(s.distance, this.time, this.camera);

    // She faces the camera before the run and after it; turns and goes when it starts.
    this.turn = ease(this.turn, running ? 0 : Math.PI, running ? 12 : 5, dt);
    animateHero(this.hero, s, this.time, dt);
    this.hero.root.rotation.y = this.turn;
    if (!running) {
      this.hero.armR.rotation.x = 2.75;
      this.hero.armR.rotation.z = Math.sin(this.time * 7) * 0.35 - 0.2; // a wave
    } else this.hero.armR.rotation.z = ease(this.hero.armR.rotation.z, 0, 14, dt);

    const fade = Math.max(0.3, 1 - s.y * 0.13);
    this.shadow.position.x = s.x;
    this.shadow.scale.setScalar(fade);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = fade;

    // Things in the way.
    const counts: Record<ObstacleKind, number> = { rock: 0, web: 0, log: 0, arch: 0 };
    for (const o of s.obstacles) {
      const mesh = this.obstacleMeshes.get(o.kind)!;
      const n = counts[o.kind];
      if (n >= MAX_PER_KIND) continue;
      dummy.position.set(o.lane * LANE_WIDTH, 0, -o.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      if (o.hit) {
        // Knocked out of the way: up, sideways and gone.
        const t = this.time - (this.knocked.get(o.id) ?? this.time);
        const side = o.lane === 0 ? (o.id % 2 ? 1 : -1) : o.lane;
        dummy.position.x += side * t * 7;
        dummy.position.y += t * 5 - t * t * 6;
        dummy.rotation.set(t * 5, 0, side * t * 7);
        dummy.scale.setScalar(Math.max(0, 1 - t * 1.4));
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      counts[o.kind] = n + 1;
    }
    for (const kind of KINDS) {
      const mesh = this.obstacleMeshes.get(kind)!;
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
    }

    // Feathers, letters and the wind gust.
    let f = 0;
    let letter = 0;
    let wind = false;
    for (const p of s.pickups) {
      // Missed ones are dropped as soon as they are behind her, so nothing looms past the camera.
      if (p.taken || p.z < -1.1) continue;
      const x = p.lane * LANE_WIDTH;
      if (p.kind === "feather") {
        if (f >= MAX_FEATHERS) continue;
        dummy.position.set(x, p.y + Math.sin(this.time * 4 + p.id) * 0.06, -p.z);
        dummy.rotation.set(0, this.time * 3.2 + p.id * 0.7, 0.15);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        this.feathers.setMatrixAt(f++, dummy.matrix);
      } else if (p.kind === "letter" && letter < this.letterSprites.length && p.letter) {
        const sprite = this.letterSprites[letter++];
        const map = this.letterTexture(p.letter);
        if (sprite.material.map !== map) {
          sprite.material.map = map;
          sprite.material.needsUpdate = true;
        }
        sprite.position.set(x, p.y + 0.15 + Math.sin(this.time * 3) * 0.08, -p.z);
        sprite.scale.setScalar(1.25 + Math.sin(this.time * 5) * 0.06);
        sprite.visible = true;
      } else if (p.kind === "wind" && !wind) {
        wind = true;
        this.windSprite.position.set(x, p.y + 0.2 + Math.sin(this.time * 3) * 0.1, -p.z);
        this.windSprite.scale.setScalar(1.5);
        this.windSprite.material.rotation = Math.sin(this.time * 2) * 0.2;
        this.windSprite.visible = true;
      }
    }
    this.feathers.count = f;
    this.feathers.instanceMatrix.needsUpdate = true;
    for (let i = letter; i < this.letterSprites.length; i++) this.letterSprites[i].visible = false;
    if (!wind) this.windSprite.visible = false;

    // Sparkles.
    const d = this.sparkData;
    for (let k = 0; k < MAX_SPARKS; k++) {
      if (d.life[k] <= 0) continue;
      d.life[k] -= dt;
      const i = k * 3;
      d.vel[i + 1] -= 9 * dt;
      d.pos[i] += d.vel[i] * dt;
      d.pos[i + 1] += d.vel[i + 1] * dt;
      d.pos[i + 2] += d.vel[i + 2] * dt + (running ? s.speed * dt * 0.6 : 0);
      const a = Math.max(0, Math.min(1, d.life[k] * 3));
      d.color[i] = d.tint[i] * a;
      d.color[i + 1] = d.tint[i + 1] * a;
      d.color[i + 2] = d.tint[i + 2] * a;
      if (d.life[k] <= 0) d.pos[i + 1] = -999;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.geometry.attributes.color.needsUpdate = true;

    this.aimCamera(dt);
  }

  /** Behind and above her. Pulls back on narrow (phone) screens so all three lanes stay in view. */
  private aimCamera(dt: number): void {
    const s = this.state;
    const running = s.phase === "running";
    const aspect = this.camera.aspect;
    const flying = s.flying > 0;
    const fov = (aspect < 1 ? 70 : 54) + (flying ? 6 : 0) + (running ? ((s.speed - 11) / 14) * 4 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = ease(this.camera.fov, fov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * aspect;
    const back = THREE.MathUtils.clamp((LANE_WIDTH * 1.5 + 0.42) / halfTan, 4.6, 9.2);
    let px = s.x * 0.62;
    // In the forest the camera sits a little lower and looks further up the
    // trail, so the trees and the light ahead fill the view, not the ground.
    let py = (this.jungle ? 2.85 : 3.15) + s.y * 0.5;
    let pz = back;
    let lx = s.x * 0.78;
    let ly = (this.jungle ? 1.45 : 1.25) + s.y * 0.62;
    let lz = this.jungle ? -9 : -7;
    if (!running) {
      // A closer look at her while she waits. Aimed low, so she stands in the
      // upper half of the screen, clear of the card at the bottom.
      px = 0.8;
      py = 1.9;
      pz = Math.min(back * 0.7, 5.8);
      lx = 0;
      ly = aspect < 1 ? 0.1 : 1.0;
      lz = -1;
    } else if (flying) {
      py = FLY_HEIGHT * 0.55 + 3.9;
      ly = s.y + 0.4;
    }
    const rate = running ? 7 : 2.5;
    this.camPos.set(ease(this.camPos.x, px, rate, dt), ease(this.camPos.y, py, rate, dt), ease(this.camPos.z, pz, rate, dt));
    this.camLook.set(ease(this.camLook.x, lx, rate, dt), ease(this.camLook.y, ly, rate, dt), ease(this.camLook.z, lz, rate, dt));
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const j = this.shake * 0.28;
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * j, this.camPos.y + (Math.random() - 0.5) * j, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  /** If the phone cannot keep up, draw fewer pixels rather than stutter. */
  private watchSpeed(raw: number): void {
    this.frames += 1;
    this.frameTime += raw;
    if (this.frames < 90) return;
    const average = this.frameTime / this.frames;
    this.fps = 1 / average;
    this.frames = 0;
    this.frameTime = 0;
    if (average > 1 / 42 && this.maxRatio > 1) {
      this.maxRatio = Math.max(1, this.maxRatio - 0.25);
      this.resize();
    }
  }

  private pushHud(now: boolean): void {
    if (!now && this.hudTimer > 0) return;
    this.hudTimer = 0.12;
    const s = this.state;
    const teaching = s.obstacles.find((o) => o.hint && !o.passed && !o.hit && o.z > 0);
    const hint = teaching && s.phase === "running" && teaching.z / s.speed < 1.9 ? teaching.hint! : null;
    this.opts.onHud({ phase: s.phase, distance: Math.floor(s.distance), feathers: s.feathers, hearts: s.hearts, word: s.word, lettersGot: s.lettersGot, flying: Math.max(0, s.flying), hint, fps: Math.round(this.fps) });
  }

  private letterTexture(letter: string): THREE.Texture {
    let t = this.letterTextures.get(letter);
    if (!t) {
      t = paint(128, 128, (c) => {
        const g = c.createRadialGradient(52, 44, 6, 64, 64, 60);
        g.addColorStop(0, "#ff9be0");
        g.addColorStop(0.55, "#d640f0");
        g.addColorStop(1, "#7a2cf0");
        c.fillStyle = g;
        c.beginPath();
        c.arc(64, 64, 56, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = 7;
        c.strokeStyle = "#ffffff";
        c.stroke();
        c.fillStyle = "#ffffff";
        c.font = "900 78px 'Baloo 2', 'Arial Rounded MT Bold', Arial, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(letter, 64, 70);
      });
      this.letterTextures.set(letter, t);
    }
    return t;
  }
}

function sparkTexture(): THREE.Texture {
  return paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    // four-point star
    c.fillStyle = "rgba(255,255,255,0.95)";
    c.beginPath();
    c.moveTo(32, 2);
    c.lineTo(37, 27);
    c.lineTo(62, 32);
    c.lineTo(37, 37);
    c.lineTo(32, 62);
    c.lineTo(27, 37);
    c.lineTo(2, 32);
    c.lineTo(27, 27);
    c.closePath();
    c.fill();
  });
}

/** The wind gust: a swirl in a sky-blue bubble. */
function windTexture(): THREE.Texture {
  return paint(128, 128, (c) => {
    const g = c.createRadialGradient(52, 44, 6, 64, 64, 60);
    g.addColorStop(0, "#e6fbff");
    g.addColorStop(0.6, "#69d2ff");
    g.addColorStop(1, "#3b8cff");
    c.fillStyle = g;
    c.beginPath();
    c.arc(64, 64, 56, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = "#ffffff";
    c.stroke();
    c.lineCap = "round";
    c.lineWidth = 9;
    for (const [y, x0, x1, r] of [[46, 30, 82, 12], [66, 24, 92, 14], [86, 38, 78, 10]] as const) {
      c.beginPath();
      c.moveTo(x0, y);
      c.lineTo(x1, y);
      c.arc(x1, y - r, r, Math.PI / 2, -Math.PI * 0.75, true);
      c.stroke();
    }
  });
}
