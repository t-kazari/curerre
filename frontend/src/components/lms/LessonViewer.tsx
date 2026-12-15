"use client";

import React, { useState } from "react";
import { LessonDetail, LessonSummary, completeLesson, LessonCompleteResponse } from "@/lib/api";
import { CheckCircle2, ChevronLeft, ChevronRight, PlayCircle, FileText, Presentation, Sparkles, Check } from "lucide-react";
import { MarkdownRenderer } from "@/components/shared/MarkdownRenderer";
import { useToast } from "@/context/ToastContext";

interface LessonViewerProps {
  lesson: LessonDetail;
  courseId: number;
  userId: number;
  allLessons: LessonSummary[];
  onLessonCompleted: (res: LessonCompleteResponse) => void;
  onNavigateLesson: (lessonId: number) => void;
  onNavigateQuiz?: () => void;
  hasQuiz?: boolean;
}

export default function LessonViewer({
  lesson,
  userId,
  allLessons,
  onLessonCompleted,
  onNavigateLesson,
  onNavigateQuiz,
  hasQuiz,
}: LessonViewerProps) {
  const { showToast } = useToast();
  const [submittingLessonId, setSubmittingLessonId] = useState<number | null>(null);
  const [locallyCompletedIds, setLocallyCompletedIds] = useState<Record<number, boolean>>({});

  const isSubmitting = submittingLessonId === lesson.id;
  const completed = lesson.is_completed || !!locallyCompletedIds[lesson.id];

  const currentIndex = allLessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  const handleComplete = async () => {
    if (completed || isSubmitting) return;
    const targetLessonId = lesson.id;
    setSubmittingLessonId(targetLessonId);
    try {
      const res = await completeLesson(targetLessonId, userId);
      setLocallyCompletedIds((prev) => ({ ...prev, [targetLessonId]: true }));
      onLessonCompleted(res);
    } catch (e) {
      console.error(e);
      showToast("単元の完了保存に失敗しました", "error");
    } finally {
      setSubmittingLessonId((cur) => (cur === targetLessonId ? null : cur));
    }
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      {/* 単元ヘッダー */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 to-white dark:from-[#121824] dark:to-[#0e131f]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-2">
            <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 dark:border dark:border-blue-800/60 text-xs font-bold px-2.5 py-1 rounded-md">
              単元 {currentIndex + 1} / {allLessons.length}
            </span>
            <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold flex items-center gap-1">
              {lesson.content_type === "video" && <PlayCircle className="w-3.5 h-3.5 text-red-500" />}
              {lesson.content_type === "slide" && <Presentation className="w-3.5 h-3.5 text-amber-500" />}
              {lesson.content_type === "markdown" && <FileText className="w-3.5 h-3.5 text-blue-500" />}
              {lesson.content_type}
            </span>
          </div>

          {completed ? (
            <span className="inline-flex items-center gap-1.5 bg-green-50 dark:bg-emerald-950/50 text-green-700 dark:text-emerald-300 border border-green-200 dark:border-emerald-800/60 text-xs font-bold px-3 py-1 rounded-full">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
              完了済み
            </span>
          ) : (
            <span className="text-xs text-slate-400 font-medium">未完了</span>
          )}
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{lesson.title}</h2>

        {lesson.linked_skill_item_id && (
          <div className="mt-3 inline-flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300 text-xs px-3 py-1.5 rounded-lg shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>この単元を読了すると、対応するスキルチェック項目が自動加点されます</span>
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
        {lesson.content_body && (
          <MarkdownRenderer
            content={lesson.content_body}
            variant="lesson"
            className="prose prose-slate max-w-none"
          />
        )}
      </div>

      {/* フッターナビゲーション ＆ 完了アクション */}
      <div className="p-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <button
          onClick={() => prevLesson && onNavigateLesson(prevLesson.id)}
          disabled={!prevLesson}
          className={`flex items-center gap-1 text-sm font-medium px-4 py-2 rounded-lg transition-colors ${
            prevLesson
              ? "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
              : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
          前の単元
        </button>

        {/* 完了ボタン */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-center">
          {!completed ? (
            <button
              onClick={handleComplete}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? "保存中..." : "この単元を完了にする"}</span>
            </button>
          ) : (
            <span className="text-xs text-green-700 dark:text-emerald-300 font-bold bg-green-100 dark:bg-emerald-950/60 border border-transparent dark:border-emerald-800/60 px-4 py-2 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
              受講完了済み
            </span>
          )}
        </div>

        {/* 次へ or クイズへ進むボタン */}
        {nextLesson ? (
          <button
            onClick={() => onNavigateLesson(nextLesson.id)}
            className="flex items-center gap-1 text-sm font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 px-4 py-2 rounded-lg transition-colors"
          >
            次の単元
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : hasQuiz && onNavigateQuiz ? (
          <button
            onClick={onNavigateQuiz}
            className="flex items-center gap-1 text-sm font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-transparent dark:border-indigo-800/60 px-4 py-2 rounded-lg transition-colors"
          >
            クイズに挑戦する
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="text-xs text-slate-400 font-medium">最終単元です</div>
        )}
      </div>
    </div>
  );
}
