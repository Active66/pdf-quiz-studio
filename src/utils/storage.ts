import { BankProgress, MistakeRecord, QuestionBank, UserSettings } from '../types';

const KEYS = {
  BANKS: 'pdf_quiz_banks_v1',
  MISTAKES: 'pdf_quiz_mistakes_v1',
  SETTINGS: 'pdf_quiz_settings_v1',
  PROGRESS: 'pdf_quiz_progress_v1',
};

export const DEFAULT_SETTINGS: UserSettings = {
  autoNextOnCorrect: true,
  autoNextDelayMs: 450,
  autoRemoveMistakeOnCorrect: false,
  alwaysShuffleOptions: true,
};

export function loadBanks(): QuestionBank[] {
  try {
    const raw = localStorage.getItem(KEYS.BANKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBanks(banks: QuestionBank[]): void {
  localStorage.setItem(KEYS.BANKS, JSON.stringify(banks));
}

export function loadMistakes(): Record<string, MistakeRecord> {
  try {
    const raw = localStorage.getItem(KEYS.MISTAKES);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export function saveMistakes(mistakes: Record<string, MistakeRecord>): void {
  localStorage.setItem(KEYS.MISTAKES, JSON.stringify(mistakes));
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadProgressMap(): Record<string, BankProgress> {
  try {
    const raw = localStorage.getItem(KEYS.PROGRESS);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export function saveProgressMap(map: Record<string, BankProgress>): void {
  localStorage.setItem(KEYS.PROGRESS, JSON.stringify(map));
}
