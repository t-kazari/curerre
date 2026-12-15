"use client";

import React from "react";
import { AlertTriangle, Edit3, Save, Sparkles } from "lucide-react";
import type { MyProjectsResponse, ProjectAssignmentItem } from "@/lib/api";
import {
  AVAILABILITY_META,
  PROJECT_PHASES,
  WORK_STYLE_META,
} from "../constants";

interface MyProjectsViewProps {
  myProjects: MyProjectsResponse | null;
  loading: boolean;
  editingSelfId: number | null;
  selfMemo: string;
  selfPhases: string[];
  savingSelf: boolean;
  importingId: number | null;
  onChangeSelfMemo: (value: string) => void;
  onToggleSelfPhase: (phase: string) => void;
  onStartEditSelf: (assignment: ProjectAssignmentItem) => void;
  onCancelEditSelf: () => void;
  onSaveSelfNote: (assignmentId: number) => void;
  onImportToCareer: (assignment: ProjectAssignmentItem) => void;
}

export function MyProjectsView({
  myProjects,
  loading,
  editingSelfId,
  selfMemo,
  selfPhases,
  savingSelf,
  importingId,
  onChangeSelfMemo,
  onToggleSelfPhase,
  onStartEditSelf,
  onCancelEditSelf,
  onSaveSelfNote,
  onImportToCareer,
}: MyProjectsViewProps) {
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="py-20 text-center text-xs text-slate-400">参画案件情報を読み込み中...</div>
      </div>
    );
  }

  const sections = [
    { title: "稼働中の現場・プロジェクト", list: myProjects?.active_assignments || [] },
    { title: "参画予定のプロジェクト", list: myProjects?.planned_assignments || [] },
    { title: "参画終了したプロジェクト", list: myProjects?.ended_assignments || [] },
  ];

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">現在の合計稼働率</span>
            {myProjects && (
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                  (AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench).badgeClass
                }`}
              >
                {myProjects.total_allocation_pct}%（
                {(AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench).label}）
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            業務メモや担当フェーズを更新でき、「業務経歴書へ取り込む」ボタンから顧客実名を除いて安全に経歴書へ転記できます。
          </p>
        </div>
        <div className="text-xs font-semibold text-slate-500">
          稼働中 {myProjects?.active_assignments.length || 0}件 / 予定{" "}
          {myProjects?.planned_assignments.length || 0}件 / 終了{" "}
          {myProjects?.ended_assignments.length || 0}件
        </div>
      </div>

      {sections.map((section) =>
        section.list.length === 0 ? null : (
          <div key={section.title} className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
              {section.title}（{section.list.length}件）
            </h2>
            <div className="space-y-3">
              {section.list.map((a) => {
                const ws = WORK_STYLE_META[a.project_work_style] || { label: a.project_work_style };
                const accountLabel = a.account_name || a.project_client_name;
                const isSelfEditing = editingSelfId === a.id;

                return (
                  <div
                    key={a.id}
                    className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            稼働 {a.allocation_percentage}%
                          </span>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {ws.label}
                          </span>
                          {a.is_releasing_soon && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                              <AlertTriangle className="w-3 h-3" />
                              あと{a.days_until_release}日で終了予定
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {a.project_name}
                        </h3>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {accountLabel && <span>顧客・現場: {accountLabel}</span>}
                          {a.role_name && <span>役割: {a.role_name}</span>}
                          <span>
                            期間: {a.start_date} 〜 {a.end_date || "継続"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onImportToCareer(a)}
                          disabled={importingId === a.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs disabled:opacity-50 cursor-pointer"
                          title="顧客実名を除いて業務経歴書へ転記します"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{importingId === a.id ? "取込中..." : "業務経歴書へ取り込む"}</span>
                        </button>
                        {!isSelfEditing && (
                          <button
                            type="button"
                            onClick={() => onStartEditSelf(a)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>メモ・フェーズ編集</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {a.project_description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{a.project_description}</p>
                    )}

                    {/* 使用技術 */}
                    <div className="flex flex-wrap gap-1.5">
                      {a.skills.map((s) => (
                        <span
                          key={s.skill_id}
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                        >
                          {s.skill_name}
                        </span>
                      ))}
                      {a.custom_technologies.map((ctName) => (
                        <span
                          key={ctName}
                          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        >
                          {ctName}
                        </span>
                      ))}
                    </div>

                    {/* メモ・フェーズ表示 or インライン編集 */}
                    {isSelfEditing ? (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            担当フェーズ
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {PROJECT_PHASES.map((ph) => {
                              const active = selfPhases.includes(ph);
                              return (
                                <button
                                  key={ph}
                                  type="button"
                                  onClick={() => onToggleSelfPhase(ph)}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                                    active
                                      ? "bg-indigo-600 text-white border-indigo-600"
                                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                  }`}
                                >
                                  {ph}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                            自分の担当業務メモ
                          </label>
                          <textarea
                            rows={3}
                            value={selfMemo}
                            onChange={(e) => onChangeSelfMemo(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={onCancelEditSelf}
                            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                          >
                            キャンセル
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveSelfNote(a.id)}
                            disabled={savingSelf}
                            className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingSelf ? "保存中..." : "保存する"}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1">
                        <div className="text-[11px] text-slate-500">
                          <strong>担当フェーズ:</strong>{" "}
                          {a.phases.length > 0 ? a.phases.join("・") : "未設定"}
                        </div>
                        <div className="text-slate-700 dark:text-slate-300">
                          <strong>業務メモ:</strong> {a.work_memo || "未記入"}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {(myProjects?.active_assignments.length || 0) === 0 &&
        (myProjects?.planned_assignments.length || 0) === 0 &&
        (myProjects?.ended_assignments.length || 0) === 0 && (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
            現在登録されている参画現場・プロジェクトはありません。
          </div>
        )}
    </div>
  );
}
