"use client";

import React from "react";
import Link from "next/link";
import { TrendingUp, Building, Layers, ChevronRight } from "lucide-react";
import type { OrganizationAnalytics } from "@/lib/api";

interface OrganizationAnalyticsTabProps {
  org: OrganizationAnalytics;
}

const CATEGORY_BADGE_PALETTE = [
  "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-100 dark:border-blue-800/60",
  "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-100 dark:border-indigo-800/60",
  "bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border-purple-100 dark:border-purple-800/60",
  "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800/60",
  "bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-100 dark:border-sky-800/60",
  "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-100 dark:border-amber-800/60",
] as const;

export function OrganizationAnalyticsTab({ org }: OrganizationAnalyticsTabProps) {
  const categoryColumns = Array.from(
    new Set(
      Object.values(org.department_skill_averages || {}).flatMap((cats) =>
        Object.keys(cats)
      )
    )
  );

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 職種別要件充足率 ＆ 部署別充足率 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 職種別充足率 */}
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                職種別スキル充足率
              </h2>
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
              <Link
                key={job.job_type_name}
                href={`/admin/matrix?q=${encodeURIComponent(job.job_type_name)}`}
                className="group block p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs space-y-2 hover:bg-slate-100/70 dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700/80 transition-colors"
                title={`スキルマトリクスで「${job.job_type_name}」を絞り込む`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-sm group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {job.job_type_name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      志望者: {job.aspiring_count}名
                    </span>
                    <span className="font-black text-indigo-700 dark:text-indigo-400 text-sm">
                      {job.avg_readiness_pct}%
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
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
              </Link>
            ))}
          </div>
        </div>

        {/* 部署別充足率 ＆ 人数 */}
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                部署別スキル充足率
              </h2>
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
              <Link
                key={dept.department_name}
                href={`/admin/matrix?department=${encodeURIComponent(dept.department_name)}`}
                className="group block p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs space-y-2 hover:bg-slate-100/70 dark:hover:bg-slate-800 hover:border-blue-300 dark:hover:border-blue-700/80 transition-colors"
                title={`スキルマトリクスで「${dept.department_name}」を絞り込む`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {dept.department_name}
                    </span>
                    <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md font-medium">
                      {dept.member_count}名
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-blue-700 dark:text-blue-400 text-sm">
                      {dept.avg_readiness_pct}%
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                  </div>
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
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* 部署別スキルカテゴリ平均テーブル */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            部署別スキルカテゴリ平均水準 (Lv.1〜5)
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          各部署における主要技術・ビジネス領域の平均スキル到達レベル
        </p>

        <div className="overflow-x-auto pt-1">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-800/70">
                <th className="py-3 px-4 font-bold">部署名</th>
                {categoryColumns.map((catName) => (
                  <th key={catName} className="py-3 px-4 font-bold">
                    {catName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {Object.entries(org.department_skill_averages || {}).map(
                ([dept, cats]) => (
                  <tr
                    key={dept}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-extrabold text-slate-900 dark:text-slate-100">
                      {dept}
                    </td>
                    {categoryColumns.map((catName, idx) => {
                      const badgeClass =
                        CATEGORY_BADGE_PALETTE[idx % CATEGORY_BADGE_PALETTE.length];
                      const avgLevel = cats[catName] ?? 1.0;
                      return (
                        <td key={catName} className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 font-bold px-2.5 py-1 rounded-md border ${badgeClass}`}
                          >
                            Lv.{avgLevel}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 全社スキル別保有状況 ＆ 分布ヒストグラム */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            全社スキル別保有状況 ＆ レベル分布ヒストグラム
          </h2>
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
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                    {sk.skill_name}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2">
                    ({sk.category_name})
                  </span>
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
                      <div className="font-bold text-slate-800 dark:text-slate-100 text-xs mt-0.5">
                        {count}名
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
