"use client";

import React from "react";
import { BarChart3, GraduationCap, Trophy } from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import {
  useAnalyticsDashboard,
  AnalyticsKpiGrid,
  OrganizationAnalyticsTab,
  LearningAnalyticsTab,
  KnowledgeAnalyticsTab,
} from "@/features/analytics";

export default function AnalyticsPage() {
  const vm = useAnalyticsDashboard();

  return (
    <RoleGuard
      allow={ROLE_GROUPS.MANAGERS}
      title="アクセス権限がありません"
      description="全社統合アナリティクス・ダッシュボードは、経営陣、人事部門、および管理職（マネージャー / 管理者）ロールのアカウントのみ閲覧可能です。"
    >
      {vm.isLoading || !vm.data ? (
        <div className="flex flex-col items-center justify-center py-32 space-y-4">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-600 dark:text-slate-400 font-medium text-sm">
            全社統合アナリティクスデータを集計中...
          </p>
        </div>
      ) : (
        <div className="space-y-8 pb-16">
          {/* ページヘッダー */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold mb-2">
                <BarChart3 className="w-3.5 h-3.5" />
                Executive &amp; Management Analytics
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                統合アナリティクス・ダッシュボード
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                組織のケイパビリティ充足率、LMS学習カリキュラムの進捗率、および技術ナレッジ貢献度を全社横断で可視化します。
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium">
                集計基準: 全社リアルタイム集計
              </span>
            </div>
          </div>

          <AnalyticsKpiGrid data={vm.data} />

          {/* 3タブ切り替えナビゲーション */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
            <button
              onClick={() => vm.setActiveTab("organization")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                vm.activeTab === "organization"
                  ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/40"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>組織・スキル分析</span>
            </button>

            <button
              onClick={() => vm.setActiveTab("learning")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                vm.activeTab === "learning"
                  ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/40"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>学習進捗・LMS分析</span>
            </button>

            <button
              onClick={() => vm.setActiveTab("knowledge")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                vm.activeTab === "knowledge"
                  ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/40"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>ナレッジ貢献 ＆ 社内表彰</span>
            </button>
          </div>

          {vm.activeTab === "organization" && (
            <OrganizationAnalyticsTab org={vm.data.organization} />
          )}
          {vm.activeTab === "learning" && (
            <LearningAnalyticsTab lrn={vm.data.learning} />
          )}
          {vm.activeTab === "knowledge" && (
            <KnowledgeAnalyticsTab knw={vm.data.knowledge} />
          )}
        </div>
      )}
    </RoleGuard>
  );
}
