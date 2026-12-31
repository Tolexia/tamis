/**
 * Granular physics for the sieve: position-based spheres with friction.
 * The sieve has a radius of 1 and its rim rests at height 0; the mesh sags below it.
 */

export const WAITING = 0; // not poured yet
export const KEPT = 1; // held by the mesh
export const LOOSE = 2; // going through the mesh, then down
export const RESTING = 3; // on the ground, for good
export const GONE = 4; // out of the picture

const GRAVITY = 9;
const SAG = 0.12;
const MESH = -0.14;
const FRICTION = 0.55;
/** Seconds during which a loose grain still bumps into the kept ones. */
const JAM = 0.45;
const CELLS = 8192;

/** Height of the mesh at a distance from the centre. */
export const meshHeight = (x: number, z: number) => MESH - SAG * Math.max(0, 1 - x * x - z * z);

/** Radius that fills the sieve about as much whatever is left in it. */
export const grainRadius = (count: number) => Math.min(0.12, Math.cbrt(0.062 / Math.max(count, 1)));

const cell = (a: number, b: number, c: number) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (CELLS - 1);

export class Sand {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly radius: Float32Array;
  readonly state: Uint8Array;
  /** Height of the ground, or null when grains leave the picture instead. */
  ground: number | null = null;
  /** Sideways offset of the sieve, driven by the shake. */
  sway = 0;
  /** Radius the kept grains grow to, once `rest` seconds have passed. */
  target: number;
  rest = 0;
  /** How strongly the shake gathers the kept grains in the middle, where they are best seen. */
  gather = 0;

  private readonly small: number;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly pz: Float32Array;
  private readonly wait: Float32Array;
  private readonly age: Float32Array;
  private readonly quiet: Float32Array;
  private readonly head = new Int32Array(CELLS);
  private readonly next: Int32Array;
  private pairs = new Int32Array(4096);
  private paired = 0;
  private lastSway = 0;

  constructor(count: number) {
    const floats = () => new Float32Array(count);
    this.count = count;
    [this.x, this.y, this.z, this.vx, this.vy, this.vz] = [floats(), floats(), floats(), floats(), floats(), floats()];
    [this.px, this.py, this.pz, this.wait, this.age, this.quiet] = [floats(), floats(), floats(), floats(), floats(), floats()];
    this.next = new Int32Array(count);
    this.state = new Uint8Array(count);
    this.small = grainRadius(count);
    this.target = this.small;
    this.radius = floats().fill(this.small);
  }

  /** Streams every grain in from above. */
  pour(duration: number) {
    for (let i = 0; i < this.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * 0.42;
      this.x[i] = Math.cos(a) * d;
      this.z[i] = Math.sin(a) * d;
      this.y[i] = 1.9;
      this.vy[i] = -2.5;
      this.wait[i] = (i / this.count) * duration;
      this.state[i] = WAITING;
    }
  }

  /** Puts the grains straight where they would have come to rest. */
  lay(indices: number[]) {
    const gap = this.radius[indices[0]] * 2.02 || 1;
    let placed = 0;
    for (let layer = 0; placed < indices.length; layer++) {
      const reach = 1 - gap / 2;
      const spots: [number, number][] = [];
      const shift = (layer % 2) * gap * 0.5;
      for (let x = -reach + shift; x <= reach; x += gap) {
        for (let z = -reach + shift; z <= reach; z += gap) if (x * x + z * z <= reach * reach) spots.push([x, z]);
      }
      // From the centre out, so that a last partial layer makes a mound.
      spots.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
      if (!spots.length) spots.push([0, 0]);
      for (const [x, z] of spots.slice(0, indices.length - placed)) {
        const i = indices[placed++];
        this.x[i] = x + (Math.random() - 0.5) * gap * 0.3;
        this.z[i] = z + (Math.random() - 0.5) * gap * 0.3;
        this.y[i] = meshHeight(x, z) + gap * (0.5 + layer * 0.75);
        this.vx[i] = this.vy[i] = this.vz[i] = 0;
        this.state[i] = KEPT;
      }
    }
  }

  /** Puts grains on the ground as a finished heap, or out of the picture when there is no ground. */
  heap(indices: number[]) {
    const r = this.small;
    // A cone whose base grows with what it holds.
    const base = Math.cbrt((indices.length * r ** 3 * 4) / 0.58 / 0.36);
    for (const i of indices) {
      this.radius[i] = r;
      this.state[i] = this.ground === null ? GONE : RESTING;
      const a = Math.random() * Math.PI * 2;
      const d = base * (1 - Math.cbrt(Math.random())) * 1.35;
      this.x[i] = Math.cos(a) * d;
      this.z[i] = Math.sin(a) * d;
      this.y[i] = (this.ground ?? 0) + r + Math.max(0, base - d) * 0.36 * Math.cbrt(Math.random());
    }
  }

  /** Lets a grain through the mesh after `delay` seconds. */
  release(i: number, delay: number) {
    if (this.state[i] === WAITING) this.wait[i] = 0;
    this.state[i] = LOOSE;
    this.age[i] = -delay;
    this.quiet[i] = 0;
  }

  /** Advances by `dt` seconds. Returns the speed of the fastest grain. */
  step(dt: number): number {
    const { x, y, z, vx, vy, vz, px, py, pz, radius, state, age } = this;
    this.rest -= dt;
    const grow = 1 - Math.exp(-dt * 5);
    const inSieve: number[] = [];
    const below: number[] = [];
    const push = this.sway - this.lastSway;
    this.lastSway = this.sway;

    for (let i = 0; i < this.count; i++) {
      const s = state[i];
      if (s === GONE) continue;
      if (s === RESTING) {
        below.push(i);
        continue;
      }
      if (s === WAITING) {
        this.wait[i] -= dt;
        if (this.wait[i] > 0) continue;
        state[i] = KEPT;
      }
      if (s === LOOSE) age[i] += dt;
      if (s === LOOSE) {
        if (age[i] > 0) radius[i] += (this.small - radius[i]) * grow;
      } else if (this.rest <= 0) radius[i] += (this.target - radius[i]) * grow;
      vy[i] -= GRAVITY * dt;
      if (this.gather && s === KEPT) {
        vx[i] -= x[i] * this.gather * dt;
        vz[i] -= (z[i] + 0.12) * this.gather * dt;
      }
      px[i] = x[i];
      py[i] = y[i];
      pz[i] = z[i];
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      z[i] += vz[i] * dt;
      (s === LOOSE && y[i] < MESH - SAG - radius[i] ? below : inSieve).push(i);
    }

    this.paired = 0;
    this.pair(inSieve);
    // With no ground, falling grains are only on their way out.
    if (this.ground !== null) this.pair(below);
    for (let pass = 0; pass < 2; pass++) {
      this.separate();
      for (const i of inSieve) this.contain(i, push);
      if (this.ground !== null) for (const i of below) this.land(i);
    }

    let fastest = 0;
    const rate = 1 / dt;
    for (const group of [inSieve, below]) {
      const drag = group === inSieve ? 0.985 : 0.998;
      for (const i of group) {
        if (state[i] === RESTING) continue;
        vx[i] = (x[i] - px[i]) * rate * drag;
        vy[i] = Math.min((y[i] - py[i]) * rate * drag, 1.5);
        vz[i] = (z[i] - pz[i]) * rate * drag;
        const speed = Math.abs(vx[i]) + Math.abs(vy[i]) + Math.abs(vz[i]);
        if (speed > fastest) fastest = speed;
        if (group !== below) continue;
        // Overlaps solved at once would throw grains across the ground.
        const flat = Math.hypot(vx[i], vz[i]);
        if (flat > 0.7) {
          vx[i] *= 0.7 / flat;
          vz[i] *= 0.7 / flat;
        }
        if (this.ground === null) {
          if (y[i] < -7) state[i] = GONE;
        } else {
          this.quiet[i] = speed < 0.35 ? this.quiet[i] + dt : 0;
          if (this.quiet[i] > 0.25) state[i] = RESTING;
        }
      }
    }
    return fastest;
  }

  private contain(i: number, push: number) {
    const { x, y, z, radius, state, age } = this;
    const r = radius[i];
    // Everything inside follows the frame, more so against the wall.
    const fromX = x[i] - this.sway;
    const far = Math.sqrt(fromX * fromX + z[i] * z[i]);
    if (far > 1 - r) {
      const back = (1 - r) / far;
      x[i] = this.sway + fromX * back;
      z[i] *= back;
    }
    if (state[i] === LOOSE && age[i] > 0) return;
    const depth = meshHeight(x[i] - this.sway, z[i]) + r - y[i];
    if (depth <= 0) return;
    y[i] += depth;
    this.rub(i, depth, push);
  }

  private land(i: number) {
    if (this.state[i] === RESTING) return;
    const depth = this.ground! + this.radius[i] - this.y[i];
    if (depth <= 0) return;
    this.y[i] += depth;
    this.rub(i, depth * 3, 0);
  }

  /** Friction against a surface that moved sideways by `push`. */
  private rub(i: number, depth: number, push: number) {
    const dx = this.x[i] - this.px[i] - push;
    const dz = this.z[i] - this.pz[i];
    const slide = Math.sqrt(dx * dx + dz * dz);
    if (slide < 1e-7) return;
    const hold = Math.min(1, (FRICTION * depth) / slide);
    this.x[i] -= dx * hold;
    this.z[i] -= dz * hold;
  }

  /** Lists the neighbours in `group` that may touch during this step. */
  private pair(group: number[]) {
    const { x, y, z, radius, state, age, head, next } = this;
    let widest = 0;
    for (const i of group) if (state[i] !== RESTING && radius[i] > widest) widest = radius[i];
    if (!widest) return;
    const size = 1 / (Math.max(widest, this.small) * 2.1);
    head.fill(-1);
    // Grains at rest never meet each other: they are only there to be hit.
    for (const i of group) {
      if (state[i] !== RESTING) continue;
      const h = cell(Math.floor(x[i] * size), Math.floor(y[i] * size), Math.floor(z[i] * size));
      next[i] = head[h];
      head[h] = i;
    }
    // The others are added one at a time: each pair is met once.
    for (const i of group) {
      if (state[i] === RESTING) continue;
      const cx = Math.floor(x[i] * size);
      const cy = Math.floor(y[i] * size);
      const cz = Math.floor(z[i] * size);
      const slipping = state[i] === LOOSE && age[i] > JAM;
      const kept = state[i] === KEPT;
      for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) for (let c = cz - 1; c <= cz + 1; c++) {
        for (let j = head[cell(a, b, c)]; j >= 0; j = next[j]) {
          const dx = x[i] - x[j];
          const dy = y[i] - y[j];
          const dz = z[i] - z[j];
          const reach = (radius[i] + radius[j]) * 1.05;
          if (dx * dx + dy * dy + dz * dz >= reach * reach) continue;
          if (slipping ? state[j] === KEPT : kept && state[j] === LOOSE && age[j] > JAM) continue;
          if (this.paired + 2 > this.pairs.length) {
            const longer = new Int32Array(this.pairs.length * 2);
            longer.set(this.pairs);
            this.pairs = longer;
          }
          this.pairs[this.paired++] = i;
          this.pairs[this.paired++] = j;
        }
      }
      const h = cell(cx, cy, cz);
      next[i] = head[h];
      head[h] = i;
    }
  }

  /** Pushes apart the grains that overlap. The first of a pair always moves, the second may be at rest. */
  private separate() {
    const { x, y, z, px, py, pz, radius, state, pairs } = this;
    for (let n = 0; n < this.paired; n += 2) {
      const i = pairs[n];
      const j = pairs[n + 1];
      const dx = x[i] - x[j];
      const dy = y[i] - y[j];
      const dz = z[i] - z[j];
      const reach = radius[i] + radius[j];
      const square = dx * dx + dy * dy + dz * dz;
      if (square >= reach * reach || square < 1e-12) continue;
      const distance = Math.sqrt(square);
      const depth = reach - distance;
      const fixed = state[j] === RESTING;
      const nx = dx / distance;
      const ny = dy / distance;
      const nz = dz / distance;
      // Friction: cancel the sideways part of the relative move, up to a share of the depth.
      let tx = x[i] - px[i];
      let ty = y[i] - py[i];
      let tz = z[i] - pz[i];
      if (!fixed) {
        tx -= x[j] - px[j];
        ty -= y[j] - py[j];
        tz -= z[j] - pz[j];
      }
      const along = tx * nx + ty * ny + tz * nz;
      tx -= along * nx;
      ty -= along * ny;
      tz -= along * nz;
      const slide = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const hold = slide < 1e-7 ? 0 : Math.min(1, (FRICTION * depth) / slide);
      const share = fixed ? 1 : 0.5;
      const mx = (nx * depth - tx * hold) * share;
      const my = (ny * depth - ty * hold) * share;
      const mz = (nz * depth - tz * hold) * share;
      x[i] += mx;
      y[i] += my;
      z[i] += mz;
      if (fixed) continue;
      x[j] -= mx;
      y[j] -= my;
      z[j] -= mz;
    }
  }
}
