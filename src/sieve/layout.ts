export type Box = { x: number; y: number; width: number; height: number };
export type Spot = { x: number; y: number };

const MAX_GRAIN = 56;

/** Grain size that keeps the heap about as large as the sieve allows, whatever is left in it. */
export function grainSize(count: number, box: Box): number {
  const fill = 0.62;
  return Math.max(2.5, Math.min(MAX_GRAIN, box.height * 0.6, Math.sqrt((box.width * box.height * fill) / Math.max(count, 1))));
}

/** Resting places for `count` grains, heaped from the mesh up, wide at the bottom. */
export function heap(count: number, box: Box, size = grainSize(count, box)): Spot[] {
  const spots: Spot[] = [];
  const columns = Math.max(1, Math.floor(box.width / size));
  for (let row = 0; spots.length < count; row++) {
    // Each layer is a little narrower than the one under it.
    const slope = Math.max(0.3, 1 - ((row * size) / box.height) ** 2 * 0.55);
    const inRow = Math.min(count - spots.length, Math.max(1, Math.floor(columns * slope)));
    const start = box.x + (box.width - inRow * size) / 2;
    for (let i = 0; i < inRow; i++) {
      spots.push({ x: start + (i + 0.5) * size, y: box.y + box.height - (row + 0.5) * size * 0.92 });
    }
  }
  return spots;
}
