"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, RotateCcw } from "lucide-react";
import type { CourseAdminDetail } from "@/lib/api";

interface CourseEditorHeaderProps {
  course: CourseAdminDetail;
  onTogglePublish: () => void;
  onUnarchive: () => void;
}

export function CourseEditorHeader({
  course,
  onTogglePublish,
  onUnarchive,
}: CourseEditorHeaderProps) {
  return (
    <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 sticky top-16 z-40 px-4 sm:px-8 py-3.5 shadow-xs">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/courses"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="コース一覧へ戻る"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>コース管理 (CMS)</span>
              <span>/</span>
              <span className="text-slate-800 dark:text-slate-200 font-bold truncate max-w-xs">{course.title}</span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
              {course.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {course.is_archived ? (
            <button
              type="button"
              onClick={onUnarchive}
              className="bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition border border-amber-300 dark:border-amber-800 cursor-pointer shadow-xs"
              title="アーカイブを解除して下書きに復元"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>アーカイブ解除（復元）</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {course.is_published ? "公開中" : "下書き"}
              </span>
              <button
                type="button"
                onClick={onTogglePublish}
                className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  course.is_published ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    course.is_published ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          )}

          <Link
            href={`/courses/${course.id}`}
            target="_blank"
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-2 rounded-xl flex items-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>受講プレビュー</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
