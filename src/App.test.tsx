import { readFileSync } from 'node:fs';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const start = (answer: string, guesses: string[] = [], lang = 'fr') => {
  localStorage.setItem('tamis:settings', JSON.stringify({ lang, length: answer.length }));
  localStorage.setItem(`tamis:game:${lang}-${answer.length}`, JSON.stringify({ id: 'test', answer: btoa(answer), guesses, helped: false }));
};
const stats = () => JSON.parse(localStorage.getItem('tamis:stats') ?? 'null');
const open = async () => {
  render(<App />);
  await screen.findByRole('group', { name: /Clavier|Keyboard/ });
};
const type = async (word: string) => userEvent.keyboard(`${word}{Enter}`);

beforeEach(() => {
  localStorage.clear();
  // The lists are read from disk; the canvas and reduced motion are not in jsdom.
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(url.replace(/^\/?/, './').replace(/^\.\/.*?src\//, 'src/').split('?')[0], 'utf8')));
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('playing', () => {
  it('wins from the physical keyboard, accents included, and counts the game once', async () => {
    start('etage');
    await open();
    await type('table');
    expect(await screen.findByText(/Essai 1: T mal placée, A mal placée, B absente/)).toBeTruthy();
    await type('étage');
    await screen.findByText('Trouvé en 2 essais');
    expect(screen.getByRole('link', { name: 'Définition' }).getAttribute('href')).toContain(encodeURIComponent('étage'));
    expect(stats()).toMatchObject({ wins: [0, 1, 0, 0, 0], losses: 0 });
    cleanup();
    render(<App />);
    await screen.findByText('Trouvé en 2 essais');
    expect(stats()).toMatchObject({ wins: [0, 1, 0, 0, 0] });
  });

  it('loses on the fifth try, shows the word, and starts again', async () => {
    start('chat', ['lune', 'robe', 'pile', 'vert']);
    await open();
    await type('mots');
    await screen.findByText('Le mot est resté dans le tamis');
    expect(stats()).toMatchObject({ losses: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Nouvelle partie' }));
    await screen.findByText(/Trouvez le mot caché/);
  });

  it('says why a word is refused and keeps it on the row', async () => {
    start('chat', ['lune']);
    await open();
    await type('cha');
    expect(screen.getByRole('alert').textContent).toBe('Il faut 4 lettres.');
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}');
    await type('xqkw');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('XQKW'));
    expect(screen.getByText('Essai 2: XQKW')).toBeTruthy();
  });

  it('plays from the on-screen keyboard and ignores shortcuts', async () => {
    start('chat', ['lune']);
    await open();
    for (const key of ['C', 'H', 'A', 'T']) await userEvent.click(screen.getByRole('button', { name: key }));
    await userEvent.keyboard('{Control>}r{/Control}');
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await screen.findByText('Trouvé en 2 essais');
  });
});

describe('races and focus', () => {
  /** Holds back the accepted words until `release` is called. */
  const slowDictionary = () => {
    const real = globalThis.fetch;
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('accepted')) await gate;
      return real(url);
    });
    return () => act(async () => { release(); await new Promise((r) => setTimeout(r, 60)); });
  };

  it('plays a word once when Enter is pressed twice during a lookup', async () => {
    start('serpent', [], 'en');
    const release = slowDictionary();
    await open();
    await userEvent.keyboard('walking{Enter}{Enter}');
    await release();
    expect(JSON.parse(localStorage.getItem('tamis:game:en-7')!).guesses).toEqual(['walking']);
  });

  it('drops the lookup of a word that was changed meanwhile', async () => {
    // Not the length used above: a list is only fetched once.
    start('different', [], 'en');
    const release = slowDictionary();
    await open();
    await userEvent.keyboard('mountains{Enter}{Backspace}');
    await release();
    expect(JSON.parse(localStorage.getItem('tamis:game:en-9')!).guesses).toEqual([]);
    expect(screen.getByText('Guess 1: MOUNTAIN')).toBeTruthy();
  });

  it('submits with Enter after a button was used', async () => {
    start('chat', ['lune']);
    await open();
    const sound = screen.getByRole('button', { name: 'Activer le son' });
    sound.focus();
    await type('chat');
    await screen.findByText('Trouvé en 2 essais');
    expect(screen.getByRole('button', { name: 'Activer le son' })).toBeTruthy();
  });
});

describe('help', () => {
  it('gives the first shake for free', async () => {
    start('riviere');
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Secouer au hasard' }));
    expect(JSON.parse(localStorage.getItem('tamis:game:fr-7')!)).toMatchObject({ helped: false });
  });

  it('leaves a game out of the stats once the sieve was opened', async () => {
    start('riviere', ['tambour', 'chemise']);
    await open();
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir le tamis/ }));
    await userEvent.click(screen.getByRole('button', { name: 'rivière' }));
    await screen.findByText(/Partie aidée/);
    expect(stats()).toBeNull();
  });
});

describe('settings', () => {
  it('keeps one game per length', async () => {
    start('chat', ['lune']);
    await open();
    await userEvent.click(screen.getByRole('radio', { name: '7 lettres' }));
    await screen.findByText(/Trouvez le mot caché/);
    await userEvent.click(screen.getByRole('radio', { name: '4 lettres' }));
    await screen.findByText(/Essai 1: L absente/);
  });

  it('switches the words, the interface and the page language', async () => {
    start('chat');
    await open();
    await userEvent.click(screen.getByRole('button', { name: /Play in English/ }));
    await screen.findByText(/Find the hidden word/);
    expect(document.documentElement.lang).toBe('en');
  });

  it('offers to try again when the words cannot be loaded', async () => {
    const real = globalThis.fetch;
    localStorage.setItem('tamis:settings', JSON.stringify({ lang: 'fr', length: 9 }));
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    render(<App />);
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    vi.stubGlobal('fetch', real);
    await act(() => userEvent.click(retry));
    await screen.findByText(/Trouvez le mot caché/);
  });
});
