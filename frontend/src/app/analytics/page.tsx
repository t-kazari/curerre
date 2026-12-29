"use client";

import React from "react";
import { BarChart3, GraduationCap, Trophy } from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ErrorState, LoadingState, Tabs, type TabItem } from "@/components/ui";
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
      {vm.isLoading ? (
        <LoadingState
          variant="skeleton"
          message="全社統合アナリティクスデータを集計中..."
        />
      ) : vm.error || !vm.data ? (
        <ErrorState
          title="アナリティクスデータの読み込みに失敗しました"
          description={vm.error || "データを取得できませんでした。"}
          onRetry={() => void vm.loadAnalytics()}
        />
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
                組織のスキル充足率、LMS学習カリキュラムの進捗率、および技術ナレッジ貢献度を全社横断で可視化します。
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
          <Tabs<"organization" | "learning" | "knowledge">
            variant="underline"
            value={vm.activeTab}
            onChange={vm.setActiveTab}
            items={
              [
                {
                  id: "organization",
                  label: "組織・スキル分析",
                  icon: <BarChart3 className="w-4 h-4" />,
                },
                {
                  id: "learning",
                  label: "学習進捗・LMS分析",
                  icon: <GraduationCap className="w-4 h-4" />,
                },
                {
                  id: "knowledge",
                  label: "ナレッジ貢献 ＆ 社内表彰",
                  icon: <Trophy className="w-4 h-4" />,
                },
              ] satisfies TabItem<"organization" | "learning" | "knowledge">[]
            }
          />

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
