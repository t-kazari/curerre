"use client";

import React from "react";
import { Search, RotateCcw } from "lucide-react";
import { Button, Card, CardContent } from "@/components/ui";
import type { SupervisorSimple } from "@/lib/api";
import type { AuditLogFilters } from "../types";

interface AuditFilterBarProps {
  filters: AuditLogFilters;
  availableActions: string[];
  availableEntities: string[];
  operators: SupervisorSimple[];
  onChange: (next: AuditLogFilters) => void;
  onReset: () => void;
}

export function AuditFilterBar({
  filters,
  availableActions,
  availableEntities,
  operators,
  onChange,
  onReset,
}: AuditFilterBarProps) {
  const hasFilter = Boolean(
    filters.keyword.trim() ||
      filters.action ||
      filters.targetEntity ||
      filters.operatorId ||
      filters.dateFrom ||
      filters.dateTo
  );

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* キーワード */}
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-fg-muted absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={filters.keyword}
              onChange={(e) => onChange({ ...filters, keyword: e.target.value })}
              placeholder="詳細・アクション・操作者名で検索..."
              aria-label="監査ログキーワード検索"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* アクション種別 */}
          <div className="lg:col-span-3">
            <select
              value={filters.action}
              onChange={(e) => onChange({ ...filters, action: e.target.value })}
              aria-label="アクション種別で絞り込み"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">すべてのアクション</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          {/* 対象エンティティ */}
          <div className="lg:col-span-2">
            <select
              value={filters.targetEntity}
              onChange={(e) =>
                onChange({ ...filters, targetEntity: e.target.value })
              }
              aria-label="対象エンティティで絞り込み"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">すべての対象</option>
              {availableEntities.map((ent) => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>
          </div>

          {/* 操作者 */}
          <div className="lg:col-span-3">
            <select
              value={filters.operatorId}
              onChange={(e) =>
                onChange({ ...filters, operatorId: e.target.value })
              }
              aria-label="操作者で絞り込み"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">すべての操作者</option>
              {operators.map((op) => (
                <option key={op.id} value={String(op.id)}>
                  {op.name} ({op.email})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-fg-secondary">期間:</span>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
              aria-label="開始日"
              className="px-2.5 py-1.5 rounded-lg border border-border-subtle bg-canvas-subtle/70 text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <span className="text-fg-muted">〜</span>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
              aria-label="終了日"
              className="px-2.5 py-1.5 rounded-lg border border-border-subtle bg-canvas-subtle/70 text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {hasFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onReset}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              条件をリセット
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
