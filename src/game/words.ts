export type Lang = 'fr' | 'en';
export const LENGTHS = [4, 5, 6, 7, 8, 9, 10];

const files = import.meta.glob<string>('../words/*.txt', { query: '?url', import: 'default' });

/** Letters as typed on the grid: no accent, no ligature, no case. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Each line is a count of letters shared with the previous word, then the rest. */
export function decodeAccepted(text: string): string[] {
  let previous = '';
  return text
    .trim()
    .split('\n')
    .map((line) => (previous = previous.slice(0, Number(line[0])) + line.slice(1)));
}

/** Maps each drawable word to its real spelling: "cote" to "cote / côte / côté". */
export function decodeAnswers(text: string): Map<string, string> {
  return new Map(
    text
      .trim()
      .split('\n')
      .map((line) => [fold(line.split('/')[0]), line.replaceAll('/', ' / ')]),
  );
}

async function load(name: string): Promise<string> {
  const url = await files[`../words/${name}.txt`]();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.text();
}

const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  let found = cache.get(key) as Promise<T> | undefined;
  if (!found) {
    found = make();
    cache.set(key, found);
    // A failed download must not be remembered.
    found.catch(() => cache.delete(key));
  }
  return found;
}

export const loadAnswers = (lang: Lang, length: number) =>
  once(`${lang}-${length}.answers`, async () => decodeAnswers(await load(`${lang}-${length}.answers`)));

export const loadAccepted = (lang: Lang, length: number) =>
  once(`${lang}-${length}.accepted`, async () => new Set(decodeAccepted(await load(`${lang}-${length}.accepted`))));
