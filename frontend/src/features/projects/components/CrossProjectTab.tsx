"use client";

import React from "react";
import { Search } from "lucide-react";
import type {
  AccountItem,
  ProjectAssignmentItem,
  ProjectItem,
  Skill,
} from "@/lib/api";
import {
  CONTRACT_TYPE_META,
  IMPORTANCE_META,
  PROJECT_STATUS_META,
} from "../constants";
import { ProjectCard } from "./ProjectCard";

interface CrossProjectTabProps {
  projects: ProjectItem[];
  accounts: AccountItem[];
  skills: Skill[];
  loading: boolean;
  keyword: string;
  onChangeKeyword: (value: string) => void;
  filterAccountId: string;
  onChangeFilterAccountId: (value: string) => void;
  filterAccountImportance: string;
  onChangeFilterAccountImportance: (value: string) => void;
  filterImportance: string;
  onChangeFilterImportance: (value: string) => void;
  filterStatus: string;
  onChangeFilterStatus: (value: string) => void;
  filterContractType: string;
  onChangeFilterContractType: (value: string) => void;
  filterSkillId: string;
  onChangeFilterSkillId: (value: string) => void;
  expandedProjects: Record<number, boolean>;
  onToggleProjectExpanded: (projectId: number) => void;
  onOpenMatching: (project: ProjectItem) => void;
  onAddAssignment: (project: ProjectItem) => void;
  onEditProject: (project: ProjectItem) => void;
  onDeleteProject: (project: ProjectItem) => void;
  onEditAssignment: (project: ProjectItem, assignment: ProjectAssignmentItem) => void;
  onDeleteAssignment: (assignment: ProjectAssignmentItem) => void;
}

export function CrossProjectTab({
  projects,
  accounts,
  skills,
  loading,
  keyword,
  onChangeKeyword,
  filterAccountId,
  onChangeFilterAccountId,
  filterAccountImportance,
  onChangeFilterAccountImportance,
  filterImportance,
  onChangeFilterImportance,
  filterStatus,
  onChangeFilterStatus,
  filterContractType,
  onChangeFilterContractType,
  filterSkillId,
  onChangeFilterSkillId,
  expandedProjects,
  onToggleProjectExpanded,
  onOpenMatching,
  onAddAssignment,
  onEditProject,
  onDeleteProject,
  onEditAssignment,
  onDeleteAssignment,
}: CrossProjectTabProps) {
  return (
    <div className="space-y-4">
      {/* フィルタバー */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 text-xs">
        <div className="relative xl:col-span-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => onChangeKeyword(e.target.value)}
            placeholder="案件・アカウント・技術・社員"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={filterAccountId}
          onChange={(e) => onChangeFilterAccountId(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="">すべてのアカウント</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name} (重要度{acc.importance})
            </option>
          ))}
        </select>
        <select
          value={filterAccountImportance}
          onChange={(e) => onChangeFilterAccountImportance(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="">アカウント重要度: すべて</option>
          {Object.entries(IMPORTANCE_META).map(([k, v]) => (
            <option key={k} value={k}>
              顧客 {v.label}
            </option>
          ))}
        </select>
        <select
          value={filterImportance}
          onChange={(e) => onChangeFilterImportance(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="">案件重要度: すべて</option>
          {Object.entries(IMPORTANCE_META).map(([k, v]) => (
            <option key={k} value={k}>
              案件 {v.label}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => onChangeFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="">すべてのステータス</option>
          {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select
          value={filterContractType}
          onChange={(e) => onChangeFilterContractType(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="">すべての契約形態</option>
          {Object.entries(CONTRACT_TYPE_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select
          value={filterSkillId}
          onChange={(e) => onChangeFilterSkillId(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="">すべての使用スキル</option>
          {skills.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-20 text-center text-xs text-slate-400">案件一覧を読み込み中...</div>
      ) : projects.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
          条件に一致する現場・プロジェクトが見つかりませんでした。
        </div>
      ) : (
        <div className="space-y-4">
          {projects.map((proj) => (
            <ProjectCard
              key={proj.id}
              project={proj}
              showAccountBadge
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
  );
}
