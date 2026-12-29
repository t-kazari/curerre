"use client";

import React from "react";
import { Users, UserCheck, UserX, Shield, AlertCircle, Building2 } from "lucide-react";
import { Card, CardContent, RoleBadge } from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import type { AdminUsersResponse } from "@/lib/api";

export type AdminUserQuickFilter = "all" | "incomplete_onboarding" | "no_department";

interface UserSummaryCardsProps {
  summary: Pick<
    AdminUsersResponse,
    "total_count" | "active_count" | "inactive_count" | "role_counts"
  > | null;
  quickFilter?: AdminUserQuickFilter;
  onChangeQuickFilter?: (next: AdminUserQuickFilter) => void;
  incompleteOnboardingCount?: number;
  noDepartmentCount?: number;
}

export function UserSummaryCards({
  summary,
  quickFilter = "all",
  onChangeQuickFilter,
  incompleteOnboardingCount = 0,
  noDepartmentCount = 0,
}: UserSummaryCardsProps) {
  const total = summary?.total_count ?? 0;
  const active = summary?.active_count ?? 0;
  const inactive = summary?.inactive_count ?? 0;
  const roleCounts = summary?.role_counts ?? {};

  const showQuickFilters =
    Boolean(onChangeQuickFilter) &&
    (incompleteOnboardingCount > 0 ||
      noDepartmentCount > 0 ||
      quickFilter !== "all");

  const toggleQuickFilter = (target: Exclude<AdminUserQuickFilter, "all">) => {
    if (!onChangeQuickFilter) return;
    onChangeQuickFilter(quickFilter === target ? "all" : target);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card>
        <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-fg-secondary">全社員アカウント</p>
            <p className="text-2xl font-extrabold text-foreground mt-1 tabular-nums">
              {total}
              <span className="text-xs font-semibold text-fg-muted ml-1">名</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-fg-secondary">有効アカウント</p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {active}
              <span className="text-xs font-semibold text-fg-muted ml-1">名</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-fg-secondary">退職・無効化済み</p>
            <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
              {inactive}
              <span className="text-xs font-semibold text-fg-muted ml-1">名</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-fg-secondary">ロール内訳（有効）</p>
            <Shield className="w-4 h-4 text-fg-muted" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_GROUPS.ALL_AUTHENTICATED.map((roleKey) => (
              <div
                key={roleKey}
                className="inline-flex items-center gap-1 rounded-lg bg-canvas-subtle px-1.5 py-0.5 border border-border-subtle"
              >
                <RoleBadge role={roleKey} short />
                <span className="text-xs font-bold text-foreground tabular-nums">
                  {roleCounts[roleKey] ?? 0}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      </div>

      {showQuickFilters && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-fg-secondary">
            要確認クイックフィルタ（有効アカウント）:
          </span>
          <button
            type="button"
            onClick={() => toggleQuickFilter("incomplete_onboarding")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              quickFilter === "incomplete_onboarding"
                ? "bg-amber-600 dark:bg-amber-500 text-white border-amber-600 dark:border-amber-500 shadow-xs"
                : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/50"
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>初期設定未完</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                quickFilter === "incomplete_onboarding"
                  ? "bg-white/25 text-white"
                  : "bg-amber-200/70 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200"
              }`}
            >
              {incompleteOnboardingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleQuickFilter("no_department")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              quickFilter === "no_department"
                ? "bg-rose-600 dark:bg-rose-500 text-white border-rose-600 dark:border-rose-500 shadow-xs"
                : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/50"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>部署未設定</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                quickFilter === "no_department"
                  ? "bg-white/25 text-white"
                  : "bg-rose-200/70 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200"
              }`}
            >
              {noDepartmentCount}
            </span>
          </button>

          {quickFilter !== "all" && (
            <button
              type="button"
              onClick={() => onChangeQuickFilter?.("all")}
              className="text-xs font-semibold text-fg-secondary hover:text-foreground underline underline-offset-2 ml-1 cursor-pointer"
            >
              解除
            </button>
          )}
        </div>
      )}
    </div>
  );
}
