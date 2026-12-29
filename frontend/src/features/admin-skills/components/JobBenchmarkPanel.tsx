"use client";

import React from "react";
import { Briefcase, Edit2, Plus, Save, Target, Trash2 } from "lucide-react";
import type { JobType, SkillCategory } from "@/lib/api";

interface JobBenchmarkPanelProps {
  jobTypes: JobType[];
  categories: SkillCategory[];
  selectedJobTypeId: number | null;
  selectedJobType: JobType | undefined;
  benchmarkBuffer: Record<number, number>;
  isBenchmarkDirty: boolean;
  onSelectJobType: (jt: JobType) => void;
  onOpenCreateJobType: () => void;
  onOpenEditJobType: (jt: JobType) => void;
  onDeleteJobType: (jt: JobType) => void;
  onBenchmarkChange: (skillId: number, targetLevel: number) => void;
  onSaveBenchmarks: () => void;
}

export function JobBenchmarkPanel({
  jobTypes,
  categories,
  selectedJobTypeId,
  selectedJobType,
  benchmarkBuffer,
  isBenchmarkDirty,
  onSelectJobType,
  onOpenCreateJobType,
  onOpenEditJobType,
  onDeleteJobType,
  onBenchmarkChange,
  onSaveBenchmarks,
}: JobBenchmarkPanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* 左カラム: 職種一覧リスト */}
      <div className="lg:col-span-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>職種プロファイル一覧</span>
          </h2>
          <button
            type="button"
            onClick={onOpenCreateJobType}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新規職種</span>
          </button>
        </div>

        <div className="space-y-2">
          {jobTypes.map((jt) => {
            const isSelected = selectedJobTypeId === jt.id;
            return (
              <div
                key={jt.id}
                className={`p-4 rounded-xl border transition flex items-start justify-between gap-2 ${
                  isSelected
                    ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 ring-1 ring-indigo-400 dark:ring-indigo-500 shadow-xs"
                    : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300"
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectJobType(jt)}
                  className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                >
                  <span
                    className={`block font-bold text-sm ${
                      isSelected ? "text-indigo-900 dark:text-indigo-200" : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {jt.name}
                  </span>
                  {jt.description && (
                    <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {jt.description}
                    </span>
                  )}
                  <span className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300">
                      目標スキル: {jt.benchmarks.length} 項目
                    </span>
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenEditJobType(jt)}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
                    title="職種編集"
                    aria-label={`${jt.name}を編集`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteJobType(jt)}
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded cursor-pointer"
                    title="職種削除"
                    aria-label={`${jt.name}を削除`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 右カラム: 選択中職種の目標ベンチマーク設定パネル */}
      <div className="lg:col-span-8">
        {selectedJobType ? (
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/60">
              <div>
                <div className="flex items-center gap-2">
                  <Target className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {selectedJobType.name} の目標要件設定
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  各スキルの目標レベル（1〜5）を設定します。社員のレーダーチャート目標線や充足率にリアルタイム反映されます。
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSaveBenchmarks}
                  disabled={!isBenchmarkDirty}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg shadow-xs transition ${
                    isBenchmarkDirty
                      ? "bg-indigo-600 text-white hover:bg-indigo-700 animate-pulse"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>{isBenchmarkDirty ? "変更を保存する" : "保存完了"}</span>
                </button>
              </div>
            </div>

            {/* スキル別ベンチマーク設定リスト */}
            <div className="p-5 space-y-6">
              {categories.map((cat) => (
                <div key={cat.id} className="space-y-3">
                  <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">{cat.name}</h4>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {cat.skills.map((skill) => {
                      const currentLevel = benchmarkBuffer[skill.id] || 0;

                      return (
                        <div
                          key={skill.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                        >
                          <div className="sm:w-1/3">
                            <span className="font-semibold text-sm text-slate-800 dark:text-slate-200">{skill.name}</span>
                            <span className="block text-xs text-slate-400 dark:text-slate-500 line-clamp-1">{skill.description}</span>
                          </div>

                          {/* レベル選択ボタン群 (0: 設定なし, 1~5) */}
                          <div className="flex items-center gap-1.5 sm:justify-end flex-wrap">
                            <button
                              type="button"
                              onClick={() => onBenchmarkChange(skill.id, 0)}
                              className={`px-2.5 py-1 text-xs font-medium rounded transition ${
                                currentLevel === 0
                                  ? "bg-slate-300 dark:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold"
                                  : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                              }`}
                            >
                              なし
                            </button>
                            {[1, 2, 3, 4, 5].map((lvl) => {
                              const isSelected = currentLevel === lvl;
                              return (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => onBenchmarkChange(skill.id, lvl)}
                                  className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
                                    isSelected
                                      ? "bg-indigo-600 text-white shadow-xs"
                                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400"
                                  }`}
                                >
                                  Lv.{lvl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500 dark:text-slate-400">
            左側の職種一覧から職種を選択してください。
          </div>
        )}
      </div>
    </div>
  );
}
