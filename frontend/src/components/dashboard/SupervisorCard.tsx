"use client";

import React from "react";
import Link from "next/link";
import { SupervisorSimple, MentorGratitude } from "@/lib/api";
import { Users, Award, FileText } from "lucide-react";

interface SupervisorCardProps {
  supervisors: SupervisorSimple[];
  subordinates: SupervisorSimple[];
  receivedGratitudes: MentorGratitude[];
}

export default function SupervisorCard({
  supervisors,
  subordinates,
  receivedGratitudes,
}: SupervisorCardProps) {
  const getBadgePill = (type: string) => {
    switch (type) {
      case "expert":
        return (
          <span className="text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md">
            エキスパート指導
          </span>
        );
      case "helpful":
        return (
          <span className="text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-md">
            的確な助言
          </span>
        );
      case "kind":
        return (
          <span className="text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md">
            丁寧なメンタリング
          </span>
        );
      default:
        return (
          <span className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md">
            レコグニション
          </span>
        );
    }
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-6">
      {/* 組織リレーション */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
          <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>組織リレーション (上司・部下)</span>
        </h2>

        <div className="space-y-4">
          {/* 上司 */}
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              あなたの上司 ({supervisors.length}名)
            </div>
            {supervisors.length === 0 ? (
              <p className="text-xs text-slate-400 py-1">上司の割り当てがありません</p>
            ) : (
              <div className="space-y-1.5">
                {supervisors.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 flex items-center justify-center font-bold text-xs">
                        {s.name.slice(0, 1)}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">{s.department}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 部下 */}
          {subordinates.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                担当部下 ({subordinates.length}名)
              </div>
              <div className="space-y-1.5">
                {subordinates.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center font-bold text-xs shrink-0">
                        {sub.name.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{sub.name}</span>
                        {sub.department && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2">
                            {sub.department}
                          </span>
                        )}
                      </div>
                    </div>
                    <Link
                      href={`/career/${sub.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-[11px] font-bold transition-colors shrink-0"
                    >
                      <FileText className="w-3 h-3" />
                      <span>業務経歴書</span>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 獲得したピア・レコグニション（専門性承認） */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
          <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>ピア・レコグニション ({receivedGratitudes.length}件)</span>
        </h3>

        {receivedGratitudes.length === 0 ? (
          <p className="text-xs text-slate-400 py-1">届いたレコグニションはまだありません</p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {receivedGratitudes.map((g) => (
              <div
                key={g.id}
                className="p-3 bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-xl text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{g.sender_name} さんより</span>
                  {getBadgePill(g.badge_type)}
                </div>
                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
                  &ldquo;{g.message}&rdquo;
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
