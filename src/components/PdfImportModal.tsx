import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Question, QuestionBank, QuestionType } from '../types';
import { extractTextFromPdf, parseQuestionsFromText } from '../utils/pdfParser';
import { getTypeLabel } from '../utils/quizHelpers';

interface PdfImportModalProps {
  onClose: () => void;
  onImport: (bank: QuestionBank) => void;
}

export const PdfImportModal: React.FC<PdfImportModalProps> = ({ onClose, onImport }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'upload' | 'preview'>('upload');
  const [inputMode, setInputMode] = useState<'pdf' | 'text'>('pdf');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');

  const [bankName, setBankName] = useState('');
  const [sourceFile, setSourceFile] = useState('');
  const [rawText, setRawText] = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [showRawEditor, setShowRawEditor] = useState(false);

  const handlePdfFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('请选择 .pdf 格式的文件');
      return;
    }
    setError('');
    setLoading(true);
    setProgressText('正在读取 PDF 文件...');

    try {
      const text = await extractTextFromPdf(file, (cur, total) => {
        setProgressText(`正在解析第 ${cur} / ${total} 页...`);
      });

      if (!text.trim()) {
        setError('未能从该 PDF 中提取到文字（可能是纯图片扫描件 PDF，建议使用 OCR 转换后再导入，或直接粘贴题目文本）。');
        setLoading(false);
        return;
      }

      const parsed = parseQuestionsFromText(text);
      const cleanName = file.name.replace(/\.pdf$/i, '');
      setBankName(cleanName);
      setSourceFile(file.name);
      setRawText(text);
      setQuestions(parsed);
      setStep('preview');
      if (parsed.length === 0) {
        setShowRawEditor(true);
      }
    } catch (err) {
      console.error(err);
      setError('PDF 解析失败，请确认文件未加密且未损坏。');
    } finally {
      setLoading(false);
      setProgressText('');
    }
  };

  const handleParseTextInput = () => {
    if (!rawText.trim()) {
      setError('请先粘贴题目文本内容');
      return;
    }
    setError('');
    const parsed = parseQuestionsFromText(rawText);
    if (!bankName.trim()) {
      setBankName(`文本导入题库 ${new Date().toLocaleDateString('zh-CN')}`);
    }
    setSourceFile('文本粘贴导入');
    setQuestions(parsed);
    setStep('preview');
    if (parsed.length === 0) {
      setShowRawEditor(true);
    }
  };

  const handleReparseRaw = () => {
    const parsed = parseQuestionsFromText(rawText);
    setQuestions(parsed);
    setShowRawEditor(false);
  };

  const updateQuestion = (idx: number, patch: Partial<Question>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  };

  const toggleAnswer = (qIdx: number, optId: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (q.type === 'multiple') {
          const exists = q.answers.includes(optId);
          const next = exists
            ? q.answers.filter((a) => a !== optId)
            : [...q.answers, optId].sort();
          return { ...q, answers: next };
        }
        return { ...q, answers: [optId] };
      })
    );
  };

  const removeQuestion = (idx: number) => {
    setQuestions((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((q, newIdx) => ({ ...q, index: newIdx + 1 }))
    );
  };

  const addEmptyQuestion = () => {
    const newQ: Question = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      index: questions.length + 1,
      type: 'single',
      stem: '',
      options: [
        { id: 'A', text: '' },
        { id: 'B', text: '' },
        { id: 'C', text: '' },
        { id: 'D', text: '' },
      ],
      answers: ['A'],
    };
    setQuestions((prev) => [...prev, newQ]);
  };

  const handleConfirmImport = () => {
    const valid = questions
      .filter((q) => q.stem.trim().length > 0 && q.options.length >= 2)
      .map((q, idx) => ({ ...q, index: idx + 1 }));

    if (valid.length === 0) {
      setError('至少需要 1 道有效题目才能导入');
      return;
    }

    const bank: QuestionBank = {
      id: `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: bankName.trim() || '未命名题库',
      sourceFile: sourceFile || undefined,
      createdAt: Date.now(),
      questions: valid,
    };
    onImport(bank);
  };

  const missingAnswerCount = questions.filter((q) => q.answers.length === 0).length;
  const singleCount = questions.filter((q) => q.type === 'single').length;
  const multipleCount = questions.filter((q) => q.type === 'multiple').length;
  const booleanCount = questions.filter((q) => q.type === 'boolean').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导入 PDF 题库"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">导入 PDF 题库</h2>
              <p className="text-xs text-slate-500">
                自动识别题干、选项、答案与解析，导入前支持校对编辑
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {step === 'upload' ? (
            <div className="space-y-5">
              {/* Mode Switch */}
              <div className="flex gap-2 p-1 bg-slate-100 rounded-xl w-fit">
                <button
                  onClick={() => {
                    setInputMode('pdf');
                    setError('');
                  }}
                  className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    inputMode === 'pdf'
                      ? 'bg-white text-indigo-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  上传 PDF 文件
                </button>
                <button
                  onClick={() => {
                    setInputMode('text');
                    setError('');
                  }}
                  className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    inputMode === 'text'
                      ? 'bg-white text-indigo-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  粘贴题目文本
                </button>
              </div>

              {inputMode === 'pdf' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handlePdfFile(file);
                  }}
                  onClick={() => !loading && fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all cursor-pointer ${
                    dragging
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handlePdfFile(file);
                    }}
                  />

                  {loading ? (
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                      <p className="text-base font-medium text-slate-700">{progressText}</p>
                      <p className="text-xs text-slate-400">全部解析均在本地浏览器完成，无需上传服务器</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <Upload className="w-7 h-7" />
                      </div>
                      <div>
                        <p className="text-base font-semibold text-slate-800">
                          点击选择 PDF 文件，或拖拽到此区域
                        </p>
                        <p className="text-sm text-slate-500 mt-1">
                          支持文字版 PDF 试卷、题库（含单选、多选、判断、文末参考答案）
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={10}
                    placeholder={`直接粘贴题目文本，例如：\n1. 以下哪个状态码表示资源未找到？（ ）\nA. 200\nB. 301\nC. 404\nD. 500\n答案：C\n解析：404 表示 Not Found。`}
                    className="w-full rounded-xl border border-slate-300 p-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-mono"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={handleParseTextInput}
                      className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors cursor-pointer"
                    >
                      开始智能解析
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Supported format tips */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/80 text-xs text-slate-600 space-y-1.5">
                <p className="font-semibold text-slate-700">支持自动识别的常见题库格式：</p>
                <ul className="list-disc list-inside space-y-1 text-slate-500">
                  <li>题号格式：<code className="bg-white px-1 rounded">1.</code>、<code className="bg-white px-1 rounded">1、</code>、<code className="bg-white px-1 rounded">(1)</code>、<code className="bg-white px-1 rounded">第1题</code></li>
                  <li>选项格式：<code className="bg-white px-1 rounded">A.</code>、<code className="bg-white px-1 rounded">A、</code>、<code className="bg-white px-1 rounded">(A)</code>（支持单行多选项或多行选项）</li>
                  <li>答案位置：题干括号内如 <code className="bg-white px-1 rounded">（C）</code>、题目下方 <code className="bg-white px-1 rounded">答案：C</code> / <code className="bg-white px-1 rounded">【答案】AC</code>，或文末统一 <code className="bg-white px-1 rounded">参考答案</code></li>
                  <li>解析识别：<code className="bg-white px-1 rounded">解析：...</code> 或 <code className="bg-white px-1 rounded">【解析】...</code></li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top summary bar */}
              <div className="flex flex-wrap items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-medium text-slate-500 mb-1">题库名称</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-3 pt-4 sm:pt-0">
                  <div className="text-sm text-slate-600 flex flex-wrap items-center gap-1.5">
                    <span>
                      共识别 <span className="font-bold text-indigo-600 text-base">{questions.length}</span> 题
                    </span>
                    <span className="text-xs text-slate-400">
                      (单选 {singleCount} / 多选 {multipleCount}{booleanCount > 0 ? ` / 判断 ${booleanCount}` : ''})
                    </span>
                  </div>
                  <button
                    onClick={() => setShowRawEditor((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    {showRawEditor ? '返回题目列表' : '查看/编辑提取原文'}
                  </button>
                </div>
              </div>

              {missingAnswerCount > 0 && !showRawEditor && (
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    有 <strong>{missingAnswerCount}</strong> 道题未识别到答案，你可以直接在下方点击选项按钮设置正确答案。
                  </span>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {showRawEditor ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    如果部分题目格式特殊导致解析不完整，可直接调整下方提取文本后点击“重新解析”：
                  </p>
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={14}
                    className="w-full rounded-xl border border-slate-300 p-3.5 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={handleReparseRaw}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      重新解析文本
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {questions.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 text-sm">
                      暂未识别到题目，请点击“查看/编辑提取原文”调整格式，或手动添加题目。
                    </div>
                  ) : (
                    questions.map((q, qIdx) => (
                      <div
                        key={q.id}
                        className={`rounded-xl border p-4 space-y-3 ${
                          q.answers.length === 0
                            ? 'border-amber-300 bg-amber-50/30'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              #{qIdx + 1}
                            </span>
                            <select
                              value={q.type}
                              onChange={(e) =>
                                updateQuestion(qIdx, { type: e.target.value as QuestionType })
                              }
                              className="text-xs rounded-md border border-slate-200 px-2 py-0.5 bg-white text-slate-700"
                            >
                              <option value="single">{getTypeLabel('single')}</option>
                              <option value="multiple">{getTypeLabel('multiple')}</option>
                              <option value="boolean">{getTypeLabel('boolean')}</option>
                            </select>
                            {q.answers.length === 0 && (
                              <span className="text-xs text-amber-600 font-medium">未设答案</span>
                            )}
                          </div>
                          <button
                            onClick={() => removeQuestion(qIdx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                            title="删除此题"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <textarea
                          value={q.stem}
                          onChange={(e) => updateQuestion(qIdx, { stem: e.target.value })}
                          rows={2}
                          placeholder="输入题干..."
                          className="w-full text-sm text-slate-800 rounded-lg border border-slate-200 px-3 py-2 focus:outline-none focus:border-indigo-400"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const isAns = q.answers.includes(opt.id);
                            return (
                              <div key={opt.id} className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleAnswer(qIdx, opt.id)}
                                  title="点击设为/取消正确答案"
                                  className={`w-7 h-7 rounded-lg text-xs font-bold shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                                    isAns
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  {opt.id}
                                </button>
                                <input
                                  type="text"
                                  value={opt.text}
                                  onChange={(e) => {
                                    const nextOpts = q.options.map((o, i) =>
                                      i === optIdx ? { ...o, text: e.target.value } : o
                                    );
                                    updateQuestion(qIdx, { options: nextOpts });
                                  }}
                                  className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-400"
                                />
                              </div>
                            );
                          })}
                        </div>

                        <input
                          type="text"
                          value={q.explanation ?? ''}
                          onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                          placeholder="答案解析（可选）"
                          className="w-full text-xs text-slate-600 px-3 py-1.5 rounded-lg border border-slate-200/80 bg-slate-50/50 focus:bg-white focus:outline-none focus:border-indigo-400"
                        />
                      </div>
                    ))
                  )}

                  <button
                    onClick={addEmptyQuestion}
                    className="w-full py-2.5 border border-dashed border-slate-300 rounded-xl text-xs font-medium text-slate-500 hover:text-indigo-600 hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    手动补充一题
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50/70">
          {step === 'preview' ? (
            <button
              onClick={() => {
                setStep('upload');
                setError('');
              }}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              重新选择文件
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              取消
            </button>
            {step === 'preview' && (
              <button
                onClick={handleConfirmImport}
                disabled={questions.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4" />
                确认导入（{questions.length} 题）
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
