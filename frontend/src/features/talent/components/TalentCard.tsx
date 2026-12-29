"use client";

import React from "react";
import Link from "next/link";
import {
  Sparkles,
  MessageSquare,
  Award,
  ChevronRight,
  FileText,
  Briefcase,
  Target,
} from "lucide-react";
import type { UserPublicProfile } from "@/lib/api";
import { AVAILABILITY_META } from "@/components/projects/projectConstants";

interface TalentCardProps {
  user: UserPublicProfile;
  onSelect: (user: UserPublicProfile) => void;
  selectable?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (userId: number) => void;
}

export function TalentCard({
  user,
  onSelect,
  selectable = false,
  isSelected = false,
  onToggleSelect,
}: TalentCardProps) {
  return (
    <div
      className={`bg-white dark:bg-[#121824] rounded-xl border shadow-xs hover:shadow-md transition-all p-6 flex flex-col justify-between ${
        isSelected
          ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/20"
          : "border-slate-200/80 dark:border-slate-800"
      }`}
    >
      <div>
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            {selectable && onToggleSelect && (
              <label
                className="flex items-center shrink-0 cursor-pointer"
                title="営業提案ZIP対象に選択"
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleSelect(user.id)}
                  aria-label={`${user.name} を営業提案カートに追加`}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
              </label>
            )}
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-slate-700 to-slate-900 text-white font-bold text-lg flex items-center justify-center shrink-0">
              {user.name.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base truncate">
                {user.name}
              </h3>
              {user.name_kana && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {user.name_kana}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.department || "未設定"}
              </p>
            </div>
          </div>
          {user.is_mentor && (
            <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
              <Sparkles className="w-3 h-3 text-emerald-500" />
              メンター可
            </span>
          )}
        </div>

        {/* キャリア志向・目標 */}
        {user.target_career_notes && (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/60 line-clamp-2 mb-3">
            {user.target_career_notes}
          </p>
        )}

        {/* 参画状況・稼働率サマリ（営業・管理職・管理者・本人のみ表示） */}
        {user.assignment_summary && (
          <div className="mb-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <Briefcase className="w-3 h-3 text-indigo-500" />
                稼働 {user.assignment_summary.total_allocation_pct}%
              </span>
              <div className="flex items-center gap-1">
                <span
                  className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${
                    (
                      AVAILABILITY_META[
                        user.assignment_summary.availability_status
                      ] || AVAILABILITY_META.bench
                    ).badgeClass
                  }`}
                >
                  {
                    (
                      AVAILABILITY_META[
                        user.assignment_summary.availability_status
                      ] || AVAILABILITY_META.bench
                    ).label
                  }
                </span>
                {user.assignment_summary.is_releasing_soon && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                    終了間近
                  </span>
                )}
              </div>
            </div>
            {user.assignment_summary.active_projects.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {user.assignment_summary.active_projects
                  .slice(0, 2)
                  .map((ap) => (
                    <span
                      key={ap.assignment_id}
                      className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 truncate max-w-full"
                    >
                      {ap.importance ? `[${ap.importance}] ` : ""}
                      {ap.account_name ? `${ap.account_name} / ` : ""}
                      {ap.project_name} ({ap.allocation_percentage}%)
                    </span>
                  ))}
                {user.assignment_summary.active_projects.length > 2 && (
                  <span className="text-[10px] text-slate-400">
                    +{user.assignment_summary.active_projects.length - 2}件
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* 主要スキルレベル */}
        <div className="space-y-1.5 mb-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            主要スキルレベル:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {user.skills.slice(0, 6).map((sk) => (
              <span
                key={sk.skill_id}
                className={`text-xs px-2 py-0.5 rounded-md font-medium flex items-center gap-1 ${
                  sk.level >= 4
                    ? "bg-blue-600 text-white"
                    : sk.level >= 3
                    ? "bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                }`}
              >
                <span>{sk.skill_name}</span>
                <span className="opacity-80 text-xs">Lv.{sk.level}</span>
              </span>
            ))}
          </div>
        </div>

        {/* 資格バッジ */}
        {user.certifications.length > 0 && (
          <div className="space-y-1.5 mb-3">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Award className="w-3 h-3 text-amber-500" /> 保有資格 (
              {user.certifications.length}):
            </div>
            <div className="flex flex-wrap gap-1">
              {user.certifications.slice(0, 2).map((c) => (
                <span
                  key={c.id}
                  className="text-[11px] bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded"
                >
                  {c.name}
                </span>
              ))}
              {user.certifications.length > 2 && (
                <span className="text-xs text-slate-400 self-center">
                  +{user.certifications.length - 2}件
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* フッターアクション */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 mt-2">
        {(selectable || user.can_view_career_sheet) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectable && (
              <Link
                href="/projects?tab=projects"
                className="text-[11px] bg-slate-50 dark:bg-slate-900/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 font-semibold px-2.5 py-1 rounded-md inline-flex items-center gap-1 transition-colors"
              >
                <Briefcase className="w-3 h-3" />
                <span>案件へアサイン</span>
              </Link>
            )}
            <Link
              href={`/growth?userId=${user.id}`}
              className="text-[11px] bg-slate-50 dark:bg-slate-900/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 font-semibold px-2.5 py-1 rounded-md inline-flex items-center gap-1 transition-colors"
            >
              <Target className="w-3 h-3" />
              <span>1on1・目標</span>
            </Link>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap">
          {user.teams_id ? (
            <a
              href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(user.teams_id)}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors border border-transparent dark:border-indigo-800/60"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Teams</span>
            </a>
          ) : (
            <span className="text-xs text-slate-400">Teams未登録</span>
          )}

          <div className="flex items-center gap-2">
            {user.can_view_career_sheet && (
              <Link
                href={`/career/${user.id}`}
                className="text-xs bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>業務経歴書</span>
              </Link>
            )}

            <button
              onClick={() => onSelect(user)}
              className="text-xs bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white font-medium px-3.5 py-2 rounded-lg flex items-center gap-1 transition-colors shadow-xs cursor-pointer"
            >
              <span>詳細・レーダー</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
