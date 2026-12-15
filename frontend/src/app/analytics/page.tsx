"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useCurrentUser } from "@/context/UserContext";
import {
  fetchAnalyticsDashboard,
  AnalyticsDashboardResponse,
} from "@/lib/api";
import {
  BarChart3,
  Users,
  Sparkles,
  Heart,
  TrendingUp,
  ShieldAlert,
  Layers,
  Building,
  GraduationCap,
  Award,
  BookOpen,
  Trophy,
  Crown,
  ThumbsUp,
  FileText,
  Code,
  Flame,
  CheckCircle2,
  Medal,
  Eye,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";

type TabKey = "organization" | "learning" | "knowledge";

export default function AnalyticsPage() {
  const { currentUser } = useCurrentUser();
  const [data, setData] = useState<AnalyticsDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("organization");

  const loadAnalytics = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const res = await fetchAnalyticsDashboard(currentUser.id);
      setData(res);
    } catch (e) {
      console.error("Failed to load analytics dashboard:", e);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const hasAccess = currentUser?.role === "admin" || currentUser?.role === "manager";

  if (!hasAccess) {
    return (
      <div className="bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/70 rounded-2xl p-10 text-center max-w-xl mx-auto mt-16 shadow-sm">
        <div className="w-16 h-16 bg-red-100 dark:bg-rose-950/70 text-red-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-red-900 dark:text-rose-200 mb-2">アクセス権限がありません</h2>
        <p className="text-sm text-red-700 dark:text-rose-300 leading-relaxed mb-4">
          全社統合アナリティクス・ダッシュボードは、経営陣、人事部門、および管理職（マネージャー / 管理者）ロールのアカウントのみ閲覧可能です。
        </p>
        <div className="bg-white/80 dark:bg-slate-900/80 p-3 rounded-lg border border-red-200 dark:border-red-900 text-xs text-slate-600 dark:text-slate-300">
          画面上部のデモ用アカウント切替バーから<strong>「山田 課長（管理職）」</strong>または<strong>「高橋 管理者（管理者）」</strong>を選択してお試しください。
        </div>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-600 dark:text-slate-400 font-medium text-sm">全社統合アナリティクスデータを集計中...</p>
      </div>
    );
  }

  const { organization: org, learning: lrn, knowledge: knw } = data;

  // 6連KPIの数値算出
  const totalKnowledgeCount = knw.total_articles + knw.total_snippets;
  const totalInteractionCount = org.total_gratitude_badges + knw.total_likes;

  // 表彰台トップ3
  const top1 = knw.top_contributors[0];
  const top2 = knw.top_contributors[1];
  const top3 = knw.top_contributors[2];

  return (
    <div className="space-y-8 pb-16">
      {/* ページヘッダー */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold mb-2">
            <BarChart3 className="w-3.5 h-3.5" />
            Executive & Management Analytics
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

      {/* 6連KPIサマリーカード */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* KPI 1 */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">全従業員数</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {org.total_employees} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">名</span>
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1">
            <span>メンター {org.total_mentors}名 ({Math.round((org.total_mentors / (org.total_employees || 1)) * 100)}%)</span>
          </div>
        </div>

        {/* KPI 2 */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">コース受講数</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {lrn.total_enrollments} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">件</span>
          </div>
          <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium mt-1">
            修了済み: {lrn.total_completions} 件
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">コース修了率</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
            {lrn.overall_completion_rate_pct}<span className="text-sm font-bold">%</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
            全トラック平均
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-amber-300 dark:hover:border-amber-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">認定バッジ授与</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {lrn.total_badges_earned} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">個</span>
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1">
            LMSスキル合格証
          </div>
        </div>

        {/* KPI 5 */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-purple-300 dark:hover:border-purple-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">共有ナレッジ</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {totalKnowledgeCount} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">件</span>
          </div>
          <div className="text-[11px] text-purple-600 dark:text-purple-400 font-medium mt-1">
            記事 {knw.total_articles} / コード {knw.total_snippets}
          </div>
        </div>

        {/* KPI 6 */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-rose-300 dark:hover:border-rose-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">称賛 ＆ いいね</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-400">
            {totalInteractionCount} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">件</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
            感謝 {org.total_gratitude_badges} / LGTM {knw.total_likes}
          </div>
        </div>
      </div>

      {/* 3タブ切り替えナビゲーション */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <button
          onClick={() => setActiveTab("organization")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "organization"
              ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/40"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>組織・スキル分析</span>
        </button>

        <button
          onClick={() => setActiveTab("learning")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "learning"
              ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/40"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60"
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>学習進捗・LMS分析</span>
        </button>

        <button
          onClick={() => setActiveTab("knowledge")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "knowledge"
              ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/40"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60"
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>ナレッジ貢献 ＆ 社内表彰</span>
        </button>
      </div>

      {/* ========================================== */}
      {/* タブ 1: 組織・スキル分析 */}
      {/* ========================================== */}
      {activeTab === "organization" && (
        <div className="space-y-8 animate-fadeIn">
          {/* 職種別要件充足率 ＆ 部署別充足率 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 職種別充足率 */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">職種別ケイパビリティ充足率</h2>
                </div>
                <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800/60 font-semibold px-2 py-0.5 rounded">
                  目標レベル対比
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                各目標職種を志望する社員群の、必要スキル項目（ベンチマーク）達成率の全社平均
              </p>

              <div className="space-y-3 pt-2">
                {org.job_capabilities.map((job) => (
                  <div
                    key={job.job_type_name}
                    className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs space-y-2 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{job.job_type_name}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">志望者: {job.aspiring_count}名</span>
                        <span className="font-black text-indigo-700 dark:text-indigo-400 text-sm">{job.avg_readiness_pct}%</span>
                      </div>
                    </div>

                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          job.avg_readiness_pct >= 80
                            ? "bg-emerald-500"
                            : job.avg_readiness_pct >= 50
                            ? "bg-indigo-600"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${job.avg_readiness_pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 部署別充足率 ＆ 人数 */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">部署別ケイパビリティ充足度</h2>
                </div>
                <span className="text-xs bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/60 font-semibold px-2 py-0.5 rounded">
                  組織比較
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                所属社員数と、各メンバーの目標職種に対する平均スキル充足水準
              </p>

              <div className="space-y-3 pt-2">
                {org.department_readiness.map((dept) => (
                  <div
                    key={dept.department_name}
                    className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs space-y-2 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{dept.department_name}</span>
                        <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md font-medium">
                          {dept.member_count}名
                        </span>
                      </div>
                      <span className="font-black text-blue-700 dark:text-blue-400 text-sm">{dept.avg_readiness_pct}%</span>
                    </div>

                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          dept.avg_readiness_pct >= 80
                            ? "bg-emerald-500"
                            : dept.avg_readiness_pct >= 50
                            ? "bg-blue-600"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${dept.avg_readiness_pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 部署別スキルカテゴリ平均テーブル */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">部署別スキルカテゴリ平均水準 (Lv.1〜5)</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              各部署における主要技術・ビジネス領域の平均スキル到達レベル
            </p>

            <div className="overflow-x-auto pt-1">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-800/70">
                    <th className="py-3 px-4 font-bold">部署名</th>
                    <th className="py-3 px-4 font-bold">プログラミング言語</th>
                    <th className="py-3 px-4 font-bold">クラウド & インフラ</th>
                    <th className="py-3 px-4 font-bold">上流 & ビジネス</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {Object.entries(org.department_skill_averages).map(([dept, cats]) => (
                    <tr key={dept} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3.5 px-4 font-extrabold text-slate-900 dark:text-slate-100">{dept}</td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-bold px-2.5 py-1 rounded-md border border-blue-100 dark:border-blue-800/60">
                          Lv.{cats["プログラミング言語"] || 1.0}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-bold px-2.5 py-1 rounded-md border border-indigo-100 dark:border-indigo-800/60">
                          Lv.{cats["クラウド & インフラ"] || 1.0}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 font-bold px-2.5 py-1 rounded-md border border-purple-100 dark:border-purple-800/60">
                          Lv.{cats["上流 & ビジネス"] || 1.0}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 全社スキル別保有状況 ＆ 分布ヒストグラム */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">全社スキル別保有状況 ＆ レベル分布ヒストグラム</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              全8スキルの全社平均レベルおよび各レベル（Lv.1〜5）の社員数分布
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {org.skill_distributions.map((sk) => (
                <div
                  key={sk.skill_name}
                  className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs space-y-2.5 hover:border-slate-300 dark:hover:border-slate-600 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{sk.skill_name}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2">({sk.category_name})</span>
                    </div>
                    <span className="font-extrabold text-indigo-700 dark:text-indigo-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 rounded-md shadow-2xs">
                      全社平均: Lv.{sk.avg_level}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] pt-1">
                    {[1, 2, 3, 4, 5].map((lvl) => {
                      const count = sk.level_counts[lvl] || 0;
                      return (
                        <div
                          key={lvl}
                          className="flex-1 text-center bg-white dark:bg-slate-900/90 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-2xs"
                        >
                          <div className="font-semibold text-slate-400">Lv.{lvl}</div>
                          <div className="font-bold text-slate-800 dark:text-slate-100 text-xs mt-0.5">{count}名</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* タブ 2: 学習進捗・LMS分析 */}
      {/* ========================================== */}
      {activeTab === "learning" && (
        <div className="space-y-8 animate-fadeIn">
          {/* 学習トラック別 進捗サマリー */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <span>体系化学習トラック別 修了状況</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  キャリア目標別の体系化トラックの構成コース数と平均受講修了率
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {lrn.track_analytics.map((tr) => (
                <div
                  key={tr.track_id}
                  className="bg-white dark:bg-[#121824] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-sm transition-all space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800/60">
                      {tr.courses_count} コース構成
                    </span>
                    <span className="text-base font-black text-indigo-700 dark:text-indigo-400">{tr.avg_completion_pct}%</span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-1">{tr.track_title}</h3>
                  </div>

                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-500"
                      style={{ width: `${tr.avg_completion_pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* コース別受講・修了ランキングテーブル */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <span>コース別受講・修了実績分析</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  各コースの受講者数、修了人数、修了率、および授与された認定バッジ数
                </p>
              </div>
              <Link
                href="/admin/courses"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1"
              >
                <span>コースCMS管理へ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-800/70">
                    <th className="py-3 px-3 font-bold">コース名</th>
                    <th className="py-3 px-3 font-bold">トラック</th>
                    <th className="py-3 px-3 font-bold">難易度</th>
                    <th className="py-3 px-3 font-bold">受講数</th>
                    <th className="py-3 px-3 font-bold">修了数</th>
                    <th className="py-3 px-3 font-bold min-w-[140px]">修了率 (%)</th>
                    <th className="py-3 px-3 font-bold">授与バッジ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lrn.course_rankings.map((c) => (
                    <tr key={c.course_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3.5 px-3">
                        <Link
                          href={`/courses/${c.course_id}`}
                          className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors line-clamp-1"
                        >
                          {c.course_title}
                        </Link>
                        {c.skill_name && (
                          <span className="text-[10px] text-slate-400">対象スキル: {c.skill_name}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300 font-medium">
                        {c.track_title || "単体コース"}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            c.difficulty_level === "beginner"
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60"
                              : c.difficulty_level === "advanced"
                              ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60"
                              : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60"
                          }`}
                        >
                          {c.difficulty_level}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                        {c.enrolled_count} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">名</span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-emerald-700 dark:text-emerald-400">
                        {c.completed_count} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">名</span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-extrabold text-slate-800 dark:text-slate-200">{c.completion_rate_pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700/80 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${c.completion_rate_pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        {c.badge_name ? (
                          <div className="flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                            <Award className="w-3.5 h-3.5 text-amber-500" />
                            <span>{c.badge_awarded_count} 個</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* タブ 3: ナレッジ貢献 ＆ 社内表彰 */}
      {/* ========================================== */}
      {activeTab === "knowledge" && (
        <div className="space-y-8 animate-fadeIn">
          {/* 部門別 MVP ハイライトカード */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* MVP 1: 最多投稿 */}
            <div className="bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-950/60 dark:to-purple-950/50 p-5 rounded-2xl border border-indigo-100 dark:border-indigo-800/60 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                  ナレッジ最多投稿 MVP
                </span>
                <Crown className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-slate-100">
                {knw.mvp_author_name || "該当なし"}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                技術ナレッジ記事を最も多く社内に発信し、学習の循環を牽引
              </p>
            </div>

            {/* MVP 2: 最多LGTM */}
            <div className="bg-gradient-to-br from-rose-50 to-pink-50 dark:from-rose-950/60 dark:to-pink-950/50 p-5 rounded-2xl border border-rose-100 dark:border-rose-800/60 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-rose-200 dark:border-rose-800">
                  最多LGTM賞（高品質発信）
                </span>
                <Flame className="w-5 h-5 text-rose-500 dark:text-rose-400" />
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-slate-100">
                {knw.mvp_likes_name || "該当なし"}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                同僚から最も多くの共感といいねを獲得した高品質な発信者
              </p>
            </div>

            {/* MVP 3: スニペット職人 */}
            <div className="bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/60 dark:to-yellow-950/40 p-5 rounded-2xl border border-amber-100 dark:border-amber-800/60 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                  コードスニペット貢献 MVP
                </span>
                <Code className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-slate-100">
                {knw.mvp_snippet_name || "該当なし"}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                再利用性の高い実践コードスニペットを数多く共有
              </p>
            </div>
          </div>

          {/* 表彰台グラフィック演出 (Podium UI) */}
          <div className="bg-gradient-to-b from-slate-900 to-indigo-950 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
            <div className="text-center max-w-md mx-auto mb-8">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-bold mb-2 border border-amber-400/30">
                <Trophy className="w-3.5 h-3.5" />
                Knowledge Contribution Awards
              </div>
              <h2 className="text-2xl font-black tracking-tight">社内ナレッジ貢献 表彰台</h2>
              <p className="text-xs text-slate-300 mt-1">
                記事投稿（10pt）+ いいね獲得（2pt）+ スニペット共有（5pt）の総合スコア
              </p>
            </div>

            {/* 表彰台 3本柱 */}
            <div className="grid grid-cols-3 gap-2 sm:gap-6 items-end max-w-2xl mx-auto pt-6">
              {/* 第2位 (Silver - 左) */}
              <div className="flex flex-col items-center">
                {top2 ? (
                  <div className="text-center mb-3 space-y-1">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-300 text-slate-800 font-extrabold flex items-center justify-center mx-auto border-2 border-slate-200 shadow-md text-base sm:text-lg">
                      {top2.name.charAt(0)}
                    </div>
                    <div className="font-bold text-xs sm:text-sm text-slate-100">{top2.name}</div>
                    <div className="text-[10px] text-slate-400">{top2.department || "社内"}</div>
                    <div className="inline-block bg-slate-700/80 px-2 py-0.5 rounded text-[11px] font-black text-slate-200 border border-slate-600">
                      {top2.contribution_score} pt
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 mb-3">-</div>
                )}
                <div className="w-full bg-gradient-to-t from-slate-700 to-slate-500 rounded-t-2xl h-28 sm:h-36 flex flex-col items-center justify-center border-t-2 border-slate-300 shadow-lg">
                  <Medal className="w-6 h-6 text-slate-200 mb-1" />
                  <span className="text-xl sm:text-2xl font-black text-slate-100">2nd</span>
                  <span className="text-[10px] text-slate-300 font-semibold">SILVER</span>
                </div>
              </div>

              {/* 第1位 (Gold - 中央・最高峰) */}
              <div className="flex flex-col items-center">
                {top1 ? (
                  <div className="text-center mb-3 space-y-1">
                    <Crown className="w-6 h-6 text-amber-400 mx-auto animate-bounce" />
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 text-amber-950 font-black flex items-center justify-center mx-auto border-3 border-amber-200 shadow-lg text-lg sm:text-xl">
                      {top1.name.charAt(0)}
                    </div>
                    <div className="font-extrabold text-sm sm:text-base text-amber-300">{top1.name}</div>
                    <div className="text-[10px] text-slate-300">{top1.department || "社内"}</div>
                    <div className="inline-block bg-amber-500/30 px-3 py-0.5 rounded text-xs font-black text-amber-200 border border-amber-400/40">
                      {top1.contribution_score} pt
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 mb-3">-</div>
                )}
                <div className="w-full bg-gradient-to-t from-amber-600 to-amber-400 rounded-t-2xl h-36 sm:h-48 flex flex-col items-center justify-center border-t-4 border-yellow-200 shadow-2xl">
                  <Trophy className="w-8 h-8 text-amber-950 mb-1" />
                  <span className="text-2xl sm:text-3xl font-black text-amber-950">1st</span>
                  <span className="text-[11px] text-amber-950 font-black tracking-wider">CHAMPION</span>
                </div>
              </div>

              {/* 第3位 (Bronze - 右) */}
              <div className="flex flex-col items-center">
                {top3 ? (
                  <div className="text-center mb-3 space-y-1">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-amber-800 text-amber-100 font-extrabold flex items-center justify-center mx-auto border-2 border-amber-700 shadow-md text-base sm:text-lg">
                      {top3.name.charAt(0)}
                    </div>
                    <div className="font-bold text-xs sm:text-sm text-slate-100">{top3.name}</div>
                    <div className="text-[10px] text-slate-400">{top3.department || "社内"}</div>
                    <div className="inline-block bg-slate-700/80 px-2 py-0.5 rounded text-[11px] font-black text-amber-300 border border-amber-900/60">
                      {top3.contribution_score} pt
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 mb-3">-</div>
                )}
                <div className="w-full bg-gradient-to-t from-amber-900 to-amber-700 rounded-t-2xl h-20 sm:h-28 flex flex-col items-center justify-center border-t-2 border-amber-600 shadow-lg">
                  <Award className="w-5 h-5 text-amber-300 mb-0.5" />
                  <span className="text-lg sm:text-xl font-black text-amber-200">3rd</span>
                  <span className="text-[10px] text-amber-300 font-semibold">BRONZE</span>
                </div>
              </div>
            </div>
          </div>

          {/* 総合貢献度ランキングテーブル */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>全社ナレッジ貢献度ランキング</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                全社員の投稿実績、スニペット共有数、同僚からのいいね数および総合貢献スコア一覧
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-800/70">
                    <th className="py-3 px-3 font-bold w-14">順位</th>
                    <th className="py-3 px-3 font-bold">社員名</th>
                    <th className="py-3 px-3 font-bold">部署 / 役職</th>
                    <th className="py-3 px-3 font-bold">記事投稿</th>
                    <th className="py-3 px-3 font-bold">スニペット</th>
                    <th className="py-3 px-3 font-bold">獲得いいね</th>
                    <th className="py-3 px-3 font-bold">総閲覧数</th>
                    <th className="py-3 px-3 font-bold text-right">貢献スコア</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {knw.top_contributors.map((c) => (
                    <tr key={c.user_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3.5 px-3">
                        {c.rank === 1 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-black text-xs border border-amber-300 dark:border-amber-700/70">
                            1
                          </span>
                        ) : c.rank === 2 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-black text-xs border border-slate-300 dark:border-slate-600">
                            2
                          </span>
                        ) : c.rank === 3 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-800/20 dark:bg-amber-900/50 text-amber-900 dark:text-amber-300 font-black text-xs border border-amber-700/30 dark:border-amber-700/60">
                            3
                          </span>
                        ) : (
                          <span className="font-bold text-slate-500 dark:text-slate-400 ml-1.5">{c.rank}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-extrabold text-slate-900 dark:text-slate-100">{c.name}</div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300">
                        <div>{c.department || "未配属"}</div>
                        <div className="text-[10px] text-slate-400">{c.role}</div>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-800 dark:text-slate-200">
                        {c.articles_count} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">本</span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-800 dark:text-slate-200">
                        {c.snippets_count} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">個</span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-rose-600 dark:text-rose-400">
                        {c.likes_received} <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">件</span>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300">
                        {c.views_received} <span className="text-[10px] text-slate-400">views</span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <span className="inline-block bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black px-3 py-1 rounded-lg border border-indigo-100 dark:border-indigo-800/60 text-sm">
                          {c.contribution_score} <span className="text-[10px] font-normal">pt</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 人気記事ランキング Top 10 */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Flame className="w-5 h-5 text-rose-500" />
                  <span>社内人気技術記事 Top 10</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  いいね数・閲覧数が高く、社内エンジニアから支持を集めている記事
                </p>
              </div>
              <Link
                href="/knowledge"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1"
              >
                <span>ナレッジ広場へ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              {knw.popular_articles.map((art, idx) => (
                <div
                  key={art.id}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 transition-all text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 text-center font-black text-slate-400 text-sm">#{idx + 1}</span>
                    <div>
                      <Link
                        href={`/knowledge/articles/${art.id}`}
                        className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 text-sm line-clamp-1 transition-colors"
                      >
                        {art.title}
                      </Link>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>執筆者: {art.author_name}</span>
                        {art.skill_name && (
                          <>
                            <span>•</span>
                            <span className="text-indigo-600 dark:text-indigo-400 font-medium">#{art.skill_name}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                      <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                      <span>{art.likes_count}</span>
                    </div>
                    <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{art.views_count}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
