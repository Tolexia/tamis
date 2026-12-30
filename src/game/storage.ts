import { status, TRIES, type Game } from './game';
import { fold, LENGTHS, type Lang } from './words';

export type Settings = { lang: Lang; length: number; sound: boolean };
export type Stats = { wins: number[]; losses: number };

const PREFIX = 'tamis:';

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked: the game goes on without saving.
  }
}

export function loadSettings(language: string): Settings {
  const saved = read<Partial<Settings>>('settings');
  const lang = saved?.lang ?? (language.toLowerCase().startsWith('fr') ? 'fr' : 'en');
  return {
    lang: lang === 'fr' ? 'fr' : 'en',
    length: LENGTHS.includes(saved?.length ?? 0) ? saved!.length! : 6,
    sound: saved?.sound === true,
  };
}
export const saveSettings = (settings: Settings) => write('settings', settings);

const slot = (lang: Lang, length: number) => `game:${lang}-${length}`;

// The answer is only encoded so that it cannot be read at a glance.
export function saveGame(game: Game) {
  write(slot(game.lang, game.length), { ...game, counted: game.counted || isCounted(game), answer: btoa(game.answer) });
}

function isCounted(game: Game): boolean {
  const saved = read<Game>(slot(game.lang, game.length));
  return saved?.id === game.id && saved.counted === true;
}

/** The game in progress for this length, or null when none can be resumed. */
export function loadGame(lang: Lang, length: number, words: Map<string, string>): Game | null {
  const saved = read<Game>(slot(lang, length));
  if (!saved || typeof saved.answer !== 'string' || !Array.isArray(saved.guesses)) return null;
  try {
    const answer = atob(saved.answer);
    const valid = (word: unknown) => typeof word === 'string' && word.length === length && fold(word) === word;
    if (!words.has(answer) || !saved.guesses.every(valid) || saved.guesses.length > TRIES) return null;
    return { id: String(saved.id), lang, length, answer, guesses: saved.guesses, helped: saved.helped === true, counted: saved.counted === true };
  } catch {
    return null;
  }
}

const count = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : 0);

/** Reads the stats, starting from those of the first version of the game when there are any. */
export function loadStats(): Stats {
  const saved = read<Partial<Stats>>('stats');
  if (saved) {
    const wins = Array.from({ length: TRIES }, (_, i) => count(saved.wins?.[i]));
    return { wins, losses: count(saved.losses) };
  }
  let old: Record<string, unknown> = {};
  try {
    old = JSON.parse(localStorage.getItem('wordle-stats') ?? '{}') ?? {};
  } catch {
    // Unreadable old stats: start from zero.
  }
  const wins = Array.from({ length: TRIES }, (_, i) => count(old[i + 1]));
  return { wins, losses: count(old.loss) };
}

/**
 * Adds a finished game to the stats, once: the mark is stored with the game itself.
 * Works from what is stored, since another tab may have written in between.
 */
export function recordGame(game: Game): Stats {
  const stats = loadStats();
  const result = status(game);
  if (result === 'playing' || game.helped || game.counted || isCounted(game)) return stats;
  if (result === 'won') stats.wins[game.guesses.length - 1]++;
  else stats.losses++;
  write('stats', stats);
  saveGame({ ...game, counted: true });
  return stats;
}
