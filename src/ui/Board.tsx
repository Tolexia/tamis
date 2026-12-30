import type { CSSProperties } from 'react';
import { TRIES, type Game } from '../game/game';
import { score } from '../game/score';
import { spellOut, type Texts } from '../i18n';

type Props = { game: Game; draft: string; playing: boolean; fresh: boolean; refused: number; t: Texts };

export function Board({ game, draft, playing, fresh, refused, t }: Props) {
  const { guesses, answer, length } = game;
  // Letters already placed stay visible, faintly, in the row being typed.
  const known = Array.from({ length }, (_, i) => (guesses.some((guess) => guess[i] === answer[i]) ? answer[i] : ''));

  return (
    <ol className="board" aria-label={t.board}>
      {/* The rules fill the board until the first guess. */}
      {Array.from({ length: guesses.length ? TRIES : 1 }, (_, row) => {
        const guess = guesses[row];
        const typing = playing && row === guesses.length;
        const letters = guess ?? (typing ? draft : '');
        const marks = guess ? score(guess, answer) : null;
        const label = marks ? spellOut(t, guess, marks) : letters.toUpperCase() || t.empty;
        const reveal = fresh && row === guesses.length - 1;
        return (
          <li key={typing ? `typing-${refused}` : row} className={`row${reveal ? ' reveal' : ''}${typing && refused ? ' refused' : ''}`}>
            <span className="hidden">{`${t.row(row + 1)}: ${label}`}</span>
            {Array.from({ length }, (_, i) => {
              const state = marks ? marks[i] : letters[i] ? 'typed' : typing && i === letters.length ? 'next' : 'blank';
              const ghost = typing && !letters[i] ? known[i] : '';
              return (
                <span key={i} aria-hidden="true" className={`tile ${state}`} style={{ '--i': i } as CSSProperties}>
                  {ghost ? <i>{ghost}</i> : <b>{letters[i]}</b>}
                </span>
              );
            })}
          </li>
        );
      })}
    </ol>
  );
}
