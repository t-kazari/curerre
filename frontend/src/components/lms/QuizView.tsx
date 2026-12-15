"use client";

import React, { useState, useEffect } from "react";
import { CourseQuiz, submitCourseQuiz, QuizSubmissionResponse, fetchCourseQuiz } from "@/lib/api";
import { HelpCircle, CheckCircle2, XCircle, Award, RotateCcw, ArrowRight, Sparkles } from "lucide-react";
import { useToast } from "@/context/ToastContext";

interface QuizViewProps {
  courseId: number;
  courseTitle: string;
  userId: number;
  onQuizPassed: (res: QuizSubmissionResponse) => void;
  onBackToLessons?: () => void;
}

export default function QuizView({
  courseId,
  userId,
  onQuizPassed,
  onBackToLessons,
}: QuizViewProps) {
  const { showToast } = useToast();
  const [quiz, setQuiz] = useState<CourseQuiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submissionResult, setSubmissionResult] = useState<QuizSubmissionResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function loadQuiz() {
      setLoading(true);
      setSelectedAnswers({});
      setSubmissionResult(null);
      try {
        const data = await fetchCourseQuiz(courseId);
        setQuiz(data);
      } catch (e) {
        console.error("Failed to load quiz", e);
      } finally {
        setLoading(false);
      }
    }
    loadQuiz();
  }, [courseId]);

  const handleSelectChoice = (questionId: number, choiceId: number) => {
    if (submissionResult) return; // 提出後は選択不可
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: choiceId,
    }));
  };

  const handleSubmit = async () => {
    if (!quiz) return;
    const answeredCount = Object.keys(selectedAnswers).length;
    if (answeredCount < quiz.questions.length) {
      showToast(
        `すべての設問に回答してください（現在: ${answeredCount} / ${quiz.questions.length}）`,
        "error"
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = Object.entries(selectedAnswers).map(([qId, cId]) => ({
        question_id: Number(qId),
        choice_id: cId,
      }));

      const res = await submitCourseQuiz(courseId, payload, userId);
      setSubmissionResult(res);

      if (res.is_passed) {
        onQuizPassed(res);
      }
    } catch (e) {
      console.error(e);
      showToast("クイズの採点送信に失敗しました", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetry = () => {
    setSelectedAnswers({});
    setSubmissionResult(null);
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-12 text-center">
        <div className="animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full mx-auto mb-4" />
        <p className="text-sm text-slate-500 font-medium">クイズを読み込み中...</p>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-12 text-center">
        <HelpCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <p className="text-base font-semibold text-slate-700">このコースには修了クイズがありません</p>
        <p className="text-sm text-slate-500 mt-1">全単元を完了するとコース修了となります。</p>
      </div>
    );
  }

  const allAnswered = Object.keys(selectedAnswers).length === quiz.questions.length;

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      {/* クイズヘッダー */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-indigo-50/70 via-blue-50/50 to-white dark:from-indigo-950/40 dark:via-blue-950/30 dark:to-[#121824]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-2">
            <span className="bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 dark:border dark:border-indigo-800/60 text-xs font-bold px-2.5 py-1 rounded-md flex items-center gap-1">
              <HelpCircle className="w-3.5 h-3.5" />
              修了確認クイズ
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              全 {quiz.questions.length} 問（合格基準: {quiz.passing_percentage}% 以上）
            </span>
          </div>

          {submissionResult && (
            <div className="flex items-center gap-2">
              {submissionResult.is_passed ? (
                <span className="inline-flex items-center gap-1.5 bg-green-100 dark:bg-emerald-950/60 text-green-800 dark:text-emerald-300 border border-green-300 dark:border-emerald-800/60 text-xs font-bold px-3 py-1 rounded-full shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
                  合格（スコア: {submissionResult.score_percentage}%）
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 bg-red-100 dark:bg-rose-950/60 text-red-800 dark:text-rose-300 border border-red-300 dark:border-rose-800/60 text-xs font-bold px-3 py-1 rounded-full shadow-xs">
                  <XCircle className="w-4 h-4 text-red-600 dark:text-rose-400" />
                  不合格（スコア: {submissionResult.score_percentage}%）
                </span>
              )}
            </div>
          )}
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{quiz.title}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          コースで学んだ知識を定着させるための理解度チェックです。合格すると認定バッジが授与され、スキルレベルに即時反映されます。
        </p>
      </div>

      {/* 設問一覧 */}
      <div className="p-6 sm:p-8 space-y-8">
        {quiz.questions.map((q, index) => {
          const evalItem = submissionResult?.evaluations.find((e) => e.question_id === q.id);
          const isSubmitted = !!submissionResult;
          const userChoiceId = selectedAnswers[q.id];

          return (
            <div
              key={q.id}
              className={`p-5 sm:p-6 rounded-xl border transition-all ${
                isSubmitted
                  ? evalItem?.is_correct
                    ? "bg-green-50/40 dark:bg-emerald-950/20 border-green-200 dark:border-emerald-800/50"
                    : "bg-red-50/40 dark:bg-rose-950/20 border-red-200 dark:border-rose-800/50"
                  : "bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center">
                    {index + 1}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {q.question_text}
                  </h3>
                </div>

                {isSubmitted && evalItem && (
                  <span className="shrink-0">
                    {evalItem.is_correct ? (
                      <span className="text-green-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-5 h-5" /> 正解
                      </span>
                    ) : (
                      <span className="text-red-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1">
                        <XCircle className="w-5 h-5" /> 不正解
                      </span>
                    )}
                  </span>
                )}
              </div>

              {/* 選択肢リスト */}
              <div className="space-y-2.5">
                {q.choices.map((choice) => {
                  const isSelected = userChoiceId === choice.id;
                  const isCorrectChoice = isSubmitted && evalItem?.correct_choice_id === choice.id;
                  const isWrongSelected = isSubmitted && isSelected && !evalItem?.is_correct;

                  let choiceStyle = "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-blue-50/30 dark:hover:bg-blue-950/30";
                  if (isSelected && !isSubmitted) {
                    choiceStyle = "border-blue-600 dark:border-indigo-500 bg-blue-50 dark:bg-indigo-950/60 text-blue-900 dark:text-indigo-200 font-semibold ring-2 ring-blue-500/20 dark:ring-indigo-500/20";
                  } else if (isCorrectChoice) {
                    choiceStyle = "border-green-500 dark:border-emerald-500 bg-green-50 dark:bg-emerald-950/60 text-green-900 dark:text-emerald-200 font-bold ring-2 ring-green-500/20 dark:ring-emerald-500/20";
                  } else if (isWrongSelected) {
                    choiceStyle = "border-red-400 dark:border-rose-600 bg-red-50 dark:bg-rose-950/50 text-red-900 dark:text-rose-300 line-through opacity-80";
                  }

                  return (
                    <button
                      key={choice.id}
                      onClick={() => handleSelectChoice(q.id, choice.id)}
                      disabled={isSubmitted}
                      className={`w-full text-left p-3.5 rounded-xl border text-sm transition-all flex items-center justify-between ${choiceStyle}`}
                    >
                      <span>{choice.choice_text}</span>
                      {isSelected && !isSubmitted && (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 dark:bg-indigo-400 shrink-0 ml-2" />
                      )}
                      {isCorrectChoice && (
                        <span className="text-xs text-green-700 dark:text-emerald-400 font-bold shrink-0 ml-2">【正解】</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 解説表示（提出後） */}
              {isSubmitted && evalItem?.explanation && (
                <div className="mt-4 p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed shadow-2xs">
                  <div className="font-bold text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    解説
                  </div>
                  <p>{evalItem.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* フッターアクションバー */}
      <div className="p-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        {onBackToLessons && (
          <button
            onClick={onBackToLessons}
            className="text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 px-3 py-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            単元一覧に戻る
          </button>
        )}

        <div className="flex items-center gap-3 ml-auto">
          {!submissionResult ? (
            <button
              onClick={handleSubmit}
              disabled={!allAnswered || isSubmitting}
              className={`px-6 py-2.5 rounded-xl text-sm font-bold shadow-md transition-all flex items-center gap-2 ${
                allAnswered && !isSubmitting
                  ? "bg-blue-600 hover:bg-blue-700 text-white hover:shadow-lg cursor-pointer"
                  : "bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-500 cursor-not-allowed"
              }`}
            >
              <span>{isSubmitting ? "採点中..." : "回答を提出して採点する"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {!submissionResult.is_passed && (
                <button
                  onClick={handleRetry}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-sm font-bold shadow-md flex items-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>再挑戦する</span>
                </button>
              )}
              {submissionResult.is_passed && (
                <span className="text-sm font-bold text-green-700 dark:text-emerald-300 flex items-center gap-1.5 bg-green-50 dark:bg-emerald-950/60 border border-green-200 dark:border-emerald-800/60 px-4 py-2 rounded-xl">
                  <Award className="w-4 h-4 text-amber-500" />
                  認定合格達成！
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
