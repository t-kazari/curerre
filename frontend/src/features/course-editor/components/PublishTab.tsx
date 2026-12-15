"use client";

import React from "react";
import { AlertCircle, Award, CheckCircle2, RotateCcw } from "lucide-react";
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

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-[#161d2d] rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
      <div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">コース公開前チェックリスト</h3>
        <p className="text-xs text-slate-500 mt-1">
          受講生が快適に学習を完走できるよう、コースの不備を自動検証します。
        </p>
      </div>

      <div className="space-y-3">
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
            hasLessons ? "bg-emerald-50/50 border-emerald-200 text-emerald-900" : "bg-red-50/50 border-red-200 text-red-900"
          }`}
        >
          {hasLessons ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <div className="text-xs">
            <div className="font-bold">単元教材の登録: {course.lessons.length} 件</div>
            <div className="text-slate-500 mt-0.5">
              {hasLessons ? "教材が正しく登録されています" : "単元が1つも登録されていません"}
            </div>
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
            hasQuizData ? "bg-emerald-50/50 border-emerald-200 text-emerald-900" : "bg-red-50/50 border-red-200 text-red-900"
          }`}
        >
          {hasQuizData ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <div className="text-xs">
            <div className="font-bold">修了クイズ設問: {quizCount} 問</div>
            <div className="text-slate-500 mt-0.5">
              {hasQuizData ? "理解度チェッククイズが正しく設定されています" : "クイズ設問が未設定です"}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl border bg-slate-50/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex items-center gap-3.5">
          <Award className="w-5 h-5 text-amber-500 shrink-0" />
          <div className="text-xs">
            <div className="font-bold">
              認定バッジ: {hasBadge ? `${badgeName} (${badgeTier})` : "設定なし"}
            </div>
            <div className="text-slate-500 mt-0.5">
              {hasBadge ? "修了時に自動で認定バッジが授与されます" : "バッジなしコースとして運用されます"}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-slate-500">
          現在のステータス:{" "}
          <span
            className={`font-bold ${
              course.is_archived ? "text-slate-600" : course.is_published ? "text-emerald-600" : "text-amber-600"
            }`}
          >
            {course.is_archived ? "アーカイブ済み (非公開)" : course.is_published ? "全体公開中" : "下書き (受講生非表示)"}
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
                ? "bg-slate-800 hover:bg-slate-900 text-white"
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
