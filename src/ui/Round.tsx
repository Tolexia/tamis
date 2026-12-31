import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { newGame, PEEK_AT, pick, status, trail, type Game } from '../game/game';
import { letterMarks, score } from '../game/score';
import { loadGame, recordGame, saveGame, type Settings, type Stats as StatsData } from '../game/storage';
import { fold, loadAccepted } from '../game/words';
import { spellOut, type Texts } from '../i18n';
import { Sieve } from '../sieve/Sieve';
import { playNugget, playSand } from '../sound';
import { Board } from './Board';
import { Count } from './Count';
import { Keyboard } from './Keyboard';
import { Legend } from './Legend';
import { Stats } from './Stats';

const LETTER_TIME = 90; // keep in step with --letter-time in style.css
const SIFT_TIME = 1500;

type State = {
  game: Game;
  draft: string;
  message: string;
  /** Counts refused words, to replay the shake of the row. */
  refused: number;
  /** False for a game restored from storage: nothing to animate. */
  fresh: boolean;
  peeking: boolean;
};

type Action =
  | { type: 'letter'; letter: string }
  | { type: 'erase' }
  | { type: 'refuse'; message: string }
  | { type: 'wait'; message: string }
  | { type: 'play'; word: string; helped: boolean }
  | { type: 'peek' }
  | { type: 'start'; game: Game };

const begin = (game: Game): State => ({ game, draft: '', message: '', refused: 0, fresh: false, peeking: false });

function reduce(state: State, action: Action): State {
  const { game, draft } = state;
  if (action.type === 'start') return begin(action.game);
  if (status(game) !== 'playing') return state;
  switch (action.type) {
    case 'letter':
      return draft.length < game.length ? { ...state, draft: draft + action.letter, message: '' } : state;
    case 'erase':
      return { ...state, draft: draft.slice(0, -1), message: '' };
    case 'refuse':
      return { ...state, message: action.message, refused: state.refused + 1 };
    case 'wait':
      return { ...state, message: action.message };
    case 'peek':
      return { ...state, game: { ...game, helped: true }, peeking: true, message: '' };
    case 'play': {
      const helped = game.helped || action.helped;
      const next = { ...game, helped, guesses: [...game.guesses, action.word] };
      return { ...state, game: next, draft: '', message: '', refused: 0, fresh: true, peeking: false };
    }
  }
}

type Props = {
  settings: Settings;
  answers: Map<string, string>;
  stats: StatsData;
  onStats: (stats: StatsData) => void;
  t: Texts;
};

export function Round({ settings, answers, stats, onStats, t }: Props) {
  const { lang, length, sound } = settings;
  const words = useMemo(() => [...answers.keys()], [answers]);
  const [state, dispatch] = useReducer(reduce, null, () => begin(loadGame(lang, length, answers) ?? newGame(lang, length, words)));
  const { game, draft, message, fresh, peeking } = state;

  const result = status(game);
  const playing = result === 'playing';
  const steps = useMemo(() => trail(game, words), [game, words]);
  const left = steps.at(-1)!;
  const marks = useMemo(() => letterMarks(game.guesses, game.answer), [game]);
  const calm = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const revealTime = calm ? 0 : length * LETTER_TIME + 200;

  useEffect(() => saveGame(game), [game]);
  useEffect(() => {
    if (status(game) !== 'playing') onStats(recordGame(game));
  }, [game, onStats]);
  // The full dictionary is only needed at the first guess: it loads after the first display.
  useEffect(() => void loadAccepted(lang, length).catch(() => {}), [lang, length]);

  // The end panel waits for the last grains to fall.
  const [ended, setEnded] = useState(!playing);
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (playing) return setEnded(false);
    const timer = window.setTimeout(() => {
      setEnded(true);
      if (fresh) again.current?.focus();
    }, fresh && !calm ? revealTime + SIFT_TIME : 0);
    return () => window.clearTimeout(timer);
  }, [playing, fresh, calm, revealTime]);
  useEffect(() => {
    if (ended && fresh) again.current?.focus();
  }, [ended, fresh]);

  // The word being looked up. Typing, playing or leaving gives the lookup up.
  const pending = useRef('');
  useEffect(() => () => void (pending.current = ''), []);

  const play = useCallback((word: string, helped: boolean) => {
    pending.current = '';
    dispatch({ type: 'play', word, helped });
    if (!sound) return;
    const kept = left.filter((other) => score(word, game.answer).join() === score(word, other).join()).length;
    playSand(1 - kept / Math.max(left.length, 1), revealTime / 1000);
    if (word === game.answer) playNugget(revealTime / 1000 + 0.5);
  }, [sound, left, game.answer, revealTime]);

  const submit = useCallback(async () => {
    if (draft.length < length) return dispatch({ type: 'refuse', message: t.short(length) });
    if (game.guesses.includes(draft)) return dispatch({ type: 'refuse', message: t.repeated });
    if (!answers.has(draft)) {
      if (pending.current === draft) return;
      pending.current = draft;
      const slow = window.setTimeout(() => pending.current === draft && dispatch({ type: 'wait', message: t.loading }), 250);
      try {
        const accepted = await loadAccepted(lang, length);
        if (pending.current !== draft) return;
        pending.current = '';
        if (!accepted.has(draft)) return dispatch({ type: 'refuse', message: t.unknown(draft) });
      } catch {
        if (pending.current !== draft) return;
        pending.current = '';
        return dispatch({ type: 'refuse', message: t.offline });
      } finally {
        window.clearTimeout(slow);
      }
    }
    play(draft, false);
  }, [draft, length, game.guesses, answers, lang, play, t]);

  const press = useCallback((key: string) => {
    if (key === 'Enter') return void submit();
    pending.current = '';
    if (key === 'Backspace') dispatch({ type: 'erase' });
    else dispatch({ type: 'letter', letter: key });
  }, [submit]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
      if (event.key === 'Enter') {
        // Enter on a focused button belongs to that button.
        if (!event.repeat && playing && !(event.target as Element).closest?.('button, a')) press('Enter');
        return;
      }
      const key = event.key === 'Backspace' ? event.key : fold(event.key);
      if (key !== 'Backspace' && !/^[a-z]$/.test(key)) return;
      // Once typing starts, Enter must submit the word, not press the last button used.
      if (playing && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      press(key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [press, playing]);

  const lastGuess = game.guesses.at(-1);
  const spelling = answers.get(game.answer) ?? game.answer;
  const outcome = playing ? '' : ` ${result === 'won' ? t.won(game.guesses.length) : t.lost}. ${t.answer} ${spelling}.`;
  const spoken = lastGuess ? `${spellOut(t, lastGuess, score(lastGuess, game.answer))}. ${left.length} ${t.left(left.length)}.${outcome}` : '';
  const random = () => play(pick(left.filter((word) => !game.guesses.includes(word))), game.guesses.length > 0);

  return (
    <main className="round" style={{ '--n': length } as React.CSSProperties}>
      <Sieve gameId={game.id} steps={steps} spellings={answers} won={result === 'won'} revealTime={revealTime}>
        {peeking && (
          <ul className="peek">
            {left.map((word) => (
              <li key={word}><button type="button" onClick={() => play(word, true)}>{answers.get(word)?.split(' / ')[0]}</button></li>
            ))}
          </ul>
        )}
      </Sieve>

      <div className="count">
        <p>
          <Count value={left.length} lang={lang} delay={fresh ? revealTime : 0} /> {t.left(left.length)}
        </p>
        {steps.length > 1 && <p className="trail">{steps.slice(0, -1).map((step) => step.length.toLocaleString(lang)).join(' → ')} →</p>}
        {playing && game.guesses.length > 0 && !peeking && (
          <button type="button" className="help" onClick={left.length <= PEEK_AT ? () => dispatch({ type: 'peek' }) : random}>
            {left.length <= PEEK_AT ? t.peek : t.random}
            <small>{t.unranked}</small>
          </button>
        )}
      </div>

      <div className="play">
        <div className="table">
          <Board game={game} draft={draft} playing={playing} fresh={fresh} refused={state.refused} t={t} />
          {game.guesses.length === 0 && (
            <div className="intro">
              <p>{t.rules}</p>
              <Legend t={t} />
              <button type="button" className="primary" onClick={random}>{t.random}</button>
            </div>
          )}
        </div>

        {/* The key makes the same message heard again when it is repeated. */}
        <p className="message" role="alert"><span key={state.refused}>{message}</span></p>
        <p className="hidden" role="status">{spoken}</p>

        {ended && !playing ? (
          <section className="end">
            <div className="outcome">
              <p>{result === 'won' ? t.won(game.guesses.length) : t.lost}</p>
              <p className="answer"><span className="hidden">{t.answer} </span>{spelling}</p>
            </div>
            <div className="actions">
              <button ref={again} type="button" className="primary" onClick={() => dispatch({ type: 'start', game: newGame(lang, length, words, game.answer) })}>
                {t.again}
              </button>
              <a href={`https://${lang}.wiktionary.org/wiki/${encodeURIComponent(spelling.split(' / ')[0])}`} target="_blank" rel="noreferrer">{t.define}</a>
            </div>
            {game.helped ? <p className="note">{t.helped}</p> : <Stats stats={stats} t={t} />}
          </section>
        ) : (
          <Keyboard lang={lang} marks={marks} onKey={press} t={t} />
        )}
      </div>
    </main>
  );
}
