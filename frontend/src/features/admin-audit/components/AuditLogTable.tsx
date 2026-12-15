"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ScrollText,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, type BadgeVariant } from "@/components/ui";
import type { AdminAuditLogItem } from "@/lib/api";

interface AuditLogTableProps {
  logs: AdminAuditLogItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  onResetFilters: () => void;
}

function getActionBadgeVariant(action: string): BadgeVariant {
  const upper = action.toUpperCase();
  if (
    upper.includes("DEACTIVATE") ||
    upper.includes("DELETE") ||
    upper.includes("REVOKE")
  ) {
    return "danger";
  }
  if (upper.includes("RESET_PASSWORD") || upper.includes("ADMIN_UPDATE")) {
    return "warning";
  }
  if (
    upper.includes("CREATE") ||
    upper.includes("REACTIVATE") ||
    upper.includes("PUBLISH")
  ) {
    return "success";
  }
  if (upper.startsWith("MCP_")) {
    return "purple";
  }
  if (upper.startsWith("ADMIN_")) {
    return "info";
  }
  return "default";
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${yyyy}/${mm}/${dd} ${hh}:${min}:${ss}`;
  } catch {
    return iso;
  }
}

function formatDetailsText(raw?: string | null): string {
  if (!raw) return "";
  try {
    const parsed: unknown = JSON.parse(raw);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return raw;
  }
}

export function AuditLogTable({
  logs,
  totalCount,
  page,
  pageSize,
  totalPages,
  onPageChange,
  onResetFilters,
}: AuditLogTableProps) {
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (logs.length === 0) {
    return (
      <EmptyState
        icon={<ScrollText className="w-5 h-5" />}
        title="一致する監査ログが見つかりませんでした"
        description="検索条件や期間フィルタを変更してお試しください。"
        action={
          <Button variant="secondary" size="sm" onClick={onResetFilters}>
            条件をリセット
          </Button>
        }
      />
    );
  }

  const startIndex = page * pageSize + 1;
  const endIndex = Math.min(totalCount, page * pageSize + logs.length);

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border-subtle bg-canvas-subtle/80 text-[11px] font-bold text-fg-secondary uppercase tracking-wider">
              <th className="py-3 px-4 whitespace-nowrap">日時</th>
              <th className="py-3 px-3 whitespace-nowrap">操作者</th>
              <th className="py-3 px-3 whitespace-nowrap">アクション</th>
              <th className="py-3 px-3 whitespace-nowrap">対象</th>
              <th className="py-3 px-4">詳細</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-xs sm:text-sm">
            {logs.map((log) => {
              const hasDetails = Boolean(log.details && log.details.trim().length > 0);
              const isExpanded = !!expandedIds[log.id];

              return (
                <React.Fragment key={log.id}>
                  <tr className="hover:bg-canvas-subtle/60 transition-colors align-top">
                    <td className="py-3 px-4 font-mono text-xs text-fg-secondary whitespace-nowrap tabular-nums">
                      {formatTimestamp(log.created_at)}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {log.operator_name ? (
                        <div>
                          <div className="text-xs font-bold text-foreground">
                            {log.operator_name}
                          </div>
                          {log.operator_email && (
                            <div className="text-[11px] text-fg-muted">
                              {log.operator_email}
                            </div>
                          )}
                        </div>
                      ) : log.operator_id ? (
                        <span className="text-xs text-fg-secondary font-mono">
                          User #{log.operator_id}
                        </span>
                      ) : (
                        <span className="text-xs text-fg-muted">System</span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge variant={getActionBadgeVariant(log.action)} size="sm">
                        <span className="font-mono">{log.action}</span>
                      </Badge>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap font-mono text-xs text-foreground">
                      <span>{log.target_entity}</span>
                      {log.target_id !== null && log.target_id !== undefined && (
                        <span className="text-fg-muted ml-1">#{log.target_id}</span>
                      )}
                    </td>

                    <td className="py-3 px-4 min-w-[240px] max-w-md">
                      {!hasDetails ? (
                        <span className="text-xs text-fg-muted">-</span>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs text-fg-secondary font-mono truncate max-w-xs sm:max-w-sm">
                            {log.details}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleExpand(log.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors shrink-0 cursor-pointer"
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>閉じる</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>詳細</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>

                  {hasDetails && isExpanded && (
                    <tr className="bg-canvas-subtle/50">
                      <td colSpan={5} className="px-4 py-3">
                        <pre className="p-3 rounded-xl bg-surface-card border border-border-subtle text-xs font-mono text-foreground overflow-x-auto whitespace-pre-wrap break-all">
                          {formatDetailsText(log.details)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ページネーション */}
      <div className="px-4 py-3 border-t border-border-subtle bg-canvas-subtle/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-fg-secondary">
        <div className="tabular-nums">
          全 <strong className="text-foreground">{totalCount}</strong> 件中{" "}
          <strong className="text-foreground">
            {startIndex}〜{endIndex}
          </strong>{" "}
          件を表示（{page + 1} / {totalPages} ページ）
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 0}
            onClick={() => onPageChange(page - 1)}
            leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
          >
            前へ
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={page + 1 >= totalPages}
            onClick={() => onPageChange(page + 1)}
            rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
          >
            次へ
          </Button>
        </div>
      </div>
    </Card>
  );
}
