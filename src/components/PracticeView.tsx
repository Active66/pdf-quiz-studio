import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Grid,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  MistakeRecord,
  PracticeMode,
  ShuffledQuestion,
  UserSettings,
} from '../types';
import { getTypeLabel, isAnswerCorrect, shuffleArray } from '../utils/quizHelpers';

interface PracticeViewProps {
  title: string;
  mode: PracticeMode;
  deck: ShuffledQuestion[];
  initialIndex?: number;
  mistakes: Record<string, MistakeRecord>;
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onRecordWrong: (questionId: string) => void;
  onRecordCorrect: (questionId: string) => void;
  onToggleMarkMistake: (questionId: string) => void;
  onProgressChange?: (index: number) => void;
  onRestart: () => void;
  onPracticeSessionMistakes: (questionIds: string[]) => void;
  onExit: () => void;
}

interface AnswerState {
  selectedOriginalIds: string[];
  submitted: boolean;
  isCorrect: boolean;
}

const MODE_LABELS: Record<PracticeMode, string> = {
  sequential: '顺序刷题',
  shuffle: '乱序刷题（题序 + 选项打乱）',
  mistakes: '错题顺序刷题',
  'mistakes-shuffle': '错题乱序刷题（题序 + 选项打乱）',
};

export const PracticeView: React.FC<PracticeViewProps> = ({
  title,
  mode,
  deck,
  initialIndex = 0,
  mistakes,
  settings,
  onUpdateSettings,
  onRecordWrong,
  onRecordCorrect,
  onToggleMarkMistake,
  onProgressChange,
  onRestart,
  onPracticeSessionMistakes,
  onExit,
}) => {
  const safeInitial = Math.min(Math.max(0, initialIndex), Math.max(0, deck.length - 1));
  const [localDeck, setLocalDeck] = useState<ShuffledQuestion[]>(deck);
  const [currentIndex, setCurrentIndex] = useState(safeInitial);
  const [answersMap, setAnswersMap] = useState<Record<string, AnswerState>>({});
  const [showSheet, setShowSheet] = useState(false);
  const [finished, setFinished] = useState(false);
  const [autoAdvancing, setAutoAdvancing] = useState(false);
  const autoNextTimerRef = useRef<number | null>(null);

  const handleToggleShuffleOptions = useCallback(
    (enabled: boolean) => {
      onUpdateSettings({ alwaysShuffleOptions: enabled });
      const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      setLocalDeck((prev) =>
        prev.map((item) => {
          // Keep already-submitted questions unchanged so review state stays consistent
          if (answersMap[item.question.id]?.submitted) return item;
          const shouldShuffle =
            (enabled || mode === 'shuffle' || mode === 'mistakes-shuffle') &&
            item.question.type !== 'boolean' &&
            item.question.options.length > 1;
          const opts = shouldShuffle
            ? shuffleArray(item.question.options)
            : [...item.question.options];
          return {
            ...item,
            displayOptions: opts.map((opt, idx) => ({
              displayLabel: labels[idx] ?? String(idx + 1),
              originalId: opt.id,
              text: opt.text,
            })),
          };
        })
      );
    },
    [answersMap, mode, onUpdateSettings]
  );

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    setAutoAdvancing(false);
  }, []);

  useEffect(() => {
    return () => clearAutoNextTimer();
  }, [clearAutoNextTimer]);

  useEffect(() => {
    if (mode === 'sequential') {
      onProgressChange?.(currentIndex);
    }
  }, [currentIndex, mode, onProgressChange]);

  const currentItem = localDeck[currentIndex];
  const currentQ = currentItem?.question;
  const currentState: AnswerState = currentQ
    ? answersMap[currentQ.id] ?? {
        selectedOriginalIds: [],
        submitted: false,
        isCorrect: false,
      }
    : { selectedOriginalIds: [], submitted: false, isCorrect: false };

  const isMarkedMistake = currentQ ? Boolean(mistakes[currentQ.id]) : false;
  const mistakeRecord = currentQ ? mistakes[currentQ.id] : undefined;

  const goToIndex = useCallback(
    (idx: number) => {
      clearAutoNextTimer();
      if (idx < 0) return;
      if (idx >= deck.length) {
        setFinished(true);
        return;
      }
      setCurrentIndex(idx);
    },
    [clearAutoNextTimer, deck.length]
  );

  const goNext = useCallback(() => {
    goToIndex(currentIndex + 1);
  }, [currentIndex, goToIndex]);

  const goPrev = useCallback(() => {
    if (currentIndex > 0) {
      goToIndex(currentIndex - 1);
    }
  }, [currentIndex, goToIndex]);

  const gradeSubmission = useCallback(
    (selectedIds: string[]) => {
      if (!currentQ || selectedIds.length === 0) return;

      const hasKnownAnswer = currentQ.answers.length > 0;
      const correct = hasKnownAnswer
        ? isAnswerCorrect(selectedIds, currentQ.answers)
        : false;

      setAnswersMap((prev) => ({
        ...prev,
        [currentQ.id]: {
          selectedOriginalIds: selectedIds,
          submitted: true,
          isCorrect: correct,
        },
      }));

      if (hasKnownAnswer) {
        if (correct) {
          onRecordCorrect(currentQ.id);
          if (settings.autoNextOnCorrect) {
            clearAutoNextTimer();
            setAutoAdvancing(true);
            autoNextTimerRef.current = window.setTimeout(() => {
              autoNextTimerRef.current = null;
              setAutoAdvancing(false);
              if (currentIndex + 1 < deck.length) {
                setCurrentIndex((prev) => prev + 1);
              } else {
                setFinished(true);
              }
            }, settings.autoNextDelayMs);
          }
        } else {
          onRecordWrong(currentQ.id);
        }
      }
    },
    [
      clearAutoNextTimer,
      currentIndex,
      currentQ,
      deck.length,
      onRecordCorrect,
      onRecordWrong,
      settings.autoNextDelayMs,
      settings.autoNextOnCorrect,
    ]
  );

  const handleOptionClick = useCallback(
    (originalId: string) => {
      if (!currentQ || currentState.submitted) return;

      if (currentQ.type === 'multiple') {
        const exists = currentState.selectedOriginalIds.includes(originalId);
        const nextSelected = exists
          ? currentState.selectedOriginalIds.filter((id) => id !== originalId)
          : [...currentState.selectedOriginalIds, originalId];

        setAnswersMap((prev) => ({
          ...prev,
          [currentQ.id]: {
            selectedOriginalIds: nextSelected,
            submitted: false,
            isCorrect: false,
          },
        }));
      } else {
        // Single choice or boolean: submit immediately
        gradeSubmission([originalId]);
      }
    },
    [currentQ, currentState.selectedOriginalIds, currentState.submitted, gradeSubmission]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (finished || !currentItem || !currentQ) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const key = e.key.toUpperCase();
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
        return;
      }
      if (key === 'M') {
        e.preventDefault();
        onToggleMarkMistake(currentQ.id);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (currentQ.type === 'multiple' && !currentState.submitted) {
          if (currentState.selectedOriginalIds.length > 0) {
            gradeSubmission(currentState.selectedOriginalIds);
          }
        } else if (currentState.submitted) {
          goNext();
        }
        return;
      }

      // Option shortcuts A-F or 1-6
      if (!currentState.submitted) {
        let optIdx = -1;
        if (key >= 'A' && key <= 'F') {
          optIdx = key.charCodeAt(0) - 'A'.charCodeAt(0);
        } else if (key >= '1' && key <= '6') {
          optIdx = parseInt(key, 10) - 1;
        }
        if (optIdx >= 0 && optIdx < currentItem.displayOptions.length) {
          e.preventDefault();
          handleOptionClick(currentItem.displayOptions[optIdx].originalId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentItem,
    currentQ,
    currentState.selectedOriginalIds,
    currentState.submitted,
    finished,
    goNext,
    goPrev,
    gradeSubmission,
    handleOptionClick,
    onToggleMarkMistake,
  ]);

  // Session stats
  const answeredEntries = Object.entries(answersMap).filter(([, st]) => st.submitted);
  const correctCount = answeredEntries.filter(([, st]) => st.isCorrect).length;
  const wrongIds = answeredEntries
    .filter(([, st]) => !st.isCorrect)
    .map(([id]) => id);
  const accuracy =
    answeredEntries.length > 0
      ? Math.round((correctCount / answeredEntries.length) * 100)
      : 0;

  if (deck.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-xl mx-auto">
        <p className="text-slate-600 mb-4">当前没有可刷的题目。</p>
        <button
          onClick={onExit}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
        >
          返回题库
        </button>
      </div>
    );
  }

  // Summary screen when finished
  if (finished) {
    return (
      <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-8 sm:p-10 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
          <Trophy className="w-8 h-8" />
        </div>

        <div>
          <h2 className="text-2xl font-bold text-slate-900">本轮刷题完成！</h2>
          <p className="text-sm text-slate-500 mt-1">
            {title} · {MODE_LABELS[mode]}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 py-2">
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
            <div className="text-2xl font-bold text-indigo-600">{accuracy}%</div>
            <div className="text-xs text-slate-500 mt-1">正确率</div>
          </div>
          <div className="bg-emerald-50/70 rounded-2xl p-4 border border-emerald-100">
            <div className="text-2xl font-bold text-emerald-600">{correctCount}</div>
            <div className="text-xs text-emerald-700 mt-1">答对题数</div>
          </div>
          <div className="bg-rose-50/70 rounded-2xl p-4 border border-rose-100">
            <div className="text-2xl font-bold text-rose-600">{wrongIds.length}</div>
            <div className="text-xs text-rose-700 mt-1">答错题数（已入错题库）</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {wrongIds.length > 0 && (
            <button
              onClick={() => onPracticeSessionMistakes(wrongIds)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 transition-colors cursor-pointer shadow-xs"
            >
              <Sparkles className="w-4 h-4" />
              立即重刷本轮错题 ({wrongIds.length})
            </button>
          )}
          <button
            onClick={() => {
              setAnswersMap({});
              setCurrentIndex(0);
              setFinished(false);
              onRestart();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
          >
            {mode === 'shuffle' || mode === 'mistakes-shuffle' ? (
              <Shuffle className="w-4 h-4" />
            ) : (
              <RotateCcw className="w-4 h-4" />
            )}
            {mode === 'shuffle' || mode === 'mistakes-shuffle' ? '重新打乱再来一轮' : '再来一轮'}
          </button>
          <button
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  const progressPercent = ((currentIndex + 1) / deck.length) * 100;
  const isShuffledMode = mode === 'shuffle' || mode === 'mistakes-shuffle';
  const isMistakeMode = mode === 'mistakes' || mode === 'mistakes-shuffle';

  // Map correct original IDs to their display labels (important when options are shuffled!)
  const correctDisplayLabels = currentItem.displayOptions
    .filter((opt) => currentQ.answers.includes(opt.originalId))
    .map((opt) => opt.displayLabel);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => {
                clearAutoNextTimer();
                onExit();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              返回
            </button>
            <div className="h-4 w-px bg-slate-200" />
            <span className="text-sm font-semibold text-slate-800 truncate max-w-[180px] sm:max-w-[260px]">
              {title}
            </span>
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                isMistakeMode
                  ? 'bg-rose-50 text-rose-700'
                  : isShuffledMode
                  ? 'bg-violet-50 text-violet-700'
                  : 'bg-indigo-50 text-indigo-700'
              }`}
            >
              {isShuffledMode && <Shuffle className="w-3 h-3" />}
              {MODE_LABELS[mode]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Always shuffle options toggle */}
            {!isShuffledMode && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 select-none cursor-pointer bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/80">
                <Shuffle
                  className={`w-3.5 h-3.5 ${
                    settings.alwaysShuffleOptions ? 'text-violet-600' : 'text-slate-400'
                  }`}
                />
                <span>选项打乱</span>
                <input
                  type="checkbox"
                  checked={settings.alwaysShuffleOptions}
                  onChange={(e) => handleToggleShuffleOptions(e.target.checked)}
                  className="accent-violet-600 w-3.5 h-3.5 cursor-pointer"
                />
              </label>
            )}

            {/* Auto-next toggle */}
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 select-none cursor-pointer bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/80">
              <Zap
                className={`w-3.5 h-3.5 ${
                  settings.autoNextOnCorrect ? 'text-amber-500' : 'text-slate-400'
                }`}
              />
              <span>选对自动下一题</span>
              <input
                type="checkbox"
                checked={settings.autoNextOnCorrect}
                onChange={(e) => onUpdateSettings({ autoNextOnCorrect: e.target.checked })}
                className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
              />
              {settings.autoNextOnCorrect && (
                <select
                  value={settings.autoNextDelayMs}
                  onChange={(e) =>
                    onUpdateSettings({ autoNextDelayMs: Number(e.target.value) })
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="ml-1 text-xs bg-white border border-slate-200 rounded-md px-1 py-0.5 text-slate-600 focus:outline-none"
                >
                  <option value={250}>0.25s</option>
                  <option value={450}>0.45s</option>
                  <option value={900}>0.9s</option>
                </select>
              )}
            </label>

            {isMistakeMode && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 select-none cursor-pointer bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/80">
                <span>答对移出错题</span>
                <input
                  type="checkbox"
                  checked={settings.autoRemoveMistakeOnCorrect}
                  onChange={(e) =>
                    onUpdateSettings({ autoRemoveMistakeOnCorrect: e.target.checked })
                  }
                  className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
                />
              </label>
            )}

            <button
              onClick={() => setShowSheet((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                showSheet
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              答题卡 ({currentIndex + 1}/{deck.length})
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-600 rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Collapsible Answer Sheet */}
      {showSheet && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-700">
              答题卡（已答 {answeredEntries.length} / {deck.length} · 正确 {correctCount} · 错误 {wrongIds.length}）
            </span>
            <button
              onClick={() => setShowSheet(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-8 sm:grid-cols-12 gap-2 max-h-48 overflow-y-auto p-0.5">
            {deck.map((item, idx) => {
              const st = answersMap[item.question.id];
              const isCur = idx === currentIndex;
              const isMist = Boolean(mistakes[item.question.id]);

              let btnStyle = 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100';
              if (st?.submitted) {
                btnStyle = st.isCorrect
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200';
              }

              return (
                <button
                  key={item.question.id}
                  onClick={() => goToIndex(idx)}
                  className={`relative h-9 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${btnStyle} ${
                    isCur ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
                  }`}
                >
                  {idx + 1}
                  {isMist && (
                    <span
                      title="在错题库中"
                      className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Question Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        {/* Question Meta */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
              {getTypeLabel(currentQ.type)}
            </span>
            <span className="text-sm font-semibold text-slate-500">
              第 {currentIndex + 1} / {deck.length} 题
            </span>
            {isShuffledMode ? (
              <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                原第 {currentQ.index} 题 · 选项已打乱
              </span>
            ) : settings.alwaysShuffleOptions ? (
              <span className="text-xs text-violet-600 bg-violet-50 px-2 py-0.5 rounded-md">
                选项已随机打乱
              </span>
            ) : null}
          </div>

          {/* Mark Mistake Button */}
          <button
            onClick={() => onToggleMarkMistake(currentQ.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
              isMarkedMistake
                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300 hover:text-rose-600'
            }`}
          >
            <Bookmark
              className={`w-3.5 h-3.5 ${isMarkedMistake ? 'fill-rose-500 text-rose-500' : ''}`}
            />
            {isMarkedMistake
              ? `已在错题库${mistakeRecord && mistakeRecord.wrongCount > 0 ? ` (错${mistakeRecord.wrongCount}次)` : ''}`
              : '标记加入错题库'}
          </button>
        </div>

        {/* Stem */}
        <div className="text-lg sm:text-xl font-medium text-slate-900 leading-relaxed">
          {currentQ.stem}
        </div>

        {/* Options */}
        <div className="space-y-3">
          {currentItem.displayOptions.map((opt) => {
            const isSelected = currentState.selectedOriginalIds.includes(opt.originalId);
            const isCorrectOpt = currentQ.answers.includes(opt.originalId);

            let cardStyle =
              'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/30 text-slate-800';
            let badgeStyle = 'bg-slate-100 text-slate-700';

            if (!currentState.submitted) {
              if (isSelected) {
                cardStyle = 'border-indigo-500 bg-indigo-50/70 text-indigo-950 shadow-xs';
                badgeStyle = 'bg-indigo-600 text-white';
              }
            } else {
              if (isCorrectOpt) {
                cardStyle = 'border-emerald-500 bg-emerald-50/80 text-emerald-950 font-medium';
                badgeStyle = 'bg-emerald-600 text-white';
              } else if (isSelected && !isCorrectOpt) {
                cardStyle = 'border-rose-400 bg-rose-50/80 text-rose-950';
                badgeStyle = 'bg-rose-600 text-white';
              } else {
                cardStyle = 'border-slate-100 bg-slate-50/50 text-slate-400';
                badgeStyle = 'bg-slate-100 text-slate-400';
              }
            }

            return (
              <button
                key={`${currentQ.id}-${opt.originalId}`}
                disabled={currentState.submitted}
                onClick={() => handleOptionClick(opt.originalId)}
                className={`w-full text-left px-4 py-3.5 rounded-2xl border-2 transition-all flex items-center gap-3.5 ${cardStyle} ${
                  currentState.submitted ? 'cursor-default' : 'cursor-pointer active:scale-[0.995]'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl text-sm font-bold flex items-center justify-center shrink-0 transition-colors ${badgeStyle}`}
                >
                  {opt.displayLabel}
                </span>
                <span className="flex-1 text-base leading-snug">{opt.text}</span>
                {currentState.submitted && isCorrectOpt && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                {currentState.submitted && isSelected && !isCorrectOpt && (
                  <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Multiple choice submit button */}
        {currentQ.type === 'multiple' && !currentState.submitted && (
          <div className="pt-1">
            <button
              disabled={currentState.selectedOriginalIds.length === 0}
              onClick={() => gradeSubmission(currentState.selectedOriginalIds)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              确认提交答案（已选 {currentState.selectedOriginalIds.length} 项）
            </button>
          </div>
        )}

        {/* Feedback Banner */}
        {currentState.submitted && (
          <div
            className={`rounded-2xl p-4 border space-y-2 ${
              currentQ.answers.length === 0
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : currentState.isCorrect
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-rose-50/80 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-sm">
                {currentQ.answers.length === 0 ? (
                  <span>本题暂无标准答案，请自行核对</span>
                ) : currentState.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>回答正确！</span>
                    {autoAdvancing && (
                      <span className="text-xs font-normal text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full animate-pulse">
                        即将自动进入下一题...
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-rose-600" />
                    <span>
                      回答错误，正确答案：
                      <strong className="ml-1 text-base">
                        {correctDisplayLabels.join('、')}
                      </strong>
                    </span>
                    <span className="text-xs font-normal bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                      已自动加入错题库
                    </span>
                  </>
                )}
              </div>
            </div>

            {currentQ.explanation && (
              <p className="text-sm opacity-90 leading-relaxed pt-1 border-t border-black/5">
                <span className="font-semibold">解析：</span>
                {currentQ.explanation}
              </p>
            )}
          </div>
        )}

        {/* Bottom Navigation */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            disabled={currentIndex === 0}
            onClick={goPrev}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            上一题
          </button>

          <span className="hidden md:inline text-xs text-slate-400">
            快捷键：A-D / 1-4 选择 · ←/→ 切题 · M 标记错题 · Enter 提交/下一题
          </span>

          <button
            onClick={goNext}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {currentIndex + 1 === deck.length ? '完成本轮' : '下一题'}
            {currentIndex + 1 === deck.length ? (
              <ArrowRight className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
