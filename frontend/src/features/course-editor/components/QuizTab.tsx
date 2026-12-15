"use client";

import React from "react";
import { Check, Plus, Save, Trash2 } from "lucide-react";
import type { QuizQuestionAdmin } from "@/lib/api";

interface QuizTabProps {
  saving: boolean;
  quizPassingPct: number;
  setQuizPassingPct: (pct: number) => void;
  quizQuestions: QuizQuestionAdmin[];
  setQuizQuestions: (questions: QuizQuestionAdmin[]) => void;
  onAddQuestion: () => void;
  onSaveQuiz: () => void;
}

export function QuizTab({
  saving,
  quizPassingPct,
  setQuizPassingPct,
  quizQuestions,
  setQuizQuestions,
  onAddQuestion,
  onSaveQuiz,
}: QuizTabProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">修了理解度チェッククイズ</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            全単元修了後に受講生が受験する選択式クイズの合格ラインと設問を設定します。
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700">合格基準点:</span>
            <input
              type="number"
              min={50}
              max={100}
              step={5}
              value={quizPassingPct}
              onChange={(e) => setQuizPassingPct(Number(e.target.value))}
              className="w-16 px-2 py-1 text-xs font-bold border border-slate-200 rounded-lg text-center"
            />
            <span className="text-xs font-bold text-slate-500">%以上</span>
          </div>

          <button
            type="button"
            onClick={onSaveQuiz}
            disabled={saving}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "保存中..." : "クイズを保存"}</span>
          </button>
        </div>
      </div>

      {/* 設問カードリスト */}
      <div className="space-y-4">
        {quizQuestions.map((q, qIdx) => (
          <div
            key={qIdx}
            className="bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-extrabold text-indigo-600 tracking-wider">
                Question {qIdx + 1}
              </span>
              <button
                type="button"
                onClick={() => setQuizQuestions(quizQuestions.filter((_, idx) => idx !== qIdx))}
                className="text-slate-400 hover:text-red-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> 設問削除
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">設問文</label>
              <textarea
                rows={2}
                value={q.question_text}
                onChange={(e) => {
                  const next = [...quizQuestions];
                  next[qIdx] = { ...next[qIdx], question_text: e.target.value };
                  setQuizQuestions(next);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium"
              />
            </div>

            {/* 選択肢リスト（正解エメラルド発光ハイライト仕様） */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                選択肢（ラジオボタンで正解を1つ指定）
              </label>
              {q.choices.map((ch, chIdx) => (
                <div
                  key={chIdx}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
                    ch.is_correct
                      ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 ring-2 ring-emerald-500/20"
                      : "bg-slate-50/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name={`correct-choice-${qIdx}`}
                    checked={ch.is_correct}
                    onChange={() => {
                      const next = [...quizQuestions];
                      next[qIdx] = {
                        ...next[qIdx],
                        choices: next[qIdx].choices.map((c, i) => ({
                          ...c,
                          is_correct: i === chIdx,
                        })),
                      };
                      setQuizQuestions(next);
                    }}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={ch.choice_text}
                    onChange={(e) => {
                      const next = [...quizQuestions];
                      const nextChoices = [...next[qIdx].choices];
                      nextChoices[chIdx] = { ...nextChoices[chIdx], choice_text: e.target.value };
                      next[qIdx] = { ...next[qIdx], choices: nextChoices };
                      setQuizQuestions(next);
                    }}
                    className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                  />
                  {ch.is_correct && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-1">
                      <Check className="w-3 h-3" /> 正解
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">解説文（解答後に開示）</label>
              <textarea
                rows={2}
                value={q.explanation || ""}
                onChange={(e) => {
                  const next = [...quizQuestions];
                  next[qIdx] = { ...next[qIdx], explanation: e.target.value };
                  setQuizQuestions(next);
                }}
                placeholder="なぜその正解になるのか、復習ポイントを記載..."
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={onAddQuestion}
          className="w-full py-4 bg-white dark:bg-slate-800/40 border-2 border-dashed border-indigo-200 dark:border-indigo-800 hover:border-indigo-400 dark:hover:border-indigo-600 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/40 rounded-2xl text-xs font-bold text-indigo-700 dark:text-indigo-400 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>新しい設問を追加する</span>
        </button>
      </div>
    </div>
  );
}
