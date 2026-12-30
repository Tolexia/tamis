import type { CSSProperties } from 'react';
import type { Stats as Data } from '../game/storage';
import type { Texts } from '../i18n';

export function Stats({ stats, t }: { stats: Data; t: Texts }) {
  const bars = [...stats.wins.map((count, i) => [String(i + 1), count] as const), [t.lostRow, stats.losses] as const];
  const most = Math.max(...bars.map(([, count]) => count));
  if (most === 0) return <p className="note">{t.noStats}</p>;
  return (
    <dl className="stats" aria-label={t.stats}>
      {bars.map(([label, count]) => (
        <div key={label} style={{ '--part': count / most } as CSSProperties}>
          <dt>{label}</dt>
          <dd>{count}</dd>
        </div>
      ))}
    </dl>
  );
}
