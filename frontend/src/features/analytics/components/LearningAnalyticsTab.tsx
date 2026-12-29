"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  Award,
  ExternalLink,
} from "lucide-react";
import type { LearningAnalytics } from "@/lib/api";

interface LearningAnalyticsTabProps {
  lrn: LearningAnalytics;
}

export function LearningAnalyticsTab({ lrn }: LearningAnalyticsTabProps) {
  return (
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
                <span className="text-base font-black text-indigo-700 dark:text-indigo-400">
                  {tr.avg_completion_pct}%
                </span>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                  {tr.track_title}
                </h3>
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
            <span>コース編集・管理へ</span>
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
                <tr
                  key={c.course_id}
                  className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-3.5 px-3">
                    <Link
                      href={`/courses/${c.course_id}`}
                      className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors line-clamp-1"
                    >
                      {c.course_title}
                    </Link>
                    {c.skill_name && (
                      <span className="text-[10px] text-slate-400">
                        対象スキル: {c.skill_name}
                      </span>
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
                      {c.difficulty_level === "beginner"
                        ? "初級"
                        : c.difficulty_level === "intermediate"
                        ? "中級"
                        : c.difficulty_level === "advanced"
                        ? "上級"
                        : c.difficulty_level}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                    {c.enrolled_count}{" "}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      名
                    </span>
                  </td>
                  <td className="py-3.5 px-3 font-bold text-emerald-700 dark:text-emerald-400">
                    {c.completed_count}{" "}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      名
                    </span>
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-extrabold text-slate-800 dark:text-slate-200">
                          {c.completion_rate_pct}%
                        </span>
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
  );
}
