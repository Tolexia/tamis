import { sift } from './score';
import type { Lang } from './words';

export const TRIES = 5;
/** The sieve can be opened once this few words are left. */
export const PEEK_AT = 8;

export type Game = {
  id: string;
  lang: Lang;
  length: number;
  answer: string;
  guesses: string[];
  /** The sieve played or showed words: the game does not count in the stats. */
  helped: boolean;
  /** Already added to the stats. */
  counted?: boolean;
};

export type Status = 'playing' | 'won' | 'lost';

export function status(game: Game): Status {
  if (game.guesses.at(-1) === game.answer) return 'won';
  return game.guesses.length >= TRIES ? 'lost' : 'playing';
}

export function pick<T>(list: T[], random = Math.random): T {
  return list[Math.floor(random() * list.length)];
}

export function newGame(lang: Lang, length: number, words: string[], previous?: string, random = Math.random): Game {
  const answer = pick(words.filter((word) => word !== previous), random);
  const id = `${Date.now().toString(36)}-${Math.floor(random() * 1e9).toString(36)}`;
  return { id, lang, length, answer, guesses: [], helped: false };
}

/** Words left in the sieve at the start, then after each guess. */
export function trail(game: Game, words: string[]): string[][] {
  const steps = [words];
  for (const guess of game.guesses) steps.push(sift(steps.at(-1)!, guess, game.answer));
  return steps;
}
