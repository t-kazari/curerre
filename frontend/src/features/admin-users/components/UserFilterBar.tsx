"use client";

import React from "react";
import { Search, RotateCcw } from "lucide-react";
import { Button, Card, CardContent } from "@/components/ui";
import { ROLE_GROUPS, ROLE_META } from "@/lib/auth/rbac";
import type { AdminUserFilters } from "../types";

interface UserFilterBarProps {
  filters: AdminUserFilters;
  departments: string[];
  onChange: (next: AdminUserFilters) => void;
  onReset: () => void;
}

export function UserFilterBar({
  filters,
  departments,
  onChange,
  onReset,
}: UserFilterBarProps) {
  const hasFilter =
    Boolean(filters.keyword.trim()) ||
    Boolean(filters.role) ||
    Boolean(filters.department) ||
    !filters.includeInactive;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* キーワード検索 */}
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-fg-muted absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={filters.keyword}
              onChange={(e) => onChange({ ...filters, keyword: e.target.value })}
              placeholder="氏名・ヨミガナ・メール・部署で検索..."
              aria-label="社員キーワード検索"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* ロールフィルタ */}
          <div className="lg:col-span-2">
            <select
              value={filters.role}
              onChange={(e) => onChange({ ...filters, role: e.target.value })}
              aria-label="ロールで絞り込み"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">すべてのロール</option>
              {ROLE_GROUPS.ALL_AUTHENTICATED.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
          </div>

          {/* 部署フィルタ */}
          <div className="lg:col-span-3">
            <select
              value={filters.department}
              onChange={(e) => onChange({ ...filters, department: e.target.value })}
              aria-label="部署で絞り込み"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">すべての部署</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {/* 有効/無効フィルタ */}
          <div className="lg:col-span-3 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-fg-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={filters.includeInactive}
                onChange={(e) =>
                  onChange({ ...filters, includeInactive: e.target.checked })
                }
                className="w-4 h-4 rounded border-border-highlight text-indigo-600 focus:ring-indigo-500"
              />
              <span>無効化済みも表示</span>
            </label>

            {hasFilter && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onReset}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                リセット
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
