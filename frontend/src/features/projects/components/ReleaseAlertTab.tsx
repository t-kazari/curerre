"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { ProjectAssignmentItem } from "@/lib/api";

interface ReleaseAlertTabProps {
  releasingSoon: ProjectAssignmentItem[];
}

export function ReleaseAlertTab({ releasingSoon }: ReleaseAlertTabProps) {
  return (
    <div className="space-y-3">
      {releasingSoon.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
          60日以内に終了予定のアサインはありません。
        </div>
      ) : (
        releasingSoon.map((a) => (
          <div
            key={a.id}
            className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-amber-200 dark:border-amber-900/60 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>あと {a.days_until_release} 日（{a.end_date} 終了予定）</span>
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {a.user_name}
                </span>
                <span className="text-xs text-slate-500">（稼働 {a.allocation_percentage}%）</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                案件: <strong>{a.project_name}</strong>
                {a.account_name || a.project_client_name
                  ? ` / アカウント: ${a.account_name || a.project_client_name}`
                  : ""}
              </p>
              <div className="flex flex-wrap gap-1">
                {a.skills.map((s) => (
                  <span
                    key={s.skill_id}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    {s.skill_name}
                  </span>
                ))}
                {a.custom_technologies.map((t) => (
                  <span
                    key={t}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href={`/talent?q=${encodeURIComponent(a.user_name)}&avail=releasing_soon`}
                className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold"
              >
                次案件マッチング
              </Link>
              <Link
                href={`/growth?userId=${a.user_id}`}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
              >
                1on1・目標
              </Link>
              <Link
                href={`/career/${a.user_id}`}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                経歴書を確認・提案準備
              </Link>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
