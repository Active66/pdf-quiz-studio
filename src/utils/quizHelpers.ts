import { Question, ShuffledQuestion } from '../types';

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Build a practice deck.
 * - shuffleQuestions: shuffles the order of questions
 * - shuffleOptions: shuffles the order of options for each non-boolean question (reassigns A/B/C/D...)
 */
export function buildPracticeDeck(
  questions: Question[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean = shuffleQuestions
): ShuffledQuestion[] {
  const orderedQuestions = shuffleQuestions ? shuffleArray(questions) : [...questions];

  return orderedQuestions.map((q) => {
    const shouldShuffleOptions = shuffleOptions && q.type !== 'boolean' && q.options.length > 1;
    const opts = shouldShuffleOptions ? shuffleArray(q.options) : [...q.options];

    return {
      question: q,
      displayOptions: opts.map((opt, idx) => ({
        displayLabel: LABELS[idx] ?? String(idx + 1),
        originalId: opt.id,
        text: opt.text,
      })),
    };
  });
}

/**
 * Check if selected original option IDs match the question's correct answers exactly.
 */
export function isAnswerCorrect(selectedOriginalIds: string[], correctAnswers: string[]): boolean {
  if (correctAnswers.length === 0) return false;
  if (selectedOriginalIds.length !== correctAnswers.length) return false;
  const a = [...selectedOriginalIds].sort();
  const b = [...correctAnswers].sort();
  return a.every((val, idx) => val === b[idx]);
}

export function getTypeLabel(type: Question['type']): string {
  switch (type) {
    case 'single':
      return '单选题';
    case 'multiple':
      return '多选题';
    case 'boolean':
      return '判断题';
  }
}
