import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Flame,
  Play,
  Shuffle,
  Tag,
  Trash2,
} from 'lucide-react';
import { MistakeRecord, Question, QuestionBank } from '../types';
import { getTypeLabel } from '../utils/quizHelpers';

interface MistakeBankViewProps {
  banks: QuestionBank[];
  mistakes: Record<string, MistakeRecord>;
  onStartMistakePractice: (bankId: string | 'all', shuffle: boolean) => void;
  onRemoveMistake: (questionId: string) => void;
  onClearMistakes: (bankId: string | 'all') => void;
}

export const MistakeBankView: React.FC<MistakeBankViewProps> = ({
  banks,
  mistakes,
  onStartMistakePractice,
  onRemoveMistake,
  onClearMistakes,
}) => {
  const [selectedBankId, setSelectedBankId] = useState<string>('all');

  // Collect all mistake items joined with their Question & Bank info
  const mistakeItems: Array<{
    question: Question;
    bankName: string;
    bankId: string;
    record: MistakeRecord;
  }> = [];

  for (const bank of banks) {
    if (selectedBankId !== 'all' && bank.id !== selectedBankId) continue;
    for (const q of bank.questions) {
      const rec = mistakes[q.id];
      if (rec) {
        mistakeItems.push({
          question: q,
          bankName: bank.name,
          bankId: bank.id,
          record: rec,
        });
      }
    }
  }

  // Sort most recently wrong first
  mistakeItems.sort((a, b) => b.record.lastWrongAt - a.record.lastWrongAt);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">错题库</h1>
              <p className="text-sm text-slate-500">
                答错自动收录、刷题中手动标记的题目都会保存在这里，随时攻克薄弱点
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedBankId}
            onChange={(e) => setSelectedBankId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">全部题库</option>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            disabled={mistakeItems.length === 0}
            onClick={() => onStartMistakePractice(selectedBankId, false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
          >
            <Play className="w-4 h-4" />
            错题顺序刷题 ({mistakeItems.length})
          </button>

          <button
            disabled={mistakeItems.length === 0}
            onClick={() => onStartMistakePractice(selectedBankId, true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
          >
            <Shuffle className="w-4 h-4" />
            错题乱序刷题
          </button>

          {mistakeItems.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm('确定清空当前筛选范围下的所有错题记录吗？')) {
                  onClearMistakes(selectedBankId);
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 text-sm transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              清空
            </button>
          )}
        </div>
      </div>

      {/* List */}
      {mistakeItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h3 className="text-base font-semibold text-slate-800">错题库空空如也</h3>
          <p className="text-sm text-slate-500 mt-1">
            去刷题吧！做错的题目或手动标记的题目会自动出现在这里。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {mistakeItems.map(({ question, bankName, record }) => (
            <div
              key={question.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-slate-300 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
                    {getTypeLabel(question.type)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-md">
                    <BookOpen className="w-3 h-3" />
                    {bankName} · 第 {question.index} 题
                  </span>
                  {record.wrongCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 text-xs font-medium">
                      答错 {record.wrongCount} 次
                    </span>
                  )}
                  {record.manualMarked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-xs font-medium">
                      <Tag className="w-3 h-3" />
                      手动标记
                    </span>
                  )}
                </div>

                <button
                  onClick={() => onRemoveMistake(question.id)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  已掌握，移出
                </button>
              </div>

              <p className="text-slate-900 font-medium leading-relaxed mb-3">
                {question.stem}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                {question.options.map((opt) => {
                  const isCorrect = question.answers.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`px-3.5 py-2 rounded-xl text-sm flex items-start gap-2 border ${
                        isCorrect
                          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 font-medium'
                          : 'bg-slate-50/70 border-slate-100 text-slate-600'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          isCorrect
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {opt.id}
                      </span>
                      <span>{opt.text}</span>
                    </div>
                  );
                })}
              </div>

              {question.explanation && (
                <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-4 py-2.5 border border-slate-100 leading-relaxed">
                  <span className="font-semibold text-slate-700">解析：</span>
                  {question.explanation}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
