import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, Group, IcosahedronGeometry,
  InstancedMesh, LatheGeometry, MathUtils, Mesh, MeshStandardMaterial, NeutralToneMapping, Object3D, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Quaternion, RepeatWrapping, Scene, ShadowMaterial, SRGBColorSpace, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GONE, grainRadius, KEPT, LOOSE, meshHeight, RESTING, Sand, WAITING } from './sand';

export type Box = { x: number; y: number; width: number; height: number };

/** River sand: mostly quartz, a few darker minerals. Weight, then colour. */
const MINERALS: [number, string][] = [
  [26, '#ecd9b4'], [20, '#dcb982'], [15, '#f4ecdc'], [12, '#c79a63'], [8, '#d9a48c'],
  [6, '#a8683f'], [5, '#8c2f35'], [4, '#5d6b63'], [4, '#34404a'],
];
const SHAPES = 3;
const STEP = 1 / 120;
const SHAKE = 1.15; // seconds
const POUR = 1.3;
const NUGGET = 0.24;

const calmQuery = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Repeatable noise, so that every visit shows the same stones. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mineral(h: number): Color {
  let at = h % 100;
  const [, color] = MINERALS.find(([weight]) => (at -= weight) < 0) ?? MINERALS[0];
  return new Color(color).multiplyScalar(0.86 + ((h >>> 9) % 100) / 360);
}

/** A grain: a ball cut by a few planes, which gives the broken faces of real sand. */
function grainShape(seed: number, detail: number): BufferGeometry {
  const rand = random(seed);
  const cuts = Array.from({ length: 9 }, () => ({
    n: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
    d: 0.74 + rand() * 0.2,
  }));
  const shape = new IcosahedronGeometry(1.12, detail);
  const at = shape.attributes.position;
  const p = new Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    for (const { n, d } of cuts) {
      const over = p.dot(n) - d;
      if (over > 0) p.addScaledVector(n, -over);
    }
    at.setXYZ(i, p.x, p.y * 0.94, p.z);
  }
  shape.computeVertexNormals();
  return shape;
}

function nuggetShape(): BufferGeometry {
  const rand = random(11);
  const lumps = Array.from({ length: 60 }, (_, i) => ({
    n: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
    r: i < 12 ? 0.45 + rand() * 0.3 : 0.12 + rand() * 0.2,
    h: i < 12 ? rand() * 0.3 - 0.12 : rand() * 0.13 - 0.07,
  }));
  const bare = new IcosahedronGeometry(0.86, 24);
  bare.deleteAttribute('uv');
  bare.deleteAttribute('normal');
  const shape = mergeVertices(bare);
  const at = shape.attributes.position;
  const p = new Vector3();
  const unit = new Vector3();
  for (let i = 0; i < at.count; i++) {
    unit.copy(p.fromBufferAttribute(at, i)).normalize();
    let out = 0.86;
    for (const { n, r, h } of lumps) out += h * Math.exp(-((unit.distanceTo(n) / r) ** 2));
    p.copy(unit).multiplyScalar(out);
    at.setXYZ(i, p.x * 1.12, p.y * 0.82, p.z);
  }
  shape.computeVertexNormals();
  return shape;
}

function woodTexture(): CanvasTexture {
  const rand = random(5);
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = 512;
  // Drawn at half this size, for fine detail once wrapped around the hoop.
  const g = canvas.getContext('2d')!;
  g.scale(2, 2);
  g.fillStyle = '#cfa274';
  g.fillRect(0, 0, 2048, 256);
  // Long fibres that follow the bend of the hoop.
  for (let i = 0; i < 700; i++) {
    const y = rand() * 256;
    const wave = 2 + rand() * 5;
    const turns = 1 + Math.floor(rand() * 2);
    const phase = rand() * 6;
    g.strokeStyle = rand() < 0.6 ? `rgba(128,74,34,${0.05 + rand() * 0.16})` : `rgba(255,226,182,${0.05 + rand() * 0.16})`;
    g.lineWidth = 0.4 + rand() * 1.8;
    g.beginPath();
    for (let x = 0; x <= 2048; x += 32) g.lineTo(x, y + Math.sin((x / 2048) * Math.PI * 2 * turns + phase) * wave);
    g.stroke();
  }
  // Beech is known by its short dark flecks.
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(104,58,28,${0.12 + rand() * 0.24})`;
    g.beginPath();
    g.ellipse(rand() * 2048, rand() * 256, 2 + rand() * 6, 0.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.anisotropy = 8;
  return texture;
}

/** A bent wooden band with softened edges. */
function hoop(inner: number, outer: number, bottom: number, top: number): BufferGeometry {
  const e = 0.012;
  return new LatheGeometry([
    [inner, bottom + e], [inner + e, bottom], [outer - e, bottom], [outer, bottom + e],
    [outer, top - e], [outer - e * 0.3, top - e * 0.3], [outer - e, top], [inner + e, top], [inner + e * 0.3, top - e * 0.3], [inner, top - e], [inner, bottom + e],
  ].map(([x, y]) => new Vector2(x, y)), 128);
}

function wovenMesh(): BufferGeometry {
  const pitch = 0.074;
  const wire = 0.0085;
  const wires: BufferGeometry[] = [];
  for (let k = -13; k <= 13; k++) {
    const across = k * pitch;
    const reach = Math.sqrt(Math.max(0, 1.02 - across * across));
    if (reach < 0.1) continue;
    for (const warp of [true, false]) {
      const points: Vector3[] = [];
      for (let n = Math.ceil((-reach / pitch) * 2); n <= (reach / pitch) * 2; n++) {
        const along = (n * pitch) / 2;
        // Over one wire, under the next.
        const over = Math.cos((along / pitch) * Math.PI) * ((k + (warp ? 0 : 1)) % 2 ? -1 : 1) * wire * 0.9;
        const y = meshHeight(along, across) + over - wire;
        points.push(warp ? new Vector3(along, y, across) : new Vector3(across, y, along));
      }
      wires.push(new TubeGeometry(new CatmullRomCurve3(points), points.length * 2, wire, 5));
    }
  }
  return mergeGeometries(wires);
}

/** The sieve, its sand and the ground, on a canvas that covers the page behind the game. */
export class SieveScene {
  readonly host = document.createElement('div');
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.1, 40);
  private readonly sieve = new Group();
  private readonly floor: Mesh;
  private readonly nugget: Mesh;
  /** Coarse stones for a small sieve full of sand, fine ones otherwise. */
  private readonly shapes: BufferGeometry[][];
  private readonly stone = new MeshStandardMaterial({ roughness: 0.42, flatShading: true, envMapIntensity: 0.9 });
  private readonly hint = document.createElement('span');

  private sand = new Sand(0);
  private words: string[] = [];
  private spellings = new Map<string, string>();
  private piles: InstancedMesh[] = [];
  private turns: Quaternion[] = [];
  private box: Box = { x: 0, y: 0, width: 0, height: 0 };
  private width = 0;
  private height = 0;

  private frame = 0;
  private last = 0;
  private left = 0; // simulation time not played yet
  private clock = 0; // seconds since the last event
  private still = 0;
  private shaking = 0;
  private sifting = 0;
  private gold = -1;
  private shine = 0;
  private naming = 0; // seconds until the next word may show
  private quota = 0;

  constructor() {
    this.host.className = 'scene';
    this.host.ariaHidden = 'true';
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.hint.className = 'hint';
    this.hint.hidden = true;
    this.host.append(this.renderer.domElement, this.hint);

    const studio = new PMREMGenerator(this.renderer);
    this.scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    studio.dispose();
    const sun = new DirectionalLight('#fff1dc', 2.9);
    sun.position.set(-2.6, 5, 2.2);
    sun.target.position.set(0, -0.8, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 11 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 7;
    this.scene.add(sun, sun.target);

    const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.55, envMapIntensity: 0.8 });
    const steel = new MeshStandardMaterial({ color: '#c3ccd2', metalness: 1, roughness: 0.32 });
    const rim = new Mesh(hoop(1.005, 1.055, -0.24, 0.1), wood);
    const clamp = new Mesh(hoop(1.057, 1.097, -0.24, -0.09), wood);
    clamp.rotation.y = 2;
    this.sieve.add(rim, clamp, new Mesh(wovenMesh(), steel));
    for (let i = 0; i < 24; i++) {
      const nail = new Mesh(new CylinderGeometry(0.011, 0.011, 0.012, 12), steel);
      const a = (i / 24) * Math.PI * 2 + 0.12;
      nail.position.set(Math.cos(a) * 1.098, -0.165, Math.sin(a) * 1.098);
      nail.rotation.set(0, -a, Math.PI / 2);
      this.sieve.add(nail);
    }
    this.nugget = new Mesh(nuggetShape(), new MeshStandardMaterial({ color: '#ffb400', metalness: 1, roughness: 0.34, envMapIntensity: 2.6 }));
    this.nugget.visible = false;
    this.floor = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ color: '#0d2c40', opacity: 0.3 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.scene.add(this.sieve, this.nugget, this.floor);
    this.scene.traverse((part) => {
      part.receiveShadow = true;
      part.castShadow = part !== this.floor;
    });
    this.shapes = [1, 2].map((detail) => Array.from({ length: SHAPES }, (_, i) => grainShape(i * 77 + 3, detail)));
    window.addEventListener('pointermove', this.point);
  }

  /** `tall`: there is room under the sieve for the ground, where fallen grains stay. */
  resize(width: number, height: number, box: Box, tall: boolean) {
    if (width === this.width && height === this.height && (Object.keys(box) as (keyof Box)[]).every((k) => box[k] === this.box[k])) return;
    this.width = width;
    this.height = height;
    this.box = box;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);

    const ground = tall ? -1.86 : null;
    if (ground !== this.sand.ground) this.setGround(ground);
    const [across, high, aim, tilt] = tall ? [2.75, 3.1, -0.9, 0.58] : [2.35, 1.42, -0.13, 0.62];
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const aspect = box.width / Math.max(box.height, 1);
    const away = Math.max(across / 2 / (half * aspect), high / 2 / half) + 0.4;
    this.camera.aspect = aspect;
    // On a tall picture the sieve stands a little to the right, clear of the count.
    const side = tall ? -0.1 : 0;
    this.camera.position.set(side, aim + Math.sin(tilt) * away, Math.cos(tilt) * away);
    this.camera.lookAt(side, aim, 0);
    // The box shows the picture; the rest of the page shows what sticks out of it.
    this.camera.setViewOffset(box.width, box.height, -box.x, -box.y, width, height);
    this.camera.updateMatrixWorld();
    this.draw();
  }

  /** Fills the sieve for a new game, poured from above or already at rest. */
  fill(words: string[], poured: boolean, spellings: Map<string, string>) {
    window.clearTimeout(this.sifting);
    const ground = this.sand.ground;
    // Alphabetical neighbours must not land side by side.
    this.words = words.map((word) => [hash(word), word] as const).sort((a, b) => a[0] - b[0]).map(([, word]) => word);
    this.spellings = spellings;
    this.sand = new Sand(words.length);
    this.sand.ground = ground;
    this.gold = -1;
    this.nugget.visible = false;
    this.shaking = 0;
    this.host.querySelectorAll('.word').forEach((word) => word.remove());

    for (const pile of this.piles) {
      this.scene.remove(pile);
      pile.dispose();
    }
    this.piles = this.shapes[ground === null && words.length > 700 ? 0 : 1].map((shape, s) => {
      const pile = new InstancedMesh(shape, this.stone, Math.ceil((words.length - s) / SHAPES));
      pile.instanceMatrix.setUsage(DynamicDrawUsage);
      pile.castShadow = pile.receiveShadow = true;
      pile.frustumCulled = false;
      this.scene.add(pile);
      return pile;
    });
    this.turns = this.words.map((word, i) => {
      const h = hash(`${word}#`);
      this.piles[i % SHAPES].setColorAt(Math.floor(i / SHAPES), mineral(h));
      return new Quaternion().setFromAxisAngle(new Vector3(((h >> 3) % 100) - 50, ((h >> 7) % 100) - 50, ((h >> 11) % 100) + 1).normalize(), h % 6);
    });

    if (poured && !calmQuery()) {
      this.sand.pour(POUR);
      this.quota = ground === null ? 5 : 9;
      this.naming = 0.15;
      this.run();
    } else {
      this.sand.lay(this.words.map((_, i) => i));
      this.relax();
    }
  }

  /** Lets go of every grain whose word is not in `kept`. */
  sift(kept: string[], delay: number, gold: boolean, instant = false) {
    window.clearTimeout(this.sifting);
    const still = instant || calmQuery();
    const stay = new Set(kept);
    const apply = () => {
      const { sand } = this;
      const inside: number[] = [];
      const out: number[] = [];
      this.words.forEach((word, i) => {
        if (stay.has(word)) inside.push(i);
        else if (sand.state[i] === KEPT || sand.state[i] === WAITING || still) out.push(i);
      });
      sand.target = gold ? NUGGET * 0.8 : grainRadius(inside.length);
      this.gold = gold ? inside[0] : -1;
      this.shine = still ? 1 : 0;
      if (still) {
        for (const i of inside) sand.radius[i] = sand.target;
        sand.heap(out);
        sand.lay(inside);
        this.relax();
        return;
      }
      for (const i of out) sand.release(i, 0.08 + Math.random() ** 1.5 * 0.75);
      sand.rest = 0.75;
      this.shaking = SHAKE;
      this.quota = sand.ground === null ? 0 : 10;
      this.naming = 0.15;
      this.run();
    };
    if (still || delay === 0) apply();
    else this.sifting = window.setTimeout(apply, delay);
  }

  stop() {
    window.clearTimeout(this.sifting);
    cancelAnimationFrame(this.frame);
    this.host.remove();
  }

  private setGround(ground: number | null) {
    this.sand.ground = ground;
    this.floor.visible = ground !== null;
    if (ground !== null) this.floor.position.y = ground;
    const out = this.words.map((_, i) => i).filter((i) => this.sand.state[i] >= LOOSE);
    if (out.length) this.sand.heap(out);
  }

  /** Plays the end of the movement at once, for a scene shown already at rest. */
  private relax() {
    cancelAnimationFrame(this.frame);
    for (let i = 0; i < 24; i++) this.sand.step(STEP);
    this.draw();
  }

  private run() {
    cancelAnimationFrame(this.frame);
    this.last = performance.now();
    this.clock = this.still = this.left = 0;
    const loop = (now: number) => {
      const dt = Math.min((now - this.last) / 1000, 1 / 24);
      this.last = now;
      const moving = this.advance(dt);
      this.draw(dt);
      if (moving) this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** Returns false once everything is at rest. */
  private advance(dt: number): boolean {
    const { sand } = this;
    this.clock += dt;
    this.left += dt;
    let fastest = 0;
    // A slow device gets longer steps rather than slow motion.
    const step = dt > 0.022 ? STEP * 2 : STEP;
    while (this.left >= step) {
      this.left -= step;
      this.shaking = Math.max(0, this.shaking - step);
      const t = SHAKE - this.shaking;
      const strength = this.shaking > 0 ? Math.min(1, t * 8) * Math.min(1, this.shaking * 2.2) : 0;
      sand.gather = this.gold >= 0 ? 9 : 5 * strength;
      sand.sway = Math.sin(t * Math.PI * 2 * 5.2) * 0.055 * strength;
      fastest = Math.max(fastest, sand.step(step));
    }
    this.name(dt);
    if (this.gold >= 0) this.shine += dt;
    this.still = fastest < 0.3 && this.clock > 1.8 ? this.still + dt : 0;
    const turning = this.gold >= 0 && this.shine < 5;
    return this.shaking > 0 || turning || (this.still < 0.25 && this.clock < 6);
  }

  /** Spells a few of the grains on the move: this is how a player learns that a grain is a word. */
  private name(dt: number) {
    this.naming -= dt;
    if (this.quota <= 0 || this.naming > 0) return;
    const { sand } = this;
    const pouring = this.shaking === 0 && this.clock < POUR && !sand.state.includes(LOOSE);
    const from = Math.floor(Math.random() * sand.count);
    for (let n = 0; n < sand.count; n++) {
      const i = (from + n) % sand.count;
      const y = sand.y[i];
      const seen = pouring ? sand.state[i] === KEPT && y > 0.1 && y < 0.7 : sand.state[i] === LOOSE && y < -0.42 && y > -0.95;
      if (!seen) continue;
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = this.spell(i);
      // One side then the other, clear of the previous word.
      const side = this.quota % 2 ? 1 : -1;
      const [x, top] = this.project(sand.x[i], y, sand.z[i]);
      const middle = this.box.x + this.box.width / 2;
      const spread = this.box.width * (pouring ? 0.12 : 0.1) + Math.random() * this.box.width * 0.2;
      word.style.left = `${pouring || Math.abs(x - middle) < spread ? middle + side * spread : x}px`;
      word.style.top = `${top}px`;
      word.addEventListener('animationend', () => word.remove());
      this.host.append(word);
      this.quota--;
      this.naming = sand.ground === null ? 0.26 : 0.13;
      return;
    }
  }

  private spell(i: number): string {
    return (this.spellings.get(this.words[i]) ?? this.words[i]).split(' / ')[0];
  }

  /** From the scene to the page, in pixels. */
  private project(x: number, y: number, z: number): [number, number] {
    const p = new Vector3(x, y, z).project(this.camera);
    return [((p.x + 1) / 2) * this.width, ((1 - p.y) / 2) * this.height];
  }

  /** Pointing at the heap on the ground tells which word each grain was. */
  private readonly point = (event: PointerEvent) => {
    const { sand, box } = this;
    const x = event.clientX;
    const y = event.clientY + window.scrollY;
    let best = -1;
    if (event.pointerType === 'mouse' && this.host.isConnected && x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) {
      let near = 14 ** 2;
      let front = Infinity;
      for (let i = 0; i < sand.count; i++) {
        if (sand.state[i] !== RESTING) continue;
        const [px, py] = this.project(sand.x[i], sand.y[i], sand.z[i]);
        const d = (px - x) ** 2 + (py - y) ** 2;
        // Among the grains under the pointer, the one in front is the one being looked at.
        const depth = -sand.z[i] - sand.y[i];
        if (d < near && (depth < front || d < near / 4)) {
          near = Math.max(d, 49);
          front = depth;
          best = i;
        }
      }
    }
    this.hint.hidden = best < 0;
    if (best < 0) return;
    this.hint.textContent = this.spell(best);
    this.hint.style.left = `${x}px`;
    this.hint.style.top = `${y}px`;
  };

  private readonly pose = new Object3D();
  private readonly axis = new Vector3();
  private readonly spin = new Quaternion();

  private draw(dt = 0) {
    const { sand, pose, axis, spin } = this;
    for (let i = 0; i < sand.count; i++) {
      const s = sand.state[i];
      const hidden = s === WAITING || s === GONE || i === this.gold;
      const flat = Math.hypot(sand.vx[i], sand.vz[i]);
      if (dt && s !== RESTING && !hidden && flat + Math.abs(sand.vy[i]) > 0.12) {
        // Rolling, with some tumbling in the air.
        axis.set(sand.vz[i], s === LOOSE ? 0.3 : 0, -sand.vx[i] + 1e-6).normalize();
        this.turns[i].premultiply(spin.setFromAxisAngle(axis, Math.min(0.5, ((flat + (s === LOOSE ? 0.25 : 0)) / sand.radius[i]) * dt * 0.6)));
      }
      pose.position.set(sand.x[i], sand.y[i], sand.z[i]);
      pose.quaternion.copy(this.turns[i]);
      pose.scale.setScalar(hidden ? 0 : sand.radius[i] * 1.06);
      pose.updateMatrix();
      this.piles[i % SHAPES].setMatrixAt(Math.floor(i / SHAPES), pose.matrix);
    }
    for (const pile of this.piles) pile.instanceMatrix.needsUpdate = true;
    this.sieve.position.x = sand.sway;
    this.sieve.rotation.z = -sand.sway * 0.25;

    this.nugget.visible = this.gold >= 0;
    if (this.gold >= 0) {
      const t = Math.min(this.shine / 0.9, 1);
      // Grows a little past its size, then settles.
      const grown = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      const base = grainRadius(sand.count);
      this.nugget.scale.setScalar(base + (NUGGET - base) * grown);
      this.nugget.position.set(sand.x[this.gold], sand.y[this.gold] + 0.01, sand.z[this.gold]);
      this.nugget.rotation.y = 0.5 + 5 * (1 - Math.exp(-Math.min(this.shine, 5) * 0.8));
    }
    this.renderer.render(this.scene, this.camera);
  }
}

let shared: SieveScene | null = null;

/** One scene for the whole visit: a browser only allows a few WebGL contexts. */
export function sieveScene(): SieveScene {
  shared ??= new SieveScene();
  return shared;
}
