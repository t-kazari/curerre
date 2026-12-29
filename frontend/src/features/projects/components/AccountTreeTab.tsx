"use client";

import React from "react";
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  FolderPlus,
  JapaneseYen,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  AccountItem,
  ProjectAssignmentItem,
  ProjectItem,
} from "@/lib/api";
import { IMPORTANCE_META, formatManYen, formatYen } from "../constants";
import { ProjectCard } from "./ProjectCard";

interface AccountTreeTabProps {
  accounts: AccountItem[];
  loading: boolean;
  keyword: string;
  onChangeKeyword: (value: string) => void;
  filterAccountImportance: string;
  onChangeFilterAccountImportance: (value: string) => void;
  expandedAccounts: Record<number, boolean>;
  expandedProjects: Record<number, boolean>;
  onToggleAccountExpanded: (accountId: number) => void;
  onToggleProjectExpanded: (projectId: number) => void;
  onExpandAllAccounts?: () => void;
  onCollapseAllAccounts?: () => void;
  onNewAccount: () => void;
  onEditAccount: (acc: AccountItem) => void;
  onDeleteAccount: (acc: AccountItem) => void;
  onNewProjectForAccount: (accountId: number) => void;
  onOpenMatching: (project: ProjectItem) => void;
  onAddAssignment: (project: ProjectItem) => void;
  onEditProject: (project: ProjectItem) => void;
  onDeleteProject: (project: ProjectItem) => void;
  onEditAssignment: (project: ProjectItem, assignment: ProjectAssignmentItem) => void;
  onDeleteAssignment: (assignment: ProjectAssignmentItem) => void;
}

export function AccountTreeTab({
  accounts,
  loading,
  keyword,
  onChangeKeyword,
  filterAccountImportance,
  onChangeFilterAccountImportance,
  expandedAccounts,
  expandedProjects,
  onToggleAccountExpanded,
  onToggleProjectExpanded,
  onExpandAllAccounts,
  onCollapseAllAccounts,
  onNewAccount,
  onEditAccount,
  onDeleteAccount,
  onNewProjectForAccount,
  onOpenMatching,
  onAddAssignment,
  onEditProject,
  onDeleteProject,
  onEditAssignment,
  onDeleteAssignment,
}: AccountTreeTabProps) {
  return (
    <div className="space-y-4">
      {/* フィルタバー */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col lg:flex-row lg:items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => onChangeKeyword(e.target.value)}
            placeholder="アカウント名・業種・配下案件名・技術・社員名で検索"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={filterAccountImportance}
          onChange={(e) => onChangeFilterAccountImportance(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 lg:w-52 shrink-0"
        >
          <option value="">すべてのアカウント重要度</option>
          {Object.entries(IMPORTANCE_META).map(([k, v]) => (
            <option key={k} value={k}>
              アカウント {v.label}
            </option>
          ))}
        </select>
        {(onExpandAllAccounts || onCollapseAllAccounts) && (
          <div className="flex items-center gap-2 shrink-0">
            {onExpandAllAccounts && (
              <button
                type="button"
                onClick={onExpandAllAccounts}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold whitespace-nowrap cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>すべて展開</span>
              </button>
            )}
            {onCollapseAllAccounts && (
              <button
                type="button"
                onClick={onCollapseAllAccounts}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold whitespace-nowrap cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>すべて折りたたむ</span>
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-20 text-center text-xs text-slate-400">アカウント一覧を読み込み中...</div>
      ) : accounts.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 space-y-3">
          <p>条件に一致するアカウントが見つかりませんでした。</p>
          <button
            type="button"
            onClick={onNewAccount}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>新規アカウントを登録する</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {accounts.map((acc) => {
            const accImp = IMPORTANCE_META[acc.importance] || IMPORTANCE_META.B;
            const isExpanded = Boolean(expandedAccounts[acc.id]);
            const hasSafeUrl =
              Boolean(acc.website_url) &&
              (acc.website_url!.startsWith("http://") ||
                acc.website_url!.startsWith("https://"));

            return (
              <div
                key={acc.id}
                className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden"
              >
                {/* アカウントヘッダ */}
                <div className="p-5 space-y-3 bg-gradient-to-r from-slate-50/70 via-white to-white dark:from-slate-900/60 dark:via-[#121824] dark:to-[#121824]">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${accImp.badgeClass}`}
                        >
                          アカウント重要度 {acc.importance}
                        </span>
                        {acc.is_inhouse && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                            自社
                          </span>
                        )}
                        {acc.industry && (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {acc.industry}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                          {acc.name}
                        </h2>
                        {hasSafeUrl && (
                          <a
                            href={acc.website_url!}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Web</span>
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          主担当営業:{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {acc.sales_owner_name || "未設定"}
                          </strong>
                        </span>
                        {acc.location && <span>拠点: {acc.location}</span>}
                        <span>
                          配下案件:{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {acc.project_count}件
                          </strong>
                          （稼働中 {acc.active_project_count}件）
                        </span>
                        <span>
                          稼働メンバー:{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {acc.active_member_count}名
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* アカウント操作ボタン */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNewProjectForAccount(acc.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>+ 配下に案件を追加</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditAccount(acc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>編集</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAccount(acc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                        title={
                          acc.project_count > 0
                            ? "配下案件があるため削除不可"
                            : "アカウント削除"
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleAccountExpanded(acc.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <span>配下案件 ({acc.projects.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 金額サマリ */}
                  {(acc.monthly_revenue_estimate > 0 || acc.contract_amount_total > 0) && (
                    <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600 dark:text-slate-300 pt-1">
                      {acc.monthly_revenue_estimate > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <JapaneseYen className="w-3.5 h-3.5 text-emerald-500" />
                          月次SES見込合計:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {formatYen(acc.monthly_revenue_estimate)}
                          </strong>
                        </span>
                      )}
                      {acc.contract_amount_total > 0 && (
                        <span>
                          受注/予算合計:{" "}
                          <strong>{formatManYen(acc.contract_amount_total)}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* 展開されたアカウント配下の詳細＆案件ツリー */}
                {isExpanded && (
                  <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 sm:p-5 space-y-4">
                    {(acc.description || acc.internal_notes) && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                        {acc.description && (
                          <p className="text-slate-700 dark:text-slate-300 bg-white dark:bg-[#121824] p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                            {acc.description}
                          </p>
                        )}
                        {acc.internal_notes && (
                          <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                            <strong className="block mb-0.5">🔒 アカウント限定メモ（営業・管理職）</strong>
                            {acc.internal_notes}
                          </div>
                        )}
                      </div>
                    )}

                    {acc.projects.length === 0 ? (
                      <div className="p-6 rounded-xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 space-y-2">
                        <p>このアカウント配下に登録されている案件はまだありません。</p>
                        <button
                          type="button"
                          onClick={() => onNewProjectForAccount(acc.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>配下に案件を追加</span>
                        </button>
                      </div>
                    ) : (
                      <div className="pl-2 sm:pl-4 border-l-2 border-indigo-200 dark:border-indigo-900/70 space-y-3">
                        {acc.projects.map((proj) => (
                          <ProjectCard
                            key={proj.id}
                            project={proj}
                            showAccountBadge={false}
                            isExpanded={Boolean(expandedProjects[proj.id])}
                            onToggleExpand={() => onToggleProjectExpanded(proj.id)}
                            onOpenMatching={onOpenMatching}
                            onAddAssignment={onAddAssignment}
                            onEditProject={onEditProject}
                            onDeleteProject={onDeleteProject}
                            onEditAssignment={onEditAssignment}
                            onDeleteAssignment={onDeleteAssignment}
                          />
                        ))}
                      </div>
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
