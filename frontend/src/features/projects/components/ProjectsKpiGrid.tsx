"use client";

import React from "react";
import type { ProjectDashboardResponse } from "@/lib/api";
import { formatManYen } from "../constants";

export type ProjectsKpiTarget =
  | "accounts"
  | "active_projects"
  | "high_importance"
  | "bench"
  | "releasing"
  | "overloaded"
  | "revenue";

interface ProjectsKpiGridProps {
  kpis: ProjectDashboardResponse["kpis"];
  onSelectKpi?: (target: ProjectsKpiTarget) => void;
}

const KPI_CARD_CLASS =
  "w-full text-left p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs transition-all cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40";

export function ProjectsKpiGrid({ kpis, onSelectKpi }: ProjectsKpiGridProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
      <button
        type="button"
        onClick={() => onSelectKpi?.("accounts")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">アカウント数</p>
        <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
          {kpis.account_count}
          <span className="text-xs font-normal text-slate-400 ml-1">社</span>
        </p>
        <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
          重要度 S/A: {kpis.high_importance_account_count}社
        </p>
      </button>
      <button
        type="button"
        onClick={() => onSelectKpi?.("active_projects")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">稼働中案件</p>
        <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
          {kpis.active_project_count}
          <span className="text-xs font-normal text-slate-400 ml-1">件</span>
        </p>
      </button>
      <button
        type="button"
        onClick={() => onSelectKpi?.("high_importance")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">案件重要度 S / A</p>
        <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
          {kpis.high_importance_count}
          <span className="text-xs font-normal text-slate-400 ml-1">件</span>
        </p>
      </button>
      <button
        type="button"
        onClick={() => onSelectKpi?.("bench")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">待機 / 空きあり</p>
        <p className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
          {kpis.bench_member_count}
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 ml-1.5">
            (+{kpis.partial_member_count}名空き)
          </span>
        </p>
      </button>
      <button
        type="button"
        onClick={() => onSelectKpi?.("releasing")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">60日以内終了予定</p>
        <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
          {kpis.releasing_soon_count}
          <span className="text-xs font-normal text-slate-400 ml-1">件</span>
        </p>
      </button>
      <button
        type="button"
        onClick={() => onSelectKpi?.("overloaded")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">過負荷 (&gt;100%)</p>
        <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
          {kpis.overloaded_member_count}
          <span className="text-xs font-normal text-slate-400 ml-1">名</span>
        </p>
      </button>
      <button
        type="button"
        onClick={() => onSelectKpi?.("revenue")}
        className={KPI_CARD_CLASS}
      >
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">SES月次 / 請負総額</p>
        <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
          月 {formatManYen(kpis.monthly_ses_revenue_total)}
        </p>
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          受注 {formatManYen(kpis.contract_amount_total)}
        </p>
      </button>
    </div>
  );
}
