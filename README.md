# Tamis

*Tamis* is French for "sieve". It is a word game where **every possible word is a grain of sand**. You have five guesses to find the hidden word. Each guess shakes the sieve, and every word it rules out falls through. The last grain is the nugget.

Play it: https://tolexia.github.io/react-wordle/

![A game in progress: grains fall through the sieve after a guess](./public/preview.png)

- Words of 4 to 10 letters, in French or English, as many games as you like.
- On a computer, fallen grains pile up under the sieve: point at one to read its word.
- One game is kept per length and language, and survives a reload.
- Stuck? The sieve can play for you, or open once 8 words or fewer are left. A game played with help stays out of your stats.
- Letters are marked by shape as well as tone: a solid square is in the right place, a ringed circle is in the wrong place, a hole is absent.
- Works with a physical keyboard, by touch and with a screen reader, and respects reduced motion.

## How it works

| Folder | Role |
|---|---|
| `src/game` | Rules, storage and word loading. No React, no DOM. |
| `src/sieve` | The sieve. `sand.ts` is the grain physics, without any rendering; `scene.ts` draws it with three.js. Loaded after the first display, and stopped when everything is at rest. |
| `src/ui` | React components. `Round.tsx` holds one game in a reducer. |
| `src/words` | Word lists, one file per language and length, fetched on demand. |
| `scripts/build_words.py` | Rebuilds the lists from their sources. |

The remaining words are not an estimate: after each guess, the game keeps the words that would have been marked the same way.

## Commands

```bash
npm install
npm run dev      # development server
npm test         # rules, word lists and interface
npm run build    # type check, then production build in dist/
npm run words    # rebuild the word lists (downloads about 39 MB)
npm run deploy   # build and publish to the gh-pages branch
```

## Credits

| What | Source | Licence |
|---|---|---|
| French words to find | [Lexique 3.83](http://www.lexique.org/), Boris New and Christophe Pallier | CC BY-SA 4.0 |
| French words accepted | [Grammalecte 7.7](https://grammalecte.net/), Olivier R. | MPL 2.0 |
| English words | [SCOWL 2020.12.07](http://wordlist.aspell.net/), Kevin Atkinson | permissive, see notice |
| 3D rendering | [three.js](https://threejs.org/) | MIT |
| Typeface | [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), Mathieu Triay | OFL 1.1 |

The lists derived from these sources keep the licence of their source. Full notices are in [`public/licences.txt`](./public/licences.txt).
