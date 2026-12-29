"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  CourseQuiz,
  LessonQuiz,
  QuizSubmissionAnswer,
  QuizSubmissionResponse,
  LessonQuizSubmissionResponse,
  fetchCourseQuiz,
  fetchLessonQuiz,
  submitCourseQuiz,
  submitLessonQuiz,
} from "@/lib/api";
import {
  HelpCircle,
  CheckCircle2,
  XCircle,
  Award,
  RotateCcw,
  ArrowRight,
  Sparkles,
  Circle,
  CircleDot,
  Square,
  CheckSquare,
  AlertCircle,
} from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import {
  MarkdownRenderer,
  renderInlineMarkdown,
} from "@/components/shared/MarkdownRenderer";
import {
  hasFencedCodeBlock,
  normalizeQuizMarkdown,
} from "@/components/lms/quizMarkdown";

type AnyQuiz = CourseQuiz | LessonQuiz;
type AnySubmissionResponse = QuizSubmissionResponse | LessonQuizSubmissionResponse;

interface QuizViewProps {
  mode?: "course" | "lesson";
  courseId?: number;
  courseTitle?: string;
  lessonId?: number;
  userId: number;
  embedded?: boolean;
  quizPassed?: boolean;
  completedViaCourseQuiz?: boolean;
  bestScore?: number | null;
  attemptsCount?: number;
  isRequired?: boolean;
  onQuizPassed?: (res: QuizSubmissionResponse) => void;
  onLessonQuizSubmitted?: (res: LessonQuizSubmissionResponse) => void;
  onBackToLessons?: () => void;
  onNextAction?: () => void;
  nextActionLabel?: string;
}

export default function QuizView({
  mode = "course",
  courseId,
  lessonId,
  userId,
  embedded = false,
  quizPassed = false,
  completedViaCourseQuiz = false,
  bestScore = null,
  attemptsCount = 0,
  isRequired,
  onQuizPassed,
  onLessonQuizSubmitted,
  onBackToLessons,
  onNextAction,
  nextActionLabel,
}: QuizViewProps) {
  const { showToast } = useToast();
  const topRef = useRef<HTMLDivElement>(null);

  const [quiz, setQuiz] = useState<AnyQuiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number[]>>({});
  const [submissionResult, setSubmissionResult] = useState<AnySubmissionResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isLessonMode = mode === "lesson";

  useEffect(() => {
    let active = true;

    async function loadQuiz() {
      setLoading(true);
      setLoadError(null);
      setSelectedAnswers({});
      setSubmissionResult(null);
      try {
        let data: AnyQuiz | null = null;
        if (isLessonMode) {
          if (!lessonId) {
            throw new Error("単元IDが指定されていません");
          }
          data = await fetchLessonQuiz(lessonId);
        } else {
          if (!courseId) {
            throw new Error("コースIDが指定されていません");
          }
          data = await fetchCourseQuiz(courseId);
        }
        if (active) {
          setQuiz(data);
        }
      } catch (e) {
        if (active) {
          console.error("Failed to load quiz", e);
          setQuiz(null);
          setLoadError(getErrorMessage(e, "テストの読み込みに失敗しました"));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadQuiz();
    return () => {
      active = false;
    };
  }, [isLessonMode, courseId, lessonId]);

  const handleSelectChoice = (
    questionId: number,
    choiceId: number,
    questionType: "single" | "multiple"
  ) => {
    if (submissionResult) return;
    setSelectedAnswers((prev) => {
      const current = prev[questionId] ?? [];
      if (questionType === "multiple") {
        const exists = current.includes(choiceId);
        const next = exists
          ? current.filter((id) => id !== choiceId)
          : [...current, choiceId];
        return { ...prev, [questionId]: next };
      }
      return { ...prev, [questionId]: [choiceId] };
    });
  };

  const getAnsweredQuestionCount = (targetQuiz: AnyQuiz) => {
    return targetQuiz.questions.filter((q) => (selectedAnswers[q.id]?.length ?? 0) > 0).length;
  };

  const handleSubmit = async () => {
    if (!quiz) return;
    const answeredCount = getAnsweredQuestionCount(quiz);
    if (answeredCount < quiz.questions.length) {
      showToast(
        `すべての設問に回答してください（現在: ${answeredCount} / ${quiz.questions.length}）`,
        "error"
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: QuizSubmissionAnswer[] = quiz.questions.map((q) => {
        const ids = selectedAnswers[q.id] ?? [];
        return {
          question_id: q.id,
          choice_ids: ids,
          choice_id: ids[0] ?? null,
        };
      });

      if (isLessonMode && lessonId) {
        const res = await submitLessonQuiz(lessonId, payload);
        setSubmissionResult(res);
        onLessonQuizSubmitted?.(res);
      } else if (courseId) {
        const res = await submitCourseQuiz(courseId, payload, userId);
        setSubmissionResult(res);
        if (res.is_passed) {
          onQuizPassed?.(res);
        }
      }
    } catch (e) {
      console.error(e);
      showToast(getErrorMessage(e, "テストの採点送信に失敗しました"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetry = () => {
    setSelectedAnswers({});
    setSubmissionResult(null);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const outerClass = embedded
    ? "bg-white dark:bg-[#121824] rounded-xl border border-slate-200 dark:border-slate-700/80 overflow-hidden"
    : "bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden";

  if (loading) {
    return (
      <div className={`${outerClass} p-10 text-center`}>
        <div className="animate-spin w-8 h-8 border-3 border-blue-600 dark:border-blue-400 border-t-transparent rounded-full mx-auto mb-3" />
        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">テストを読み込み中...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={`${outerClass} p-10 text-center`}>
        <AlertCircle className="w-10 h-10 text-rose-400 dark:text-rose-500 mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          テストの取得に失敗しました
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{loadError}</p>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className={`${outerClass} p-10 text-center`}>
        <HelpCircle className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
        <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
          {isLessonMode
            ? "この単元には確認テストがありません"
            : "このコースには修了確認テストがありません"}
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {isLessonMode
            ? "本文を読了したら「この単元を完了にする」から進めてください。"
            : "必須確認テストを含む全単元を完了するとコース修了となります。"}
        </p>
      </div>
    );
  }

  const lessonQuizMeta = isLessonMode && "is_required" in quiz ? quiz : null;
  const effectiveIsRequired = isLessonMode ? (lessonQuizMeta?.is_required ?? isRequired ?? true) : true;
  const answeredCount = getAnsweredQuestionCount(quiz);
  const remainingCount = quiz.questions.length - answeredCount;
  const allAnswered = remainingCount === 0 && quiz.questions.length > 0;
  const isSubmitted = !!submissionResult;
  const showPassedBeforeBanner = !isSubmitted && (quizPassed || completedViaCourseQuiz);

  return (
    <div ref={topRef} className={outerClass}>
      {/* ヘッダー */}
      <div
        className={`${
          embedded ? "px-5 py-3.5" : "p-6"
        } border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-indigo-50/70 via-blue-50/50 to-white dark:from-indigo-950/40 dark:via-blue-950/30 dark:to-[#121824]`}
      >
        {!embedded && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border border-transparent dark:border-indigo-800/60 text-xs font-bold px-2.5 py-1 rounded-md flex items-center gap-1">
                  <HelpCircle className="w-3.5 h-3.5" />
                  {isLessonMode ? "単元確認テスト" : "修了確認テスト"}
                </span>
                {isLessonMode && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                      effectiveIsRequired
                        ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {effectiveIsRequired ? "完了必須" : "任意"}
                  </span>
                )}
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  全 {quiz.questions.length} 問（合格基準: {quiz.passing_percentage}% 以上）
                </span>
              </div>

              {submissionResult && (
                <div className="flex items-center gap-2">
                  {submissionResult.is_passed ? (
                    <span className="inline-flex items-center gap-1.5 bg-green-100 dark:bg-emerald-950/60 text-green-800 dark:text-emerald-300 border border-green-300 dark:border-emerald-800/60 text-xs font-bold px-3 py-1 rounded-full">
                      <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
                      合格（スコア: {submissionResult.score_percentage}%）
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 bg-red-100 dark:bg-rose-950/60 text-red-800 dark:text-rose-300 border border-red-300 dark:border-rose-800/60 text-xs font-bold px-3 py-1 rounded-full">
                      <XCircle className="w-4 h-4 text-red-600 dark:text-rose-400" />
                      不合格（スコア: {submissionResult.score_percentage}%）
                    </span>
                  )}
                </div>
              )}
            </div>

            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {quiz.title}
            </h3>
          </>
        )}
        <p className={`text-xs text-slate-500 dark:text-slate-400 ${embedded ? "" : "mt-1"}`}>
          {isLessonMode
            ? effectiveIsRequired
              ? "合格するとこの単元が自動で完了します。複数選択の設問は完全一致で採点されます。"
              : "理解度確認用の任意テストです。合格すると単元が自動完了します。"
            : "コースで学んだ知識を定着させる修了確認テストです。合格すると全単元が完了扱いとなり、バッジ・スキルへ即時反映されます。"}
        </p>

        {/* 合格済み・修了テスト完了済み再訪時バナー */}
        {showPassedBeforeBanner && (
          <div className="mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {quizPassed ? "合格済み" : "修了テスト合格により完了済み"}
                {quizPassed && bestScore !== null && bestScore !== undefined
                  ? `（最高スコア: ${bestScore}%`
                  : ""}
                {quizPassed && bestScore !== null && bestScore !== undefined && attemptsCount > 0
                  ? ` / 受験 ${attemptsCount}回）`
                  : quizPassed && bestScore !== null && bestScore !== undefined
                  ? "）"
                  : attemptsCount > 0
                  ? `（受験 ${attemptsCount}回）`
                  : ""}
              </span>
            </div>
            <span className="text-emerald-700/80 dark:text-emerald-400/80 font-medium">
              {quizPassed
                ? "何度でも再挑戦できます（合格記録は維持されます）"
                : "何度でも挑戦できます（完了記録は維持されます）"}
            </span>
          </div>
        )}

        {/* 提出直後のサマリバナー */}
        {submissionResult && (
          <div
            className={`mt-4 p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
              submissionResult.is_passed
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60"
                : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/60"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {submissionResult.is_passed ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div
                  className={`text-sm font-bold ${
                    submissionResult.is_passed
                      ? "text-emerald-900 dark:text-emerald-200"
                      : "text-rose-900 dark:text-rose-200"
                  }`}
                >
                  {submissionResult.is_passed
                    ? `合格！ スコア ${submissionResult.score_percentage}%（合格基準 ${submissionResult.passing_percentage}%）`
                    : `不合格（スコア ${submissionResult.score_percentage}% / 合格基準 ${submissionResult.passing_percentage}%）`}
                </div>
                <div
                  className={`text-xs mt-0.5 ${
                    submissionResult.is_passed
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {submissionResult.is_passed
                    ? isLessonMode
                      ? "おめでとうございます！この単元は完了済みとして記録されました。"
                      : "おめでとうございます！認定合格を達成しました。"
                    : "各設問の正誤と解説を確認して、もう一度挑戦しましょう。"}
                </div>
              </div>
            </div>

            {submissionResult.is_passed && onNextAction && nextActionLabel && (
              <button
                type="button"
                onClick={onNextAction}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>{nextActionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 設問一覧 */}
      <div className={`${embedded ? "p-5 space-y-6" : "p-6 sm:p-8 space-y-8"}`}>
        {quiz.questions.map((q, index) => {
          const isMultiple = q.question_type === "multiple";
          const evalItem = submissionResult?.evaluations.find((e) => e.question_id === q.id);
          const selectedIds = selectedAnswers[q.id] ?? [];
          const userChoiceIds =
            evalItem?.user_choice_ids ??
            (evalItem?.user_choice_id ? [evalItem.user_choice_id] : selectedIds);
          const correctChoiceIds =
            evalItem?.correct_choice_ids ??
            (evalItem?.correct_choice_id ? [evalItem.correct_choice_id] : []);

          return (
            <div
              key={q.id}
              className={`p-5 rounded-xl border transition-all ${
                isSubmitted
                  ? evalItem?.is_correct
                    ? "bg-green-50/40 dark:bg-emerald-950/20 border-green-200 dark:border-emerald-800/50"
                    : "bg-red-50/40 dark:bg-rose-950/20 border-red-200 dark:border-rose-800/50"
                  : "bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      {isMultiple ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-300 border border-violet-200 dark:border-violet-800/60">
                          複数選択可（すべて選択）
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700">
                          単一選択（1つ選択）
                        </span>
                      )}
                      {isMultiple && !isSubmitted && selectedIds.length > 0 && (
                        <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          {selectedIds.length}件選択中
                        </span>
                      )}
                    </div>
                    <div role="heading" aria-level={4} className="min-w-0">
                      <MarkdownRenderer
                        content={normalizeQuizMarkdown(q.question_text)}
                        variant="compact"
                        className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-snug [&_p]:text-sm sm:[&_p]:text-base [&_p]:font-bold [&_p]:text-slate-900 dark:[&_p]:text-slate-100 [&_p]:leading-snug [&_p+p]:mt-1.5 [&_p_code]:text-xs sm:[&_p_code]:text-[13px] [&_.code-block-root]:my-3 [&_.code-block-root]:shadow-md"
                      />
                    </div>
                  </div>
                </div>

                {isSubmitted && evalItem && (
                  <span className="shrink-0">
                    {evalItem.is_correct ? (
                      <span className="text-green-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> 正解
                      </span>
                    ) : (
                      <span className="text-red-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1">
                        <XCircle className="w-4 h-4" />
                        {isMultiple ? "不正解（完全一致で正解）" : "不正解"}
                      </span>
                    )}
                  </span>
                )}
              </div>

              {/* 選択肢リスト */}
              <div
                role={isMultiple ? "group" : "radiogroup"}
                aria-label={`設問 ${index + 1}: ${q.question_text}`}
                className="space-y-2.5"
              >
                {q.choices.map((choice) => {
                  const isSelected = isSubmitted
                    ? userChoiceIds.includes(choice.id)
                    : selectedIds.includes(choice.id);
                  const isCorrectChoice = isSubmitted && correctChoiceIds.includes(choice.id);
                  const isWrongSelected = isSubmitted && isSelected && !isCorrectChoice;
                  const isMissedCorrect = isSubmitted && !isSelected && isCorrectChoice;

                  let choiceStyle =
                    "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-blue-50/30 dark:hover:bg-blue-950/30";
                  if (isSelected && !isSubmitted) {
                    choiceStyle =
                      "border-blue-600 dark:border-indigo-500 bg-blue-50 dark:bg-indigo-950/60 text-blue-900 dark:text-indigo-200 font-semibold ring-2 ring-blue-500/20 dark:ring-indigo-500/20";
                  } else if (isCorrectChoice && isSelected) {
                    choiceStyle =
                      "border-green-500 dark:border-emerald-500 bg-green-50 dark:bg-emerald-950/60 text-green-900 dark:text-emerald-200 font-bold ring-2 ring-green-500/20 dark:ring-emerald-500/20";
                  } else if (isMissedCorrect) {
                    choiceStyle =
                      "border-emerald-400 dark:border-emerald-600 border-dashed bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold";
                  } else if (isWrongSelected) {
                    choiceStyle =
                      "border-red-400 dark:border-rose-600 bg-red-50 dark:bg-rose-950/50 text-red-900 dark:text-rose-300 line-through opacity-85";
                  }

                  const choiceHasCodeBlock = hasFencedCodeBlock(choice.choice_text);

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      role={isMultiple ? "checkbox" : "radio"}
                      aria-checked={isSelected}
                      onClick={() =>
                        handleSelectChoice(q.id, choice.id, isMultiple ? "multiple" : "single")
                      }
                      disabled={isSubmitted}
                      className={`w-full text-left p-3.5 rounded-xl border text-sm transition-all flex ${
                        choiceHasCodeBlock ? "items-start" : "items-center"
                      } justify-between gap-3 ${
                        isSubmitted ? "cursor-default" : "cursor-pointer"
                      } ${choiceStyle}`}
                    >
                      <span
                        className={`flex ${
                          choiceHasCodeBlock ? "items-start flex-1" : "items-center"
                        } gap-2.5 min-w-0`}
                      >
                        {isMultiple ? (
                          isSelected ? (
                            <CheckSquare
                              className={`w-4 h-4 shrink-0 ${
                                choiceHasCodeBlock ? "mt-0.5" : ""
                              } ${
                                isWrongSelected
                                  ? "text-red-500 dark:text-rose-400"
                                  : isCorrectChoice
                                  ? "text-green-600 dark:text-emerald-400"
                                  : "text-blue-600 dark:text-indigo-400"
                              }`}
                            />
                          ) : (
                            <Square
                              className={`w-4 h-4 shrink-0 ${
                                choiceHasCodeBlock ? "mt-0.5" : ""
                              } ${
                                isMissedCorrect
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-slate-400 dark:text-slate-500"
                              }`}
                            />
                          )
                        ) : isSelected ? (
                          <CircleDot
                            className={`w-4 h-4 shrink-0 ${
                              choiceHasCodeBlock ? "mt-0.5" : ""
                            } ${
                              isWrongSelected
                                ? "text-red-500 dark:text-rose-400"
                                : isCorrectChoice
                                ? "text-green-600 dark:text-emerald-400"
                                : "text-blue-600 dark:text-indigo-400"
                            }`}
                          />
                        ) : (
                          <Circle
                            className={`w-4 h-4 shrink-0 ${
                              choiceHasCodeBlock ? "mt-0.5" : ""
                            } ${
                              isMissedCorrect
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          />
                        )}
                        {choiceHasCodeBlock ? (
                          <MarkdownRenderer
                            content={normalizeQuizMarkdown(choice.choice_text)}
                            variant="compact"
                            className="min-w-0 flex-1 [&_p]:text-sm [&_p]:text-inherit [&_p]:leading-snug [&_.code-block-root]:my-1.5 [&_.code-block-root]:shadow-sm"
                          />
                        ) : (
                          <span className="leading-snug">
                            {renderInlineMarkdown(choice.choice_text, "compact")}
                          </span>
                        )}
                      </span>

                      {isCorrectChoice && isSelected && (
                        <span className="text-xs text-green-700 dark:text-emerald-400 font-bold shrink-0">
                          【正解】
                        </span>
                      )}
                      {isMissedCorrect && (
                        <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold shrink-0">
                          【正解・選択漏れ】
                        </span>
                      )}
                      {isWrongSelected && (
                        <span className="text-xs text-red-700 dark:text-rose-400 font-bold shrink-0 no-underline">
                          【不正解の選択】
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 解説表示（提出後） */}
              {isSubmitted && evalItem?.explanation && (
                <div className="mt-4 p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <div className="font-bold text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    解説
                  </div>
                  <MarkdownRenderer
                    content={normalizeQuizMarkdown(evalItem.explanation)}
                    variant="compact"
                    className="[&_p+p]:mt-1.5 [&_.code-block-root]:my-2.5 [&_.code-block-root]:shadow-sm"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* フッターアクションバー */}
      <div
        className={`${
          embedded ? "p-4 sm:p-5" : "p-6"
        } bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3`}
      >
        {!embedded && onBackToLessons && (
          <button
            type="button"
            onClick={onBackToLessons}
            className="text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 px-3 py-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            単元一覧に戻る
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          {!submissionResult ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!allAnswered || isSubmitting}
              className={`px-6 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-all flex items-center gap-2 ${
                allAnswered && !isSubmitting
                  ? "bg-blue-600 hover:bg-blue-700 text-white hover:shadow-md cursor-pointer"
                  : "bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-500 cursor-not-allowed"
              }`}
            >
              <span>
                {isSubmitting
                  ? "採点中..."
                  : remainingCount > 0
                  ? `回答を提出して採点する（残り ${remainingCount} 問）`
                  : "回答を提出して採点する"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRetry}
                className="px-4 py-2.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-sm font-bold shadow-sm flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>もう一度挑戦する</span>
              </button>
              {submissionResult.is_passed && (
                <span className="text-sm font-bold text-green-700 dark:text-emerald-300 flex items-center gap-1.5 bg-green-50 dark:bg-emerald-950/60 border border-green-200 dark:border-emerald-800/60 px-4 py-2 rounded-xl">
                  <Award className="w-4 h-4 text-amber-500" />
                  {isLessonMode ? "単元テスト合格！" : "認定合格達成！"}
                </span>
              )}
              {submissionResult.is_passed && onNextAction && nextActionLabel && (
                <button
                  type="button"
                  onClick={onNextAction}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>{nextActionLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
