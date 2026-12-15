"use client";

import React from "react";
import Link from "next/link";
import type { MemberUtilizationSummary } from "@/lib/api";
import {
  AVAILABILITY_META,
  IMPORTANCE_META,
  MEMBER_AVAILABILITY_FILTERS,
} from "../constants";

interface WorkloadTabProps {
  memberUtilizations: MemberUtilizationSummary[];
  memberFilterAvail: string;
  onChangeMemberFilterAvail: (value: string) => void;
}

export function WorkloadTab({
  memberUtilizations,
  memberFilterAvail,
  onChangeMemberFilterAvail,
}: WorkloadTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {MEMBER_AVAILABILITY_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => onChangeMemberFilterAvail(f.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
              memberFilterAvail === f.key
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white dark:bg-[#121824] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {memberUtilizations.map((m) => {
          const av = AVAILABILITY_META[m.availability_status] || AVAILABILITY_META.bench;
          const barPct = Math.min(100, m.total_allocation_pct);
          return (
            <div
              key={m.user_id}
              className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {m.user_name}
                    </h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${av.badgeClass}`}>
                      {av.label}
                    </span>
                    {m.is_releasing_soon && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                        終了間近
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {m.department || "未設定"} / {m.role} / {m.email}
                  </p>
                </div>
                <Link
                  href={`/career/${m.user_id}`}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                >
                  業務経歴書 →
                </Link>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span className="text-slate-500">合算稼働率（参画 {m.active_project_count}件）</span>
                  <span
                    className={
                      m.total_allocation_pct > 100
                        ? "text-rose-600 font-bold"
                        : "text-slate-800 dark:text-slate-200"
                    }
                  >
                    {m.total_allocation_pct}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      m.total_allocation_pct > 100
                        ? "bg-rose-500"
                        : m.total_allocation_pct === 100
                        ? "bg-emerald-500"
                        : m.total_allocation_pct > 0
                        ? "bg-amber-500"
                        : "bg-slate-300"
                    }`}
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              </div>

              {m.active_assignments.length === 0 ? (
                <p className="text-xs text-slate-400 italic">現在稼働中のアサインはありません。</p>
              ) : (
                <div className="space-y-1.5">
                  {m.active_assignments.map((a) => {
                    const imp = a.project_importance
                      ? IMPORTANCE_META[a.project_importance] || IMPORTANCE_META.B
                      : null;
                    const accountLabel = a.account_name || a.project_client_name;
                    return (
                      <div
                        key={a.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {imp && (
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${imp.badgeClass}`}>
                                {a.project_importance}
                              </span>
                            )}
                            <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                              {a.project_name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {accountLabel ? `${accountLabel} / ` : ""}
                            {a.role_name || "担当"} / {a.start_date} 〜 {a.end_date || "継続"}
                          </div>
                        </div>
                        <span className="font-extrabold text-indigo-600 dark:text-indigo-400 shrink-0">
                          {a.allocation_percentage}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
