import { useEffect, useRef, type ReactNode } from 'react';
import { SieveScene } from './scene';

type Props = {
  /** Changes when a new game starts. */
  gameId: string;
  /** Words still possible before the first guess, then after each guess. */
  steps: string[][];
  spellings: Map<string, string>;
  won: boolean;
  /** Milliseconds to wait for the letters to be revealed before grains fall. */
  revealTime: number;
  children?: ReactNode;
};

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** The band that holds the grains. Decorative: the count is also given as text. */
export function Sieve({ gameId, steps, spellings, won, revealTime, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const scene = useRef<SieveScene | null>(null);
  const shown = useRef({ gameId: '', count: 0 });

  useEffect(() => {
    const current = new SieveScene(canvas.current!, calm);
    scene.current = current;
    const fit = () => {
      const { x, y, width, height } = band.current!.getBoundingClientRect();
      current.resize(document.documentElement.clientWidth, window.innerHeight, { x: x + 14, y: y + window.scrollY, width: width - 28, height: height - 8 });
    };
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(band.current!);
    observer?.observe(document.documentElement);
    window.addEventListener('resize', fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', fit);
      current.destroy();
      shown.current = { gameId: '', count: 0 };
    };
  }, []);

  useEffect(() => {
    const current = scene.current!;
    if (shown.current.gameId !== gameId) {
      // A resumed game shows its sieve as it was left.
      const resumed = steps.length > 1;
      current.fill(steps[0], !resumed, spellings);
      if (resumed) current.sift(steps.at(-1)!, 0, won, true);
    } else if (shown.current.count !== steps.length) {
      current.sift(steps.at(-1)!, revealTime, won);
    }
    shown.current = { gameId, count: steps.length };
  }, [gameId, steps, spellings, won, revealTime]);

  return (
    <div className="sieve" ref={band}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
