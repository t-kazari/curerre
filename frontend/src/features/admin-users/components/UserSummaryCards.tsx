"use client";

import React from "react";
import { Users, UserCheck, UserX, Shield } from "lucide-react";
import { Card, CardContent, RoleBadge } from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import type { AdminUsersResponse } from "@/lib/api";

interface UserSummaryCardsProps {
  summary: Pick<
    AdminUsersResponse,
    "total_count" | "active_count" | "inactive_count" | "role_counts"
  > | null;
}

export function UserSummaryCards({ summary }: UserSummaryCardsProps) {
  const total = summary?.total_count ?? 0;
  const active = summary?.active_count ?? 0;
  const inactive = summary?.inactive_count ?? 0;
  const roleCounts = summary?.role_counts ?? {};

  return (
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
  );
}
