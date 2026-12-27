export type QuestionType = 'single' | 'multiple' | 'boolean';

export interface QuestionOption {
  id: string; // Original option label, e.g. 'A', 'B', 'C', 'D'
  text: string;
}

export interface Question {
  id: string;
  index: number; // 1-based original index
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  answers: string[]; // Array of original option IDs, e.g. ['A'] or ['A', 'C']
  explanation?: string;
}

export interface QuestionBank {
  id: string;
  name: string;
  sourceFile?: string;
  createdAt: number;
  questions: Question[];
}

export interface MistakeRecord {
  questionId: string;
  bankId: string;
  wrongCount: number;
  manualMarked: boolean;
  lastWrongAt: number;
}

export type PracticeMode = 'sequential' | 'shuffle' | 'mistakes' | 'mistakes-shuffle';

export interface UserSettings {
  autoNextOnCorrect: boolean;
  autoNextDelayMs: number;
  autoRemoveMistakeOnCorrect: boolean;
  alwaysShuffleOptions: boolean;
}

export interface BankProgress {
  sequentialIndex: number;
  answeredCount: number;
  correctCount: number;
}

export interface ShuffledQuestion {
  question: Question;
  /** Options in display order (shuffled or original), with displayLabel A/B/C/D... */
  displayOptions: Array<{
    displayLabel: string; // 'A', 'B', 'C', 'D'...
    originalId: string;   // Original option id for answer checking
    text: string;
  }>;
}
