"use client";

import React from "react";
import {
  Briefcase,
  Download,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import type { ProjectItem } from "@/lib/api";

interface ProposalCartBarProps {
  selectedCount: number;
  format: "xlsx" | "pdf";
  masked: boolean;
  isExporting: boolean;
  activeProjects?: ProjectItem[];
  targetProjectId?: string;
  onChangeTargetProjectId?: (projectId: string) => void;
  onClear: () => void;
  onChangeFormat: (format: "xlsx" | "pdf") => void;
  onToggleMasked: () => void;
  onExport: () => void;
}

export function ProposalCartBar({
  selectedCount,
  format,
  masked,
  isExporting,
  activeProjects = [],
  targetProjectId = "",
  onChangeTargetProjectId,
  onClear,
  onChangeFormat,
  onToggleMasked,
  onExport,
}: ProposalCartBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-5xl">
      <div className="rounded-2xl bg-white/95 dark:bg-[#121824]/95 backdrop-blur-md border border-indigo-200 dark:border-indigo-800 shadow-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-600 text-white font-extrabold">
            <Briefcase className="w-3.5 h-3.5" />
            <span>営業提案カート: {selectedCount}名選択中</span>
          </span>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>クリア</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 対象案件（任意） */}
          {activeProjects.length > 0 && onChangeTargetProjectId && (
            <select
              value={targetProjectId}
              onChange={(e) => onChangeTargetProjectId(e.target.value)}
              aria-label="対象案件（任意）"
              className="max-w-[220px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="">対象案件（任意）</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.account_name ? `${p.account_name} / ` : ""}
                  {p.name}
                </option>
              ))}
            </select>
          )}

          {/* Excel / PDF 切替 */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => onChangeFormat("xlsx")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                format === "xlsx"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeFormat("pdf")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                format === "pdf"
                  ? "bg-rose-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>

          {/* イニシャルマスク切替（初期値ON） */}
          <button
            type="button"
            onClick={onToggleMasked}
            aria-pressed={masked}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer ${
              masked
                ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>イニシャルマスク: {masked ? "ON" : "OFF"}</span>
          </button>

          {/* 一括 ZIP ダウンロード */}
          <button
            type="button"
            disabled={isExporting}
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold shadow-xs cursor-pointer disabled:cursor-not-allowed"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isExporting ? "ZIP生成中..." : "一括 ZIP ダウンロード"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
