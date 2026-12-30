import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { newGame, status, trail, TRIES, type Game } from './game';
import { letterMarks, score, sift, type Mark } from './score';
import { loadGame, loadSettings, loadStats, recordGame, saveGame } from './storage';
import { decodeAccepted, decodeAnswers, fold, LENGTHS } from './words';

const short: Record<Mark, string> = { placed: 'P', misplaced: 'm', absent: '.' };
const marks = (guess: string, answer: string) => score(guess, answer).map((m) => short[m]).join('');
const game = (answer: string, guesses: string[] = [], id = 'g1'): Game => ({
  id, lang: 'fr', length: answer.length, answer, guesses, helped: false,
});

describe('score', () => {
  it.each([
    ['lettre', 'lettre', 'PPPPPP'],
    ['tester', 'lettre', 'mP.Pmm'],
    ['eeeee', 'verre', '.P..P'],
    ['elles', 'belle', 'mmPm.'],
    ['serre', 'terre', '.PPPP'],
    ['arbre', 'barre', 'mmmPP'],
    ['allee', 'balle', 'mmP.P'],
    ['chat', 'lune', '....'],
  ])('%s against %s', (guess, answer, expected) => {
    expect(marks(guess, answer)).toBe(expected);
  });

  it('keeps the best mark of each letter for the keyboard', () => {
    const known = letterMarks(['tester', 'lettre'], 'lettre');
    expect(known.get('t')).toBe('placed');
    expect(known.get('s')).toBe('absent');
  });
});

describe('sift', () => {
  const words = ['chat', 'char', 'chef', 'lune', 'chut'];
  it('keeps the answer and drops the impossible words', () => {
    expect(sift(words, 'char', 'chat')).toEqual(['chat']);
    expect(sift(words, 'lune', 'chat')).toEqual(['chat', 'char']);
  });
  it('accepts a guess that is not in the sieve', () => {
    expect(sift(words, 'thym', 'chat')).toEqual(['chat', 'chut']);
  });
});

describe('game', () => {
  it('is won on the last try and lost after it', () => {
    const wrong = Array(TRIES - 1).fill('lune');
    expect(status(game('chat', wrong))).toBe('playing');
    expect(status(game('chat', [...wrong, 'chat']))).toBe('won');
    expect(status(game('chat', [...wrong, 'lune']))).toBe('lost');
  });
  it('never draws the same word twice in a row', () => {
    for (let i = 0; i < 20; i++) expect(newGame('fr', 4, ['chat', 'lune'], 'chat').answer).toBe('lune');
  });
  it('records how the sieve empties', () => {
    const steps = trail(game('chat', ['lune', 'char']), ['chat', 'char', 'lune']);
    expect(steps.map((s) => s.length)).toEqual([3, 2, 1]);
  });
});

describe('storage', () => {
  beforeEach(() => localStorage.clear());

  it('imports the stats of the first version, and leaves them in place', () => {
    localStorage.setItem('wordle-stats', '{"2":3,"5":1,"loss":4}');
    const stats = recordGame(game('chat', ['chat']));
    expect(stats).toEqual({ wins: [1, 3, 0, 0, 1], losses: 4 });
    expect(loadStats()).toEqual(stats);
    expect(localStorage.getItem('wordle-stats')).toBe('{"2":3,"5":1,"loss":4}');
  });
  it.each(['null', '{', '{"1":"x","loss":-2}'])('survives unreadable old stats: %s', (old) => {
    localStorage.setItem('wordle-stats', old);
    expect(loadStats()).toMatchObject({ wins: [0, 0, 0, 0, 0], losses: 0 });
  });
  it('counts each game once, whatever was finished in between', () => {
    const short = game('chat', ['chat'], 'g1');
    const long = game('riviere', ['riviere'], 'g2');
    for (const played of [short, long, short, long]) {
      saveGame(played);
      recordGame(played);
    }
    expect(loadStats().wins[0]).toBe(2);
    expect(recordGame({ ...game('chien', ['chien'], 'g3'), helped: true }).wins[0]).toBe(2);
  });
  it('resumes a saved game and refuses a damaged one', () => {
    const words = new Map([['chat', 'chat']]);
    saveGame(game('chat', ['lune']));
    expect(localStorage.getItem('tamis:game:fr-4')).not.toContain('chat');
    expect(loadGame('fr', 4, words)).toEqual({ ...game('chat', ['lune']), counted: false });
    expect(loadGame('fr', 4, new Map())).toBeNull();
    localStorage.setItem('tamis:game:fr-4', '{"answer":"%%","guesses":[3]}');
    expect(loadGame('fr', 4, words)).toBeNull();
  });
  it('picks the language of the browser', () => {
    expect(loadSettings('fr-CA')).toEqual({ lang: 'fr', length: 6, sound: false });
    expect(loadSettings('de').lang).toBe('en');
  });
});

describe('word lists', () => {
  const file = (name: string) => readFileSync(`src/words/${name}.txt`, 'utf8');

  it('folds accents, ligatures and case', () => {
    expect(fold('Œuvré')).toBe('oeuvre');
  });

  it.each(['fr', 'en'] as const)('%s: every answer is playable, accepted and clean', (lang) => {
    const banned = new Set(readFileSync(`scripts/excluded-${lang}.txt`, 'utf8').split('\n'));
    for (const n of LENGTHS) {
      const answers = [...decodeAnswers(file(`${lang}-${n}.answers`)).keys()];
      const accepted = new Set(decodeAccepted(file(`${lang}-${n}.accepted`)));
      expect(answers.length).toBeGreaterThan(400);
      expect(new Set(answers).size).toBe(answers.length);
      expect(answers.filter((w) => !/^[a-z]+$/.test(w) || w.length !== n)).toEqual([]);
      expect(answers.filter((w) => !accepted.has(w))).toEqual([]);
      expect(answers.filter((w) => banned.has(w))).toEqual([]);
      expect([...accepted].filter((w) => w.length !== n)).toEqual([]);
    }
  });

  it('accepts the common words the first version refused', () => {
    const accepted = new Set(decodeAccepted(file('fr-4.accepted')));
    for (const word of ['mots', 'beau', 'avez']) expect(accepted.has(word)).toBe(true);
  });
});
