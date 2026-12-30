import type { Texts } from '../i18n';

export function Legend({ t }: { t: Texts }) {
  return (
    <ul className="legend">
      {(['placed', 'misplaced', 'absent'] as const).map((mark) => (
        <li key={mark}>
          <span className={`tile ${mark}`} aria-hidden="true"><b>a</b></span>
          {t[mark]}
        </li>
      ))}
    </ul>
  );
}
