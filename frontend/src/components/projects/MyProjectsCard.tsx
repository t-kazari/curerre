"use client";

import React from "react";
import Link from "next/link";
import { MyProjectsResponse } from "@/lib/api";
import {
  AVAILABILITY_META,
  WORK_STYLE_META,
} from "./projectConstants";
import { Briefcase, ArrowRight, AlertTriangle, MapPin, Calendar } from "lucide-react";

interface MyProjectsCardProps {
  myProjects: MyProjectsResponse | null;
  loading?: boolean;
}

export default function MyProjectsCard({ myProjects, loading = false }: MyProjectsCardProps) {
  const availInfo = myProjects
    ? AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench
    : AVAILABILITY_META.bench;

  const activeList = myProjects?.active_assignments || [];
  const plannedCount = myProjects?.planned_assignments?.length || 0;

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            現在の参画現場・プロジェクト
          </h2>
          {myProjects && (
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${availInfo.badgeClass}`}
            >
              稼働率 {myProjects.total_allocation_pct}%（{availInfo.label.replace(/\s*\(.+\)/, "")}）
            </span>
          )}
        </div>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          <span>参画案件一覧・メモ編集</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-400">参画案件情報を読み込み中...</div>
      ) : activeList.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              現在稼働中の現場・プロジェクトはありません{plannedCount > 0 ? `（参画予定 ${plannedCount}件）` : ""}
            </p>
            <p className="text-[11px] text-slate-400">
              参画実績は「参画中の現場・案件」ページから確認でき、業務経歴書へもワンクリックで取り込めます。
            </p>
          </div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
          >
            <span>詳細を見る</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {activeList.map((a) => {
            const ws = WORK_STYLE_META[a.project_work_style] || { label: a.project_work_style };
            const accountLabel = a.account_name || a.project_client_name;
            const techs = [
              ...a.skills.map((s) => s.skill_name),
              ...a.custom_technologies,
            ];
            return (
              <div
                key={a.id}
                className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        稼働 {a.allocation_percentage}%
                      </span>
                      {a.is_releasing_soon && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                          <AlertTriangle className="w-3 h-3" />
                          <span>終了まで {a.days_until_release}日</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {a.project_name}
                    </h3>
                    {accountLabel && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        顧客・現場: {accountLabel}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {a.role_name && <span className="font-semibold text-slate-700 dark:text-slate-300">{a.role_name}</span>}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {ws.label}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {a.start_date} 〜 {a.end_date || "継続中"}
                  </span>
                </div>

                {techs.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {techs.slice(0, 6).map((t) => (
                      <span
                        key={t}
                        className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        {t}
                      </span>
                    ))}
                    {techs.length > 6 && (
                      <span className="text-[10px] text-slate-400 px-1">+{techs.length - 6}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
