"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  JapaneseYen,
  MapPin,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type { ProjectAssignmentItem, ProjectItem } from "@/lib/api";
import {
  ASSIGNMENT_STATUS_META,
  CONTRACT_TYPE_META,
  IMPORTANCE_META,
  PROJECT_STATUS_META,
  WORK_STYLE_META,
  formatManYen,
  formatYen,
} from "../constants";

interface ProjectCardProps {
  project: ProjectItem;
  showAccountBadge: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onOpenMatching?: (project: ProjectItem) => void;
  onAddAssignment: (project: ProjectItem) => void;
  onEditProject: (project: ProjectItem) => void;
  onDeleteProject: (project: ProjectItem) => void;
  onEditAssignment: (project: ProjectItem, assignment: ProjectAssignmentItem) => void;
  onDeleteAssignment: (assignment: ProjectAssignmentItem) => void;
}

export function ProjectCard({
  project: proj,
  showAccountBadge,
  isExpanded,
  onToggleExpand,
  onOpenMatching,
  onAddAssignment,
  onEditProject,
  onDeleteProject,
  onEditAssignment,
  onDeleteAssignment,
}: ProjectCardProps) {
  const imp = IMPORTANCE_META[proj.importance] || IMPORTANCE_META.B;
  const accImp = IMPORTANCE_META[proj.account_importance] || IMPORTANCE_META.B;
  const st = PROJECT_STATUS_META[proj.status] || PROJECT_STATUS_META.active;
  const ct = CONTRACT_TYPE_META[proj.contract_type] || CONTRACT_TYPE_META.other;
  const ws = WORK_STYLE_META[proj.work_style] || { label: proj.work_style };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
      {/* 案件ヘッダ */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {showAccountBadge && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${accImp.badgeClass}`}
                >
                  <Building2 className="w-3 h-3" />
                  <span>
                    アカウント: {proj.account_name} (重要度{proj.account_importance})
                  </span>
                  {proj.account_is_inhouse && <span className="ml-0.5">[自社]</span>}
                </span>
              )}
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${imp.badgeClass}`}
              >
                案件重要度 {proj.importance}
              </span>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}
              >
                {st.label}
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {ct.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <MapPin className="w-3 h-3" />
                {ws.label}
              </span>
              {proj.releasing_soon_count > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <AlertTriangle className="w-3 h-3" />
                  終了間近 {proj.releasing_soon_count}名
                </span>
              )}
            </div>

            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              {proj.name}
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              {proj.industry && <span>業種: {proj.industry}</span>}
              {proj.location && <span>場所: {proj.location}</span>}
              {(proj.start_date || proj.end_date) && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {proj.start_date || "未定"} 〜 {proj.end_date || "継続"}
                </span>
              )}
            </div>
          </div>

          {/* 操作ボタン */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenMatching && (
              <button
                type="button"
                onClick={() => onOpenMatching(proj)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>要員マッチング</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddAssignment(proj)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>メンバー追加</span>
            </button>
            <button
              type="button"
              onClick={() => onEditProject(proj)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>編集</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteProject(proj)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
              title="案件削除"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {proj.active_member_count}名 ({proj.total_allocation_fte}人月)
              </span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* 使用技術タグ & 金額サマリ */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {proj.skills.map((s) => {
              const isMandatory = s.is_mandatory ?? true;
              const reqLevel = s.required_level ?? 1;
              return (
                <span
                  key={`sk-${s.skill_id}`}
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    isMandatory
                      ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                      : "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800"
                  }`}
                >
                  <span>{s.skill_name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isMandatory
                        ? "bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200"
                        : "bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-200"
                    }`}
                  >
                    {isMandatory ? `必須 Lv.${reqLevel}` : `歓迎 Lv.${reqLevel}`}
                  </span>
                </span>
              );
            })}
            {proj.custom_technologies.map((ctName) => (
              <span
                key={`ct-${ctName}`}
                className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
              >
                {ctName}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
            {proj.contract_amount !== null && proj.contract_amount !== undefined && (
              <span className="inline-flex items-center gap-1">
                <JapaneseYen className="w-3.5 h-3.5 text-emerald-500" />
                受注/予算: <strong>{formatManYen(proj.contract_amount)}</strong>
              </span>
            )}
            {proj.monthly_revenue_estimate > 0 && (
              <span>
                月間請求見込: <strong>{formatYen(proj.monthly_revenue_estimate)}</strong>
              </span>
            )}
            {proj.gross_margin_pct !== null && proj.gross_margin_pct !== undefined && (
              <span className="text-emerald-600 dark:text-emerald-400">
                粗利率 {proj.gross_margin_pct}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 展開エリア：概要・社内メモ・参画メンバー一覧 */}
      {isExpanded && (
        <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 sm:p-5 space-y-4">
          {(proj.description || proj.environment || proj.internal_notes || proj.sales_owner_name || proj.manager_name) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                {proj.description && (
                  <p className="text-slate-700 dark:text-slate-300">{proj.description}</p>
                )}
                {proj.environment && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    <strong>環境:</strong> {proj.environment}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  {proj.sales_owner_name && <span>営業担当: {proj.sales_owner_name}</span>}
                  {proj.manager_name && <span>PM/責任者: {proj.manager_name}</span>}
                </div>
              </div>

              {proj.internal_notes && (
                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                  <strong className="block mb-0.5">🔒 営業・管理職限定メモ</strong>
                  {proj.internal_notes}
                </div>
              )}
            </div>
          )}

          {/* 参画メンバーテーブル */}
          {proj.assignments.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              まだメンバーがアサインされていません。「メンバー追加」から割り当てられます。
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-3.5 py-2.5">メンバー</th>
                    <th className="px-3 py-2.5">状態</th>
                    <th className="px-3 py-2.5">稼働率</th>
                    <th className="px-3 py-2.5">役割 / フェーズ</th>
                    <th className="px-3 py-2.5">参画期間</th>
                    <th className="px-3 py-2.5">単価 / 原価 (100%換算)</th>
                    <th className="px-3 py-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {proj.assignments.map((a) => {
                    const ast = ASSIGNMENT_STATUS_META[a.status] || ASSIGNMENT_STATUS_META.active;
                    return (
                      <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="px-3.5 py-2.5">
                          <Link
                            href={`/career/${a.user_id}`}
                            className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400"
                          >
                            {a.user_name}
                          </Link>
                          <div className="text-[11px] text-slate-400">{a.user_department || a.user_role}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ast.badgeClass}`}>
                            {ast.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-extrabold text-slate-800 dark:text-slate-200">
                          {a.allocation_percentage}%
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">
                            {a.role_name || "-"}
                          </div>
                          {a.phases.length > 0 && (
                            <div className="text-[10px] text-slate-400">
                              {a.phases.join("・")}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div>
                            {a.start_date} 〜 {a.end_date || "継続"}
                          </div>
                          {a.is_releasing_soon && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="w-3 h-3" />
                              残り{a.days_until_release}日
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-[11px]">
                          <div>請求: {formatYen(a.billing_unit_price)}</div>
                          <div className="text-slate-400">原価: {formatYen(a.cost_unit_price)}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditAssignment(proj, a)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                              title="アサイン編集"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAssignment(a)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              title="アサイン解除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
