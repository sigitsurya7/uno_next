import type { RandomFn } from '../cards/deck';
import type { LocalText, QuizQuestion } from '../types';
import { makeMathItem, mathOptions } from './math';
import { TRIVIA } from './trivia';

const asText = (v: string | LocalText): LocalText => (typeof v === 'string' ? { id: v, en: v } : v);

/** One quiz question: math (mixed operations) or Nusantara trivia, 4 options. */
export function makeQuestion(difficulty: 1 | 2 | 3, rand: RandomFn, avoid: readonly string[] = []): QuizQuestion {
  if (rand() < 0.5) {
    const item = makeMathItem(difficulty, rand);
    const { options, answer } = mathOptions(item, rand);
    return {
      id: `math_${item.expr}`,
      kind: 'math',
      prompt: { id: `${item.expr} = ?`, en: `${item.expr} = ?` },
      options: options.map(n => ({ id: String(n), en: String(n) })),
      answer
    };
  }
  const pool = TRIVIA.filter(t => !avoid.includes(`trivia_${t.id}`));
  const entry = (pool.length ? pool : TRIVIA)[Math.floor(rand() * (pool.length ? pool.length : TRIVIA.length))];
  const options = [asText(entry.a), ...entry.wrong.map(asText)];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  const right = asText(entry.a);
  return {
    id: `trivia_${entry.id}`,
    kind: 'trivia',
    prompt: entry.q,
    options,
    answer: options.findIndex(o => o.id === right.id && o.en === right.en)
  };
}
