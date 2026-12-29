"use client";

import React, { useState, useRef } from "react";
import {
  LessonDetail,
  LessonSummary,
  completeLesson,
  LessonCompleteResponse,
  LessonQuizSubmissionResponse,
} from "@/lib/api";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  FileText,
  Presentation,
  Sparkles,
  Check,
  Lock,
  HelpCircle,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/shared/MarkdownRenderer";
import QuizView from "@/components/lms/QuizView";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";

function normalizeHeadingText(text: string): string {
  return text
    .trim()
    .replace(/^\d+[\.\s:：、\-]+/, "")
    .trim()
    .toLowerCase();
}

function stripDuplicateLeadingHeading(body: string, lessonTitle: string): string {
  const lines = body.split(/\r?\n/);
  const firstNonEmptyIdx = lines.findIndex((line) => line.trim() !== "");
  if (firstNonEmptyIdx === -1) return body;

  const firstLine = lines[firstNonEmptyIdx].trim();
  if (!firstLine.startsWith("# ")) return body;

  const normalizedHeading = normalizeHeadingText(firstLine.slice(2));
  const normalizedTitle = normalizeHeadingText(lessonTitle);
  if (!normalizedHeading || !normalizedTitle) return body;

  const isExactMatch = normalizedHeading === normalizedTitle;
  const isContainedMatch =
    (normalizedHeading.length >= 4 && normalizedTitle.includes(normalizedHeading)) ||
    (normalizedTitle.length >= 4 && normalizedHeading.includes(normalizedTitle));

  if (!isExactMatch && !isContainedMatch) return body;

  let nextIdx = firstNonEmptyIdx + 1;
  while (nextIdx < lines.length && lines[nextIdx].trim() === "") {
    nextIdx += 1;
  }
  return lines.slice(nextIdx).join("\n");
}

const CONTENT_TYPE_LABELS: Record<string, string> = {
  markdown: "記事",
  video: "動画",
  slide: "スライド",
};

interface LessonViewerProps {
  lesson: LessonDetail;
  courseId: number;
  userId: number;
  allLessons: LessonSummary[];
  onLessonCompleted: (res: LessonCompleteResponse) => void;
  onLessonQuizSubmitted?: (res: LessonQuizSubmissionResponse) => void;
  onNavigateLesson: (lessonId: number) => void;
  onNavigateQuiz?: () => void;
  hasQuiz?: boolean;
}

export default function LessonViewer({
  lesson,
  courseId,
  userId,
  allLessons,
  onLessonCompleted,
  onLessonQuizSubmitted,
  onNavigateLesson,
  onNavigateQuiz,
  hasQuiz,
}: LessonViewerProps) {
  const { showToast } = useToast();
  const quizSectionRef = useRef<HTMLDivElement>(null);

  const [submittingLessonId, setSubmittingLessonId] = useState<number | null>(null);
  const [locallyCompletedIds, setLocallyCompletedIds] = useState<Record<number, boolean>>({});
  const [locallyQuizPassedIds, setLocallyQuizPassedIds] = useState<Record<number, boolean>>({});

  const hasLessonQuiz = !!lesson.has_quiz;
  const isRequiredQuiz = hasLessonQuiz && !!lesson.quiz_is_required;
  const isLessonQuizPassed = !!lesson.quiz_passed || !!locallyQuizPassedIds[lesson.id];
  const completed = lesson.is_completed || !!locallyCompletedIds[lesson.id];
  const isCompletedViaCourseQuiz = completed && isRequiredQuiz && !isLessonQuizPassed;

  // 必須テスト未合格のみ初期展開、任意・合格済みは初期折りたたみ
  const [quizExpanded, setQuizExpanded] = useState<boolean>(
    isRequiredQuiz && !isLessonQuizPassed
  );

  const isSubmitting = submittingLessonId === lesson.id;
  const currentIndex = allLessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  const scrollToQuiz = () => {
    setQuizExpanded(true);
    window.setTimeout(() => {
      quizSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleComplete = async () => {
    if (completed || isSubmitting) return;
    if (isRequiredQuiz && !isLessonQuizPassed) {
      scrollToQuiz();
      return;
    }
    const targetLessonId = lesson.id;
    setSubmittingLessonId(targetLessonId);
    try {
      const res = await completeLesson(targetLessonId, userId);
      setLocallyCompletedIds((prev) => ({ ...prev, [targetLessonId]: true }));
      onLessonCompleted(res);
    } catch (e) {
      console.error(e);
      showToast(getErrorMessage(e, "単元の完了保存に失敗しました"), "error");
    } finally {
      setSubmittingLessonId((cur) => (cur === targetLessonId ? null : cur));
    }
  };

  const handleInlineQuizSubmitted = (res: LessonQuizSubmissionResponse) => {
    if (res.is_passed) {
      setLocallyQuizPassedIds((prev) => ({ ...prev, [res.lesson_id]: true }));
    }
    if (res.lesson_completed) {
      setLocallyCompletedIds((prev) => ({ ...prev, [res.lesson_id]: true }));
    }
    onLessonQuizSubmitted?.(res);
  };

  const renderedContentBody = lesson.content_body
    ? stripDuplicateLeadingHeading(lesson.content_body, lesson.title)
    : "";

  const nextActionHandler = nextLesson
    ? () => onNavigateLesson(nextLesson.id)
    : hasQuiz && onNavigateQuiz
    ? onNavigateQuiz
    : undefined;
  const nextActionLabel = nextLesson
    ? "次の単元へ進む"
    : hasQuiz && onNavigateQuiz
    ? "修了確認テストに挑戦する"
    : undefined;

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      {/* 単元ヘッダー */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 to-white dark:from-[#121824] dark:to-[#0e131f]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-transparent dark:border-blue-800/60 text-xs font-bold px-2.5 py-1 rounded-md">
              単元 {currentIndex + 1} / {allLessons.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tracking-wider font-semibold flex items-center gap-1">
              {lesson.content_type === "video" && <PlayCircle className="w-3.5 h-3.5 text-red-500" />}
              {lesson.content_type === "slide" && <Presentation className="w-3.5 h-3.5 text-amber-500" />}
              {lesson.content_type === "markdown" && <FileText className="w-3.5 h-3.5 text-blue-500" />}
              {CONTENT_TYPE_LABELS[lesson.content_type] ?? lesson.content_type}
            </span>

            {hasLessonQuiz && (
              <button
                type="button"
                onClick={scrollToQuiz}
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                  isLessonQuizPassed
                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                    : isCompletedViaCourseQuiz
                    ? "bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60 hover:bg-teal-100 dark:hover:bg-teal-900/60"
                    : isRequiredQuiz
                    ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/60"
                    : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                }`}
              >
                <HelpCircle className="w-3 h-3" />
                {isLessonQuizPassed
                  ? `テスト合格済${lesson.quiz_best_score != null ? ` (${lesson.quiz_best_score}%)` : ""}`
                  : isCompletedViaCourseQuiz
                  ? "修了テスト合格で完了"
                  : isRequiredQuiz
                  ? "必須テスト未合格"
                  : "任意テストあり"}
              </button>
            )}
          </div>

          {completed ? (
            <span className="inline-flex items-center gap-1.5 bg-green-50 dark:bg-emerald-950/50 text-green-700 dark:text-emerald-300 border border-green-200 dark:border-emerald-800/60 text-xs font-bold px-3 py-1 rounded-full">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
              {isLessonQuizPassed
                ? "完了済み（テスト合格）"
                : isCompletedViaCourseQuiz
                ? "完了済み（修了テスト合格）"
                : "完了済み"}
            </span>
          ) : (
            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">未完了</span>
          )}
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{lesson.title}</h2>

        {lesson.linked_skill_item_id && (
          <div className="mt-3 inline-flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300 text-xs px-3 py-1.5 rounded-lg">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>この単元を完了すると、対応するスキルチェック項目が自動加点されます</span>
          </div>
        )}
      </div>

      {/* コンテンツ本体 */}
      <div className="p-6 sm:p-8">
        {/* 動画埋め込み */}
        {lesson.content_type === "video" && lesson.media_url && (
          <div className="mb-8 rounded-xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 aspect-video bg-black">
            <iframe
              src={lesson.media_url}
              title={lesson.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}

        {/* スライド埋め込み */}
        {lesson.content_type === "slide" && lesson.media_url && (
          <div className="mb-8 rounded-xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 aspect-video bg-slate-900">
            <iframe
              src={lesson.media_url}
              title={lesson.title}
              className="w-full h-full border-0"
              allowFullScreen
            />
          </div>
        )}

        {/* Markdown本文 */}
        {renderedContentBody && (
          <MarkdownRenderer
            content={renderedContentBody}
            variant="lesson"
            className="prose prose-slate dark:prose-invert max-w-none"
          />
        )}

        {/* 単元確認テスト（インライン配置） */}
        {hasLessonQuiz && (
          <section
            id="lesson-quiz"
            ref={quizSectionRef}
            className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 scroll-mt-24"
          >
            {/* アコーディオン概要バー */}
            <button
              type="button"
              onClick={() => setQuizExpanded((prev) => !prev)}
              aria-expanded={quizExpanded}
              className="w-full mb-3 px-4 py-3 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lesson.quiz_title || "単元確認テスト"}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                    isRequiredQuiz
                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {isRequiredQuiz ? "必須" : "任意"}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  全{lesson.quiz_question_count ?? 0}問
                  {lesson.quiz_passing_percentage != null
                    ? `・合格基準 ${lesson.quiz_passing_percentage}%`
                    : ""}
                </span>
                {isLessonQuizPassed && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" />
                    合格済
                    {lesson.quiz_best_score != null ? ` ${lesson.quiz_best_score}%` : ""}
                  </span>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {quizExpanded
                  ? "閉じる"
                  : isLessonQuizPassed
                  ? "もう一度挑戦"
                  : "確認テストを開く"}
                {quizExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {quizExpanded && (
              <QuizView
                key={`lesson-quiz-${lesson.id}`}
                mode="lesson"
                courseId={courseId}
                lessonId={lesson.id}
                userId={userId}
                embedded
                quizPassed={isLessonQuizPassed}
                completedViaCourseQuiz={isCompletedViaCourseQuiz}
                bestScore={lesson.quiz_best_score ?? null}
                attemptsCount={lesson.quiz_attempts_count ?? 0}
                isRequired={isRequiredQuiz}
                onLessonQuizSubmitted={handleInlineQuizSubmitted}
                onNextAction={nextActionHandler}
                nextActionLabel={nextActionLabel}
              />
            )}
          </section>
        )}
      </div>

      {/* フッターナビゲーション ＆ 完了アクション */}
      <div className="p-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => prevLesson && onNavigateLesson(prevLesson.id)}
          disabled={!prevLesson}
          className={`flex items-center gap-1 text-sm font-medium px-4 py-2 rounded-lg transition-colors ${
            prevLesson
              ? "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
          前の単元
        </button>

        {/* 完了ボタン / 必須テスト誘導 */}
        <div className="flex flex-col items-center gap-1.5 w-full sm:w-auto">
          {completed ? (
            <span className="text-xs text-green-700 dark:text-emerald-300 font-bold bg-green-100 dark:bg-emerald-950/60 border border-transparent dark:border-emerald-800/60 px-4 py-2 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
              {isLessonQuizPassed
                ? "受講完了済み（確認テスト合格）"
                : isCompletedViaCourseQuiz
                ? "受講完了済み（修了テスト合格で完了）"
                : "受講完了済み"}
            </span>
          ) : isRequiredQuiz && !isLessonQuizPassed ? (
            <>
              <button
                type="button"
                onClick={scrollToQuiz}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500 text-white text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>確認テストに合格して完了する</span>
              </button>
              <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                合格するとこの単元が自動で完了します
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleComplete}
                disabled={isSubmitting}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{isSubmitting ? "保存中..." : "この単元を完了にする"}</span>
              </button>
              {hasLessonQuiz && !isRequiredQuiz && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  確認テストは任意です（合格すると自動完了します）
                </span>
              )}
            </>
          )}
        </div>

        {/* 次へ or 修了確認テストへ進むボタン */}
        {nextLesson ? (
          <button
            type="button"
            onClick={() => onNavigateLesson(nextLesson.id)}
            className="flex items-center gap-1 text-sm font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            次の単元
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : hasQuiz && onNavigateQuiz ? (
          <button
            type="button"
            onClick={onNavigateQuiz}
            className="flex items-center gap-1 text-sm font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-transparent dark:border-indigo-800/60 px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            修了確認テストに挑戦する
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="text-xs text-slate-400 dark:text-slate-500 font-medium">最終単元です</div>
        )}
      </div>
    </div>
  );
}
