import type { Mark } from '../game/score';
import type { Lang } from '../game/words';
import type { Texts } from '../i18n';

const LAYOUTS: Record<Lang, string[]> = {
  fr: ['azertyuiop', 'qsdfghjklm', 'wxcvbn'],
  en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
};

type Props = { lang: Lang; marks: Map<string, Mark>; onKey: (key: string) => void; t: Texts };

export function Keyboard({ lang, marks, onKey, t }: Props) {
  return (
    // Keeping the focus where it is lets a physical Enter key submit the word.
    <div className="keyboard" role="group" aria-label={t.keyboard} onMouseDown={(event) => event.preventDefault()}>
      {LAYOUTS[lang].map((letters, row) => (
        <div className="keys" key={letters}>
          {row === 2 && (
            <button type="button" className="key wide" onClick={() => onKey('Enter')}>
              {t.enter}
            </button>
          )}
          {[...letters].map((letter) => {
            const mark = marks.get(letter);
            return (
              <button
                type="button"
                key={letter}
                className={`key ${mark ?? ''}`}
                aria-label={mark ? `${letter.toUpperCase()}, ${t[mark]}` : letter.toUpperCase()}
                onClick={() => onKey(letter)}
              >
                {letter}
              </button>
            );
          })}
          {row === 2 && (
            <button type="button" className="key wide" aria-label={t.erase} onClick={() => onKey('Backspace')}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5h11v14H9l-6-7zM12 9.5l5 5m0-5l-5 5" />
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
