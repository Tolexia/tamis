export type Mark = 'placed' | 'misplaced' | 'absent';

/** Marks a guess. A repeated letter is marked only as often as the answer holds it. */
export function score(guess: string, answer: string): Mark[] {
  const marks: Mark[] = Array(guess.length).fill('absent');
  const left = new Map<string, number>();
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) marks[i] = 'placed';
    else left.set(answer[i], (left.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    const count = left.get(guess[i]) ?? 0;
    if (marks[i] === 'absent' && count > 0) {
      marks[i] = 'misplaced';
      left.set(guess[i], count - 1);
    }
  }
  return marks;
}

/** Could `word` be the answer, given how `guess` was marked? */
export function fits(word: string, guess: string, marks: Mark[]): boolean {
  return score(guess, word).every((mark, i) => mark === marks[i]);
}

/** Words that could still be the answer once `guess` has been marked. */
export function sift(words: string[], guess: string, answer: string): string[] {
  const marks = score(guess, answer);
  return words.filter((word) => fits(word, guess, marks));
}

/** Best mark known for each letter, for the keyboard. */
export function letterMarks(guesses: string[], answer: string): Map<string, Mark> {
  const rank: Record<Mark, number> = { absent: 0, misplaced: 1, placed: 2 };
  const known = new Map<string, Mark>();
  for (const guess of guesses) {
    score(guess, answer).forEach((mark, i) => {
      const before = known.get(guess[i]);
      if (!before || rank[mark] > rank[before]) known.set(guess[i], mark);
    });
  }
  return known;
}
