import { grainSize, heap, type Box } from './layout';

/** Garnet, jasper, amber, quartz, basalt, rose quartz, slate. */
const MINERALS = ['#8f2d3f', '#c4562c', '#d98b3a', '#f6efe0', '#33424f', '#d99a94', '#6d7f8c'];
const GOLD = '#f5b700';
const INK = '#14273a';
const WATER = '#a9c7d8';
const SHAPES = 4;
const SPRITE = 64;

const REVEAL_FALL = 0.55; // seconds during which grains let go, one after the other
const GRAVITY = 2600;

type Grain = {
  word: string;
  look: number;
  x: number; y: number;
  toX: number; toY: number;
  size: number; toSize: number;
  vx: number; vy: number;
  spin: number; angle: number;
  wait: number;
  state: 'in' | 'falling' | 'gone';
  /** Shown as text until it lands: this is how a player learns that a grain is a word. */
  spelled: boolean;
  label: string;
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function stone(color: string, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const corners = 6 + (seed % 3);
  const points = Array.from({ length: corners }, (_, i) => {
    const a = (i / corners) * Math.PI * 2 + seed;
    const r = SPRITE * (0.4 + 0.09 * Math.sin(seed * 7 + i * 2.3));
    return [SPRITE / 2 + Math.cos(a) * r, SPRITE / 2 + Math.sin(a) * r];
  });
  g.beginPath();
  points.forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
  g.fillStyle = color;
  g.fill();
  // One lit facet, one shaded facet.
  g.clip();
  g.fillStyle = 'rgba(255,255,255,.28)';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(SPRITE, 0);
  g.lineTo(SPRITE * 0.42, SPRITE * 0.45);
  g.lineTo(0, SPRITE * 0.7);
  g.fill();
  g.fillStyle = 'rgba(20,39,58,.2)';
  g.beginPath();
  g.moveTo(SPRITE, SPRITE * 0.3);
  g.lineTo(SPRITE * 0.55, SPRITE * 0.6);
  g.lineTo(SPRITE * 0.3, SPRITE);
  g.lineTo(SPRITE, SPRITE);
  g.fill();
  return canvas;
}

/** Draws the sieve and its grains on one canvas that covers the page. */
export class SieveScene {
  private readonly g: CanvasRenderingContext2D | null;
  private readonly sprites: HTMLCanvasElement[];
  private readonly nugget: HTMLCanvasElement;
  private grains: Grain[] = [];
  private box: Box = { x: 0, y: 0, width: 0, height: 0 };
  private width = 0;
  private height = 0;
  private frame = 0;
  private last = 0;
  private shake = 0;
  private gold = false;
  private sifting = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly calm: () => boolean) {
    this.g = canvas.getContext('2d');
    this.sprites = MINERALS.flatMap((color) => Array.from({ length: SHAPES }, (_, i) => stone(color, i + 1)));
    this.nugget = stone(GOLD, 2);
  }

  resize(width: number, height: number, box: Box) {
    const same = width === this.width && height === this.height && (Object.keys(box) as (keyof Box)[]).every((k) => box[k] === this.box[k]);
    if (same) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.g?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.box = box;
    this.settle();
    for (const grain of this.grains) this.rest(grain);
    this.draw();
  }

  /** Fills the sieve for a new game. `poured` drops the grains from above. */
  fill(words: string[], poured: boolean, spellings: Map<string, string>) {
    window.clearTimeout(this.sifting);
    const calm = this.calm() || !poured;
    this.gold = false;
    this.grains = words
      .map((word) => ({ word, h: hash(word) }))
      .sort((a, b) => a.h - b.h)
      .map(({ word, h }) => ({
        word, look: h % this.sprites.length,
        x: 0, y: 0, toX: 0, toY: 0, size: 0, toSize: 0, vx: 0, vy: 0,
        angle: (h % 628) / 100, spin: ((h >> 5) % 9) - 4, wait: 0, state: 'in', spelled: false, label: '',
      }));
    this.settle();
    const lanes = Math.max(2, Math.floor(this.box.width / 135));
    const every = Math.ceil(this.grains.length / (lanes * 3));
    this.grains.forEach((grain, i) => {
      this.rest(grain);
      if (calm) return;
      const late = i / this.grains.length;
      grain.y = -20;
      grain.wait = late * 0.9 + Math.random() * 0.3;
      if (i % every === 0) {
        const n = i / every;
        grain.spelled = true;
        grain.label = (spellings.get(grain.word) ?? grain.word).split(' / ')[0];
        grain.x = this.box.x + ((n % lanes) + 0.5) * (this.box.width / lanes);
        grain.y = this.box.y + 6;
        grain.wait = Math.floor(n / lanes) * 0.6 + (n % 2) * 0.25;
      }
    });
    this.run();
  }

  /** Lets go of every grain whose word is not in `kept`. */
  sift(kept: string[], delay: number, gold: boolean, instant = false) {
    window.clearTimeout(this.sifting);
    const calm = instant || this.calm();
    const apply = () => {
      const stay = new Set(kept);
      this.gold = gold;
      for (const grain of this.grains) {
        if (grain.state !== 'in' || stay.has(grain.word)) continue;
        grain.state = calm ? 'gone' : 'falling';
        grain.spelled = false;
        grain.wait = Math.random() * REVEAL_FALL;
        grain.vx = (Math.random() - 0.5) * 60;
        grain.vy = 0;
      }
      this.grains = this.grains.filter((grain) => grain.state !== 'gone');
      this.settle();
      if (calm) this.grains.forEach((grain) => this.rest(grain));
      else this.shake = 1;
      this.run();
    };
    if (calm || delay === 0) apply();
    else this.sifting = window.setTimeout(apply, delay);
  }

  destroy() {
    window.clearTimeout(this.sifting);
    cancelAnimationFrame(this.frame);
  }

  /** Gives each remaining grain its place in the heap. */
  private settle() {
    const inside = this.grains.filter((grain) => grain.state === 'in');
    const size = this.gold ? Math.min(this.box.height * 0.8, 64) : grainSize(inside.length, this.box);
    const spots = heap(inside.length, this.box, size);
    inside.forEach((grain, i) => {
      grain.toX = spots[i].x;
      grain.toY = spots[i].y;
      grain.toSize = size;
    });
  }

  private rest(grain: Grain) {
    if (grain.state !== 'in') return;
    grain.x = grain.toX;
    grain.y = grain.toY;
    grain.size = grain.toSize;
    grain.vy = 0;
    grain.wait = 0;
    grain.spelled = false;
  }

  private run() {
    cancelAnimationFrame(this.frame);
    this.last = performance.now();
    const loop = (now: number) => {
      const moving = this.step(Math.min((now - this.last) / 1000, 0.05));
      this.last = now;
      this.draw();
      if (moving) this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** Moves everything by `dt` seconds. Returns false once all is at rest. */
  private step(dt: number): boolean {
    this.shake = Math.max(0, this.shake - dt * 1.4);
    let moving = this.shake > 0;
    const ease = 1 - Math.exp(-dt * 9);
    for (const grain of this.grains) {
      if (grain.wait > 0) {
        grain.wait -= dt;
        moving = true;
        continue;
      }
      if (grain.state === 'falling') {
        grain.vy += GRAVITY * 0.5 * dt;
        grain.x += grain.vx * dt;
        grain.y += grain.vy * dt;
        grain.angle += grain.spin * dt;
        if (grain.y > this.height + 40) grain.state = 'gone';
        moving = true;
        continue;
      }
      if (grain.y < grain.toY - 0.5 && grain.vy >= 0 && (grain.vy > 0 || grain.spelled || grain.y < this.box.y)) {
        // Pouring in. Spelled words come down slowly enough to be read.
        grain.vy = Math.min(grain.vy + GRAVITY * (grain.spelled ? 0.05 : 0.5) * dt, grain.spelled ? 65 : 1200);
        grain.y = Math.min(grain.y + grain.vy * dt, grain.toY);
        if (grain.y >= grain.toY - 0.5) {
          grain.vy = 0;
          grain.spelled = false;
        }
        moving = true;
      } else {
        grain.vy = 0;
        grain.spelled = false;
        grain.x += (grain.toX - grain.x) * ease;
        grain.y += (grain.toY - grain.y) * ease;
        grain.size += (grain.toSize - grain.size) * ease;
        if (Math.abs(grain.toX - grain.x) + Math.abs(grain.toY - grain.y) + Math.abs(grain.toSize - grain.size) > 0.2) moving = true;
      }
    }
    if (this.grains.some((grain) => grain.state === 'gone')) this.grains = this.grains.filter((grain) => grain.state !== 'gone');
    return moving;
  }

  private draw() {
    const g = this.g;
    if (!g) return;
    g.clearRect(0, 0, this.width, this.height);
    const sway = Math.sin(this.shake * 34) * this.shake * 14;

    for (const grain of this.grains) {
      const dx = grain.state === 'in' && grain.vy === 0 ? sway : 0;
      if (grain.spelled) continue;
      const image = this.gold && grain.state === 'in' ? this.nugget : this.sprites[grain.look];
      const s = grain.size * 1.22;
      if (grain.size < 7) {
        g.drawImage(image, grain.x + dx - s / 2, grain.y - s / 2, s, s);
      } else {
        g.save();
        g.translate(grain.x + dx, grain.y);
        g.rotate(grain.angle);
        g.drawImage(image, -s / 2, -s / 2, s, s);
        g.restore();
      }
    }
    this.drawFrame(g, sway);

    // A halo in the colour of the page keeps the words readable over the sand.
    g.strokeStyle = WATER;
    g.lineWidth = 6;
    g.lineJoin = 'round';
    g.fillStyle = INK;
    g.font = '700 15px "Bricolage Grotesque Variable", system-ui, sans-serif';
    g.textAlign = 'center';
    for (const grain of this.grains) {
      if (!grain.spelled || grain.wait > 0) continue;
      g.strokeText(grain.label, grain.x, grain.y);
      g.fillText(grain.label, grain.x, grain.y);
    }
  }

  private drawFrame(g: CanvasRenderingContext2D, sway: number) {
    const { x, y, width, height } = this.box;
    const left = x - 8 + sway;
    const right = x + width + 8 + sway;
    const bottom = y + height + 3;
    g.strokeStyle = INK;
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(left - 4, y + 4);
    g.lineTo(left, bottom);
    g.moveTo(right + 4, y + 4);
    g.lineTo(right, bottom);
    g.stroke();
    // The mesh.
    g.lineWidth = 3;
    g.setLineDash([7, 7]);
    g.beginPath();
    g.moveTo(left, bottom);
    g.lineTo(right, bottom);
    g.stroke();
    g.setLineDash([]);
  }
}
