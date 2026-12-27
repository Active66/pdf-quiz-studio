import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  FileUp,
  Flame,
  GraduationCap,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  BankProgress,
  MistakeRecord,
  PracticeMode,
  Question,
  QuestionBank,
  ShuffledQuestion,
  UserSettings,
} from './types';
import {
  loadBanks,
  loadMistakes,
  loadProgressMap,
  loadSettings,
  saveBanks,
  saveMistakes,
  saveProgressMap,
  saveSettings,
} from './utils/storage';
import { createDemoBank } from './data/demoBank';
import modernHistoryBankData from './data/modernHistoryBank.json';
import maoGaiBankData from './data/maoGaiBank.json';
import { buildPracticeDeck } from './utils/quizHelpers';
import { PdfImportModal } from './components/PdfImportModal';
import { PracticeView } from './components/PracticeView';
import { MistakeBankView } from './components/MistakeBankView';

const BUILTIN_BANKS: QuestionBank[] = [
  maoGaiBankData as QuestionBank,
  modernHistoryBankData as QuestionBank,
];

type ActiveTab = 'banks' | 'mistakes';
type TypeFilter = 'all' | 'single' | 'multiple';

interface PracticeSession {
  title: string;
  bankId?: string;
  mode: PracticeMode;
  deck: ShuffledQuestion[];
  sourceQuestions: Question[];
  initialIndex: number;
  sessionKey: number;
}

export function App() {
  const [banks, setBanks] = useState<QuestionBank[]>(() => {
    const saved = loadBanks();
    if (saved.length === 0) {
      const initial = [...BUILTIN_BANKS, createDemoBank()];
      saveBanks(initial);
      return initial;
    }
    const existingIds = new Set(saved.map((b) => b.id));
    const missingBuiltins = BUILTIN_BANKS.filter((b) => !existingIds.has(b.id));
    if (missingBuiltins.length > 0) {
      const merged = [...missingBuiltins, ...saved];
      saveBanks(merged);
      return merged;
    }
    return saved;
  });

  const [bankFilterMap, setBankFilterMap] = useState<Record<string, TypeFilter>>({});

  const [mistakes, setMistakes] = useState<Record<string, MistakeRecord>>(() => loadMistakes());
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [progressMap, setProgressMap] = useState<Record<string, BankProgress>>(() =>
    loadProgressMap()
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('banks');
  const [showImportModal, setShowImportModal] = useState(false);
  const [session, setSession] = useState<PracticeSession | null>(null);

  useEffect(() => {
    saveBanks(banks);
  }, [banks]);

  useEffect(() => {
    saveMistakes(mistakes);
  }, [mistakes]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveProgressMap(progressMap);
  }, [progressMap]);

  // Build questionId -> bankId lookup
  const questionBankMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const bank of banks) {
      for (const q of bank.questions) {
        map.set(q.id, bank.id);
      }
    }
    return map;
  }, [banks]);

  const totalMistakeCount = useMemo(() => {
    let count = 0;
    for (const qId of Object.keys(mistakes)) {
      if (questionBankMap.has(qId)) count++;
    }
    return count;
  }, [mistakes, questionBankMap]);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleImportBank = useCallback((newBank: QuestionBank) => {
    setBanks((prev) => [newBank, ...prev]);
    setShowImportModal(false);
    setActiveTab('banks');
  }, []);

  const handleDeleteBank = useCallback((bankId: string) => {
    if (!window.confirm('确定删除该题库及其关联的错题记录吗？')) return;
    setBanks((prev) => prev.filter((b) => b.id !== bankId));
    setMistakes((prev) => {
      const next = { ...prev };
      for (const [qId, rec] of Object.entries(next)) {
        if (rec.bankId === bankId) delete next[qId];
      }
      return next;
    });
    setProgressMap((prev) => {
      const next = { ...prev };
      delete next[bankId];
      return next;
    });
  }, []);

  const handleExportBankJson = useCallback((bank: QuestionBank) => {
    const blob = new Blob([JSON.stringify(bank, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bank.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleLoadDemoBank = useCallback(() => {
    const demo = createDemoBank();
    setBanks((prev) => {
      if (prev.some((b) => b.id === demo.id)) return prev;
      return [demo, ...prev];
    });
  }, []);

  const handleRecordWrong = useCallback(
    (questionId: string) => {
      const bankId = questionBankMap.get(questionId) ?? '';
      setMistakes((prev) => {
        const existing = prev[questionId];
        return {
          ...prev,
          [questionId]: {
            questionId,
            bankId,
            wrongCount: (existing?.wrongCount ?? 0) + 1,
            manualMarked: existing?.manualMarked ?? false,
            lastWrongAt: Date.now(),
          },
        };
      });
    },
    [questionBankMap]
  );

  const handleRecordCorrect = useCallback(
    (questionId: string) => {
      if (
        settings.autoRemoveMistakeOnCorrect &&
        session &&
        (session.mode === 'mistakes' || session.mode === 'mistakes-shuffle')
      ) {
        setMistakes((prev) => {
          if (!prev[questionId]) return prev;
          const next = { ...prev };
          delete next[questionId];
          return next;
        });
      }
    },
    [session, settings.autoRemoveMistakeOnCorrect]
  );

  const handleToggleMarkMistake = useCallback(
    (questionId: string) => {
      const bankId = questionBankMap.get(questionId) ?? '';
      setMistakes((prev) => {
        const next = { ...prev };
        if (next[questionId]) {
          delete next[questionId];
        } else {
          next[questionId] = {
            questionId,
            bankId,
            wrongCount: 0,
            manualMarked: true,
            lastWrongAt: Date.now(),
          };
        }
        return next;
      });
    },
    [questionBankMap]
  );

  const handleRemoveMistake = useCallback((questionId: string) => {
    setMistakes((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  }, []);

  const handleClearMistakes = useCallback((bankId: string | 'all') => {
    setMistakes((prev) => {
      if (bankId === 'all') return {};
      const next = { ...prev };
      for (const [qId, rec] of Object.entries(next)) {
        if (rec.bankId === bankId) delete next[qId];
      }
      return next;
    });
  }, []);

  const startPractice = useCallback(
    (bank: QuestionBank, mode: 'sequential' | 'shuffle', resetProgress = false) => {
      const typeFilter = bankFilterMap[bank.id] ?? 'all';
      const filteredQuestions =
        typeFilter === 'all'
          ? bank.questions
          : bank.questions.filter((q) => q.type === typeFilter);

      if (filteredQuestions.length === 0) return;
      const shuffleQuestions = mode === 'shuffle';
      const shuffleOptions = shuffleQuestions || settings.alwaysShuffleOptions;
      const deck = buildPracticeDeck(filteredQuestions, shuffleQuestions, shuffleOptions);
      const savedIdx =
        mode === 'sequential' && typeFilter === 'all' && !resetProgress
          ? progressMap[bank.id]?.sequentialIndex ?? 0
          : 0;

      const filterSuffix =
        typeFilter === 'single' ? ' · 仅单选' : typeFilter === 'multiple' ? ' · 仅多选' : '';

      setSession({
        title: `${bank.name}${filterSuffix}`,
        bankId: typeFilter === 'all' ? bank.id : undefined,
        mode,
        deck,
        sourceQuestions: filteredQuestions,
        initialIndex: savedIdx,
        sessionKey: Date.now(),
      });
    },
    [bankFilterMap, progressMap, settings.alwaysShuffleOptions]
  );

  const startMistakePractice = useCallback(
    (bankId: string | 'all', shuffleBoth: boolean) => {
      const list: Question[] = [];
      let title = '全部错题';

      for (const bank of banks) {
        if (bankId !== 'all' && bank.id !== bankId) continue;
        if (bankId !== 'all') title = `${bank.name} · 错题`;
        for (const q of bank.questions) {
          if (mistakes[q.id]) list.push(q);
        }
      }

      if (list.length === 0) return;
      const shuffleOptions = shuffleBoth || settings.alwaysShuffleOptions;
      const deck = buildPracticeDeck(list, shuffleBoth, shuffleOptions);

      setSession({
        title,
        bankId: bankId === 'all' ? undefined : bankId,
        mode: shuffleBoth ? 'mistakes-shuffle' : 'mistakes',
        deck,
        sourceQuestions: list,
        initialIndex: 0,
        sessionKey: Date.now(),
      });
    },
    [banks, mistakes, settings.alwaysShuffleOptions]
  );

  const handleProgressChange = useCallback(
    (index: number) => {
      if (!session?.bankId || session.mode !== 'sequential') return;
      setProgressMap((prev) => ({
        ...prev,
        [session.bankId!]: {
          sequentialIndex: index,
          answeredCount: Math.max(prev[session.bankId!]?.answeredCount ?? 0, index),
          correctCount: prev[session.bankId!]?.correctCount ?? 0,
        },
      }));
    },
    [session]
  );

  const handleRestartSession = useCallback(() => {
    if (!session) return;
    const shuffleQuestions = session.mode === 'shuffle' || session.mode === 'mistakes-shuffle';
    const shuffleOptions = shuffleQuestions || settings.alwaysShuffleOptions;
    const deck = buildPracticeDeck(session.sourceQuestions, shuffleQuestions, shuffleOptions);
    setSession({
      ...session,
      deck,
      initialIndex: 0,
      sessionKey: Date.now(),
    });
  }, [session, settings.alwaysShuffleOptions]);

  const handlePracticeSessionMistakes = useCallback(
    (wrongIds: string[]) => {
      if (!session) return;
      const wrongSet = new Set(wrongIds);
      const wrongQuestions = session.sourceQuestions.filter((q) => wrongSet.has(q.id));
      if (wrongQuestions.length === 0) return;
      const deck = buildPracticeDeck(wrongQuestions, true, true);
      setSession({
        title: `${session.title} · 本轮错题`,
        bankId: session.bankId,
        mode: 'mistakes-shuffle',
        deck,
        sourceQuestions: wrongQuestions,
        initialIndex: 0,
        sessionKey: Date.now(),
      });
    },
    [session]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => {
              setSession(null);
              setActiveTab('banks');
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="text-base font-bold text-slate-900 leading-tight">智刷题</div>
              <div className="text-[11px] text-slate-500 leading-tight">PDF 智能题库刷题</div>
            </div>
          </button>

          {!session && (
            <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setActiveTab('banks')}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                  activeTab === 'banks'
                    ? 'bg-white text-indigo-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                题库中心
              </button>
              <button
                onClick={() => setActiveTab('mistakes')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                  activeTab === 'mistakes'
                    ? 'bg-white text-rose-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                错题库
                {totalMistakeCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-600 text-xs font-bold">
                    {totalMistakeCount}
                  </span>
                )}
              </button>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {!session && (
              <button
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
              >
                <FileUp className="w-4 h-4" />
                <span className="hidden sm:inline">导入 PDF 题库</span>
                <span className="sm:hidden">导入 PDF</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {session ? (
          <PracticeView
            key={session.sessionKey}
            title={session.title}
            mode={session.mode}
            deck={session.deck}
            initialIndex={session.initialIndex}
            mistakes={mistakes}
            settings={settings}
            onUpdateSettings={updateSettings}
            onRecordWrong={handleRecordWrong}
            onRecordCorrect={handleRecordCorrect}
            onToggleMarkMistake={handleToggleMarkMistake}
            onProgressChange={handleProgressChange}
            onRestart={handleRestartSession}
            onPracticeSessionMistakes={handlePracticeSessionMistakes}
            onExit={() => setSession(null)}
          />
        ) : activeTab === 'mistakes' ? (
          <MistakeBankView
            banks={banks}
            mistakes={mistakes}
            onStartMistakePractice={startMistakePractice}
            onRemoveMistake={handleRemoveMistake}
            onClearMistakes={handleClearMistakes}
          />
        ) : (
          <div className="space-y-6">
            {/* Hero / Quick Settings Banner */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  我的题库中心
                </h1>
                <p className="text-sm text-slate-500">
                  上传 PDF 自动解析题目，支持顺序刷题、题序与选项全打乱、错题自动收录与专项刷题。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <Shuffle
                    className={`w-4 h-4 ${
                      settings.alwaysShuffleOptions ? 'text-violet-600' : 'text-slate-400'
                    }`}
                  />
                  <span>选项随机打乱</span>
                  <input
                    type="checkbox"
                    checked={settings.alwaysShuffleOptions}
                    onChange={(e) =>
                      updateSettings({ alwaysShuffleOptions: e.target.checked })
                    }
                    className="accent-violet-600 w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <Zap
                    className={`w-4 h-4 ${
                      settings.autoNextOnCorrect ? 'text-amber-500' : 'text-slate-400'
                    }`}
                  />
                  <span>选对自动下一题</span>
                  <input
                    type="checkbox"
                    checked={settings.autoNextOnCorrect}
                    onChange={(e) =>
                      updateSettings({ autoNextOnCorrect: e.target.checked })
                    }
                    className="accent-indigo-600 w-4 h-4 cursor-pointer"
                  />
                </label>

                {totalMistakeCount > 0 && (
                  <button
                    onClick={() => startMistakePractice('all', false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm font-medium hover:bg-rose-100 transition-colors cursor-pointer"
                  >
                    <Flame className="w-4 h-4" />
                    刷全部错题 ({totalMistakeCount})
                  </button>
                )}
              </div>
            </div>

            {/* Bank Cards Grid */}
            {banks.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-14 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <BookOpen className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">还没有题库</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    点击右上角导入你的 PDF 试卷，或先加载一份内置示例题库体验全部功能。
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setShowImportModal(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
                  >
                    <FileUp className="w-4 h-4" />
                    导入 PDF 题库
                  </button>
                  <button
                    onClick={handleLoadDemoBank}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    加载示例题库
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {banks.map((bank) => {
                  const bankMistakeCount = bank.questions.filter(
                    (q) => Boolean(mistakes[q.id])
                  ).length;
                  const singleCount = bank.questions.filter((q) => q.type === 'single').length;
                  const multipleCount = bank.questions.filter((q) => q.type === 'multiple').length;
                  const hasBothTypes = singleCount > 0 && multipleCount > 0;
                  const activeFilter = bankFilterMap[bank.id] ?? 'all';
                  const seqIdx = progressMap[bank.id]?.sequentialIndex ?? 0;

                  return (
                    <div
                      key={bank.id}
                      className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs hover:shadow-md hover:border-indigo-200 transition-all flex flex-col justify-between gap-5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h2 className="text-lg font-bold text-slate-900 truncate">
                              {bank.name}
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 truncate">
                              {bank.sourceFile ? `来源：${bank.sourceFile}` : '本地题库'} · 导入于{' '}
                              {new Date(bank.createdAt).toLocaleDateString('zh-CN')}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleExportBankJson(bank)}
                              title="导出 JSON 备份"
                              className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteBank(bank.id)}
                              title="删除题库"
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                            共 {bank.questions.length} 题
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-lg font-semibold ${
                              bankMistakeCount > 0
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            错题 {bankMistakeCount} 道
                          </span>
                          {seqIdx > 0 && activeFilter === 'all' && (
                            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-medium">
                              顺序进度：第 {seqIdx + 1} / {bank.questions.length} 题
                            </span>
                          )}
                        </div>

                        {hasBothTypes && (
                          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit text-xs">
                            {(
                              [
                                { key: 'all', label: `全部 (${bank.questions.length})` },
                                { key: 'single', label: `单选 (${singleCount})` },
                                { key: 'multiple', label: `多选 (${multipleCount})` },
                              ] as Array<{ key: TypeFilter; label: string }>
                            ).map((tab) => (
                              <button
                                key={tab.key}
                                onClick={() =>
                                  setBankFilterMap((prev) => ({
                                    ...prev,
                                    [bank.id]: tab.key,
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                                  activeFilter === tab.key
                                    ? 'bg-white text-indigo-600 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Practice Mode Buttons */}
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => startPractice(bank, 'sequential', false)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium whitespace-nowrap hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
                          >
                            <Play className="w-4 h-4" />
                            {seqIdx > 0 && activeFilter === 'all' ? '继续顺序刷题' : '顺序刷题'}
                          </button>
                          {seqIdx > 0 && activeFilter === 'all' && (
                            <button
                              onClick={() => startPractice(bank, 'sequential', true)}
                              title="从第1题重新开始"
                              className="px-2.5 py-2.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => startPractice(bank, 'shuffle')}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors cursor-pointer shadow-xs"
                        >
                          <Shuffle className="w-4 h-4" />
                          乱序刷题
                        </button>

                        <button
                          disabled={bankMistakeCount === 0}
                          onClick={() => startMistakePractice(bank.id, false)}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 text-sm font-medium hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <Flame className="w-4 h-4" />
                          错题刷题 ({bankMistakeCount})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* PDF Import Modal */}
      {showImportModal && (
        <PdfImportModal
          onClose={() => setShowImportModal(false)}
          onImport={handleImportBank}
        />
      )}
    </div>
  );
}

export default App;
