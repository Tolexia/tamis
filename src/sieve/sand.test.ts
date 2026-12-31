import { describe, expect, it } from 'vitest';
import { GONE, grainRadius, KEPT, meshHeight, RESTING, Sand } from './sand';

const play = (sand: Sand, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) sand.step(1 / 120);
};

describe('sand', () => {
  it('stays in the sieve once poured', () => {
    const sand = new Sand(300);
    sand.ground = -1.86;
    sand.pour(0.5);
    play(sand, 2.5);
    for (let i = 0; i < sand.count; i++) {
      expect(sand.state[i]).toBe(KEPT);
      expect(Math.hypot(sand.x[i], sand.z[i])).toBeLessThan(1);
      expect(sand.y[i]).toBeGreaterThan(meshHeight(sand.x[i], sand.z[i]));
    }
  });

  it.each([[-1.86, RESTING], [null, GONE]])('lets go of the words ruled out, and of no other (ground: %s)', (ground, end) => {
    const sand = new Sand(300);
    sand.ground = ground;
    sand.lay(Array.from({ length: 300 }, (_, i) => i));
    for (let i = 5; i < 300; i++) sand.release(i, Math.random() * 0.5);
    sand.target = grainRadius(5);
    play(sand, 4);
    expect([...sand.state.slice(0, 5)]).toEqual(Array(5).fill(KEPT));
    expect([...sand.state.slice(5)].filter((state) => state !== end)).toEqual([]);
  });
});
