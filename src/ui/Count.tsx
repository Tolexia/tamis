import { useEffect, useRef, useState } from 'react';

type Props = { value: number; lang: string; delay: number };

const TIME = 1000;

/** A number that runs down while the grains fall. */
export function Count({ value, lang, delay }: Props) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || delay === 0 || value > start) return setShown(value);
    let frame = 0;
    const begin = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / TIME));
      setShown(Math.round(value + (start - value) * (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, delay]);

  return <strong>{shown.toLocaleString(lang)}</strong>;
}
