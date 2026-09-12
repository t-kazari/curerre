"use client";

import React, { useState } from "react";
import { JobType } from "@/lib/api";
import { Briefcase, Layers, Save, CheckCircle2 } from "lucide-react";

interface CareerGoalCardProps {
  jobTypes: JobType[];
  initialJobTypeId: number | null;
  initialCareerNotes: string;
  onSave: (jobTypeId: number | null, notes: string) => Promise<void>;
}

export default function CareerGoalCard({
  jobTypes,
  initialJobTypeId,
  initialCareerNotes,
  onSave,
}: CareerGoalCardProps) {
  const [targetJobTypeId, setTargetJobTypeId] = useState<number | null>(initialJobTypeId);
  const [careerNotes, setCareerNotes] = useState(initialCareerNotes);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const selectedJob = jobTypes.find((j) => j.id === targetJobTypeId);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(targetJobTypeId, careerNotes);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 目標職種選択 */}
        <div className="lg:col-span-1 space-y-2">
          <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>目標職種（進みたい方向）</span>
          </label>
          <select
            value={targetJobTypeId || ""}
            onChange={(e) => setTargetJobTypeId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:outline-none cursor-pointer"
          >
            <option value="">-- 目標職種を選択 --</option>
            {jobTypes.map((job) => (
              <option key={job.id} value={job.id}>
                {job.name}
              </option>
            ))}
          </select>
          {selectedJob && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{selectedJob.description}</p>
          )}
        </div>

        {/* キャリア志向・自由記述 */}
        <div className="lg:col-span-2 space-y-2">
          <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>キャリア目標・自己研鑽メモ</span>
            </span>
            <span className="text-xs font-normal text-slate-400">上司やメンターにも共有されます</span>
          </label>
          <textarea
            value={careerNotes}
            onChange={(e) => setCareerNotes(e.target.value)}
            rows={2}
            placeholder="例: 年内にクラウドアーキテクチャの認定を取得し、リードエンジニアとして新PJを推進したい..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {isSaved && (
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" /> 保存しました
          </span>
        )}
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? "保存中..." : "キャリア目標を保存"}</span>
        </button>
      </div>
    </div>
  );
}
