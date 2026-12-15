"use client";

import React from "react";
import { ScrollText, Download, RefreshCw } from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { Button, LoadingState, PageHeader } from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import {
  useAdminAuditLogs,
  AuditFilterBar,
  AuditLogTable,
} from "@/features/admin-audit";

function AdminAuditLogsContent() {
  const vm = useAdminAuditLogs();

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6 pb-16">
      <PageHeader
        eyebrow={
          <>
            <ScrollText className="w-3.5 h-3.5" />
            <span>管理者専用・セキュリティ監査</span>
          </>
        }
        title="監査ログ"
        description="社員アカウント管理操作・認証・MCP下書き作成・公開承認・経歴書エクスポート等のシステム操作履歴を検索し、CSV出力できます。"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void vm.loadLogs()}
              disabled={vm.loading}
              leftIcon={
                <RefreshCw
                  className={`w-3.5 h-3.5 ${vm.loading ? "animate-spin" : ""}`}
                />
              }
            >
              更新
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={vm.exportingCsv}
              onClick={() => void vm.handleExportCsv()}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              CSV エクスポート
            </Button>
          </>
        }
      />

      <AuditFilterBar
        filters={vm.filters}
        availableActions={vm.data?.available_actions ?? []}
        availableEntities={vm.data?.available_entities ?? []}
        operators={vm.allUsers}
        onChange={vm.setFilters}
        onReset={vm.resetFilters}
      />

      {vm.loading && !vm.data ? (
        <LoadingState message="監査ログを読み込んでいます..." />
      ) : vm.error && !vm.data ? (
        <div className="rounded-2xl bg-surface-card border border-rose-200 dark:border-rose-900/60 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-foreground">{vm.error}</p>
          <Button variant="primary" size="sm" onClick={() => void vm.loadLogs()}>
            再試行
          </Button>
        </div>
      ) : (
        <AuditLogTable
          logs={vm.data?.logs ?? []}
          totalCount={vm.data?.total_count ?? 0}
          page={vm.page}
          pageSize={vm.pageSize}
          totalPages={vm.totalPages}
          onPageChange={vm.setPage}
          onResetFilters={vm.resetFilters}
        />
      )}
    </div>
  );
}

export default function AdminAuditLogsPage() {
  return (
    <RoleGuard
      allow={ROLE_GROUPS.ADMIN_ONLY}
      title="管理者専用画面です（403）"
      description="監査ログ画面は管理者（admin）ロールのみアクセスできます。"
    >
      <AdminAuditLogsContent />
    </RoleGuard>
  );
}
