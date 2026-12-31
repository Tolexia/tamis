import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SieveScene } from './scene';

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

/** Keep in step with the two-column layout in style.css. */
const TALL = '(min-width: 1000px) and (min-height: 540px)';

/** The sieve and its sand. Decorative: the count is also given as text, and the game plays without it. */
export function Sieve({ gameId, steps, spellings, won, revealTime, children }: Props) {
  const band = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<SieveScene | null>(null);
  const shown = useRef({ gameId: '', count: 0 });

  // The 3D code comes after the first display.
  useEffect(() => {
    if (!('WebGL2RenderingContext' in window)) return;
    let current = true;
    import('./scene').then(({ sieveScene }) => current && setScene(sieveScene())).catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    band.current!.prepend(scene.host);
    const fit = () => {
      const { x, y, width, height } = band.current!.getBoundingClientRect();
      scene.resize(document.documentElement.clientWidth, window.innerHeight, { x, y: y + window.scrollY, width, height }, window.matchMedia(TALL).matches);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(band.current!);
    observer.observe(document.documentElement);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
      scene.stop();
      shown.current = { gameId: '', count: 0 };
    };
  }, [scene]);

  useEffect(() => {
    if (!scene) return;
    if (shown.current.gameId !== gameId) {
      // A resumed game shows its sieve as it was left.
      const resumed = steps.length > 1;
      scene.fill(steps[0], !resumed, spellings);
      if (resumed) scene.sift(steps.at(-1)!, 0, won, true);
    } else if (shown.current.count !== steps.length) {
      scene.sift(steps.at(-1)!, revealTime, won);
    }
    shown.current = { gameId, count: steps.length };
  }, [scene, gameId, steps, spellings, won, revealTime]);

  return <div className="sieve" ref={band}>{children}</div>;
}
