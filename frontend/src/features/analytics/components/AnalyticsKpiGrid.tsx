"use client";

import React from "react";
import {
  Users,
  Heart,
  GraduationCap,
  Award,
  BookOpen,
  FileText,
} from "lucide-react";
import type { AnalyticsDashboardResponse } from "@/lib/api";

interface AnalyticsKpiGridProps {
  data: AnalyticsDashboardResponse;
}

export function AnalyticsKpiGrid({ data }: AnalyticsKpiGridProps) {
  const { organization: org, learning: lrn, knowledge: knw } = data;
  const totalKnowledgeCount = knw.total_articles + knw.total_snippets;
  const totalInteractionCount = org.total_gratitude_badges + knw.total_likes;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
      {/* KPI 1 */}
      <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            全従業員数
          </span>
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
          {org.total_employees}{" "}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            名
          </span>
        </div>
        <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1">
          <span>
            メンター {org.total_mentors}名 (
            {Math.round((org.total_mentors / (org.total_employees || 1)) * 100)}
            %)
          </span>
        </div>
      </div>

      {/* KPI 2 */}
      <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            コース受講数
          </span>
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
          {lrn.total_enrollments}{" "}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            件
          </span>
        </div>
        <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium mt-1">
          修了済み: {lrn.total_completions} 件
        </div>
      </div>

      {/* KPI 3 */}
      <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            コース修了率
          </span>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <GraduationCap className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
          {lrn.overall_completion_rate_pct}
          <span className="text-sm font-bold">%</span>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
          全トラック平均
        </div>
      </div>

      {/* KPI 4 */}
      <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-amber-300 dark:hover:border-amber-700 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            認定バッジ授与
          </span>
          <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Award className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
          {lrn.total_badges_earned}{" "}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            個
          </span>
        </div>
        <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1">
          LMSスキル合格証
        </div>
      </div>

      {/* KPI 5 */}
      <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-purple-300 dark:hover:border-purple-700 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            共有ナレッジ
          </span>
          <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
          {totalKnowledgeCount}{" "}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            件
          </span>
        </div>
        <div className="text-[11px] text-purple-600 dark:text-purple-400 font-medium mt-1">
          記事 {knw.total_articles} / コード {knw.total_snippets}
        </div>
      </div>

      {/* KPI 6 */}
      <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-rose-300 dark:hover:border-rose-700 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            称賛 ＆ いいね
          </span>
          <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
          </div>
        </div>
        <div className="text-2xl font-black text-rose-700 dark:text-rose-400">
          {totalInteractionCount}{" "}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            件
          </span>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
          感謝 {org.total_gratitude_badges} / LGTM {knw.total_likes}
        </div>
      </div>
    </div>
  );
}
