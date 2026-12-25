"use client";

import React from "react";
import { ArrowRight, ClipboardCheck, ListChecks } from "lucide-react";
import type { CourseAdminDetail } from "@/lib/api";
import type { QuizEditorState } from "../types";
import { QuizEditorForm } from "./QuizEditorForm";

interface QuizTabProps {
  course: CourseAdminDetail;
  saving: boolean;
  deleting: boolean;
  quizState: QuizEditorState;
  hasSavedCourseQuiz: boolean;
  hasUnsavedChanges: boolean;
  onChangeQuizState: (next: QuizEditorState) => void;
  onSaveQuiz: () => void;
  onDeleteQuiz: () => void;
  onJumpToLessonQuiz: (lessonId: number) => void;
}

export function QuizTab({
  course,
  saving,
  deleting,
  quizState,
  hasSavedCourseQuiz,
  hasUnsavedChanges,
  onChangeQuizState,
  onSaveQuiz,
  onDeleteQuiz,
  onJumpToLessonQuiz,
}: QuizTabProps) {
  const configuredLessonQuizzes = course.lessons.filter((l) => l.has_quiz);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* コース修了テスト編集フォーム */}
      <QuizEditorForm
        mode="course"
        value={quizState}
        onChange={onChangeQuizState}
        onSave={onSaveQuiz}
        onDelete={onDeleteQuiz}
        canDelete={hasSavedCourseQuiz}
        saving={saving}
        deleting={deleting}
        hasUnsavedChanges={hasUnsavedChanges}
        defaultTitlePlaceholder={`${course.title} 修了理解度チェック`}
      />

      {/* 単元確認テスト一覧サマリ（読み取り専用 & 編集ジャンプ導線） */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                単元確認テスト一覧（読み取り専用サマリ）
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                各単元の確認テストは「カリキュラム単元」タブ内の「確認テスト」から編集できます。
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full shrink-0">
            設定済み: {configuredLessonQuizzes.length} / {course.lessons.length} 単元
          </span>
        </div>

        {course.lessons.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            まだ単元が登録されていません。
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {course.lessons.map((lesson, idx) => {
              const hasQuiz = Boolean(lesson.has_quiz);
              const isRequired = Boolean(lesson.quiz_is_required);
              const questionCount = lesson.quiz_question_count ?? 0;

              return (
                <div
                  key={lesson.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {idx + 1}. {lesson.title}
                    </span>
                    {hasQuiz ? (
                      <>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            isRequired
                              ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70"
                              : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70"
                          }`}
                        >
                          <ClipboardCheck className="w-3 h-3" />
                          <span>
                            {isRequired ? "必須Q" : "任意Q"} {questionCount}問
                          </span>
                        </span>
                        {lesson.quiz_passing_percentage != null && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            合格基準 {lesson.quiz_passing_percentage}%
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        確認テストなし
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onJumpToLessonQuiz(lesson.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 border border-indigo-200/80 dark:border-indigo-800/70 transition cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <span>編集へ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
