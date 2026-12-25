"use client";

import React from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
} from "lucide-react";
import type { CourseAdminDetail } from "@/lib/api";
import type { BadgeTier } from "../types";

interface PublishTabProps {
  course: CourseAdminDetail;
  quizCount: number;
  hasBadge: boolean;
  badgeName: string;
  badgeTier: BadgeTier;
  onTogglePublish: () => void;
  onUnarchive: () => void;
}

export function PublishTab({
  course,
  quizCount,
  hasBadge,
  badgeName,
  badgeTier,
  onTogglePublish,
  onUnarchive,
}: PublishTabProps) {
  const hasLessons = (course.lessons.length || 0) > 0;
  const hasQuizData = quizCount > 0;
  const lessonQuizList = course.lessons.filter((l) => l.has_quiz);
  const requiredLessonQuizCount = lessonQuizList.filter(
    (l) => l.quiz_is_required
  ).length;
  const optionalLessonQuizCount = lessonQuizList.length - requiredLessonQuizCount;
  const totalLessonQuizQuestions = lessonQuizList.reduce(
    (acc, l) => acc + (l.quiz_question_count ?? 0),
    0
  );

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-[#161d2d] rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
      <div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          コース公開前チェックリスト
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          受講生が快適に学習を完走できるよう、コースの構成状況を確認します。
        </p>
      </div>

      <div className="space-y-3">
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
            hasLessons
              ? "bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200"
              : "bg-red-50/50 dark:bg-red-950/30 border-red-200 dark:border-red-800/70 text-red-900 dark:text-red-200"
          }`}
        >
          {hasLessons ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <div className="text-xs">
            <div className="font-bold">
              単元教材の登録: {course.lessons.length} 件
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
              {hasLessons
                ? "教材が正しく登録されています"
                : "単元が1つも登録されていません"}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl border bg-slate-50/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex items-center gap-3.5">
          <ClipboardCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div className="text-xs">
            <div className="font-bold">
              単元確認テスト: {lessonQuizList.length} 単元（計{" "}
              {totalLessonQuizQuestions} 問）
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
              {lessonQuizList.length > 0
                ? `必須テスト ${requiredLessonQuizCount} 単元 / 任意テスト ${optionalLessonQuizCount} 単元`
                : "単元確認テストは設定されていません（任意）"}
            </div>
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
            hasQuizData
              ? "bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200"
              : "bg-amber-50/60 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200"
          }`}
        >
          {hasQuizData ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <div className="text-xs">
            <div className="font-bold">修了テスト設問: {quizCount} 問</div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
              {hasQuizData
                ? "修了理解度チェックテストが設定されています"
                : "修了テストは未設定です（全単元完了＆必須単元テスト合格でコース修了となります）"}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl border bg-slate-50/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex items-center gap-3.5">
          <Award className="w-5 h-5 text-amber-500 shrink-0" />
          <div className="text-xs">
            <div className="font-bold">
              認定バッジ: {hasBadge ? `${badgeName} (${badgeTier})` : "設定なし"}
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
              {hasBadge
                ? "修了時に自動で認定バッジが授与されます"
                : "バッジなしコースとして運用されます"}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          現在のステータス:{" "}
          <span
            className={`font-bold ${
              course.is_archived
                ? "text-slate-600 dark:text-slate-300"
                : course.is_published
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
            }`}
          >
            {course.is_archived
              ? "アーカイブ済み (非公開)"
              : course.is_published
                ? "全体公開中"
                : "下書き (受講生非表示)"}
          </span>
        </div>

        {course.is_archived ? (
          <button
            type="button"
            onClick={onUnarchive}
            className="px-6 py-3 rounded-xl font-bold text-xs shadow-md transition flex items-center gap-2 cursor-pointer bg-amber-600 hover:bg-amber-700 text-white"
          >
            <RotateCcw className="w-4 h-4" />
            <span>アーカイブを解除して下書きに復元する</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onTogglePublish}
            className={`px-6 py-3 rounded-xl font-bold text-xs shadow-md transition flex items-center gap-2 cursor-pointer ${
              course.is_published
                ? "bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white"
                : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white"
            }`}
          >
            {course.is_published ? (
              <>
                <AlertCircle className="w-4 h-4" />
                <span>コースを下書きに戻す</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>今すぐコースを全体公開する</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
