"use client";

import React from "react";
import { UserCog, UserPlus, RefreshCw } from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  Button,
  ConfirmDialog,
  LoadingState,
  PageHeader,
} from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import {
  useAdminUsers,
  UserSummaryCards,
  UserFilterBar,
  UserTable,
  UserFormModal,
  ResetPasswordModal,
  PasswordResultModal,
  DeactivateUserDialog,
} from "@/features/admin-users";

function AdminUsersContent() {
  const vm = useAdminUsers();

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        eyebrow={
          <>
            <UserCog className="w-3.5 h-3.5" />
            <span>管理者専用・アカウントライフサイクル</span>
          </>
        }
        title="社員アカウント管理"
        description="社員アカウントの新規登録・権限ロール変更・部署設定・一時パスワード再発行・退職無効化および再有効化を一元管理します。"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void vm.loadUsers()}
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
              onClick={vm.openCreateModal}
              leftIcon={<UserPlus className="w-3.5 h-3.5" />}
            >
              新規社員を登録
            </Button>
          </>
        }
      />

      <UserSummaryCards
        summary={vm.data}
        quickFilter={vm.quickFilter}
        onChangeQuickFilter={vm.setQuickFilter}
        incompleteOnboardingCount={vm.incompleteOnboardingCount}
        noDepartmentCount={vm.noDepartmentCount}
      />

      <UserFilterBar
        filters={vm.filters}
        departments={vm.departments}
        onChange={vm.setFilters}
        onReset={vm.resetFilters}
      />

      {vm.loading && !vm.data ? (
        <LoadingState message="社員アカウント一覧を読み込んでいます..." />
      ) : vm.error && !vm.data ? (
        <div className="rounded-2xl bg-surface-card border border-rose-200 dark:border-rose-900/60 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-foreground">{vm.error}</p>
          <Button variant="primary" size="sm" onClick={() => void vm.loadUsers()}>
            再試行
          </Button>
        </div>
      ) : (
        <UserTable
          users={vm.filteredUsers}
          currentUserId={vm.currentUser?.id}
          onEdit={vm.openEditModal}
          onResetPassword={vm.openResetPasswordModal}
          onDeactivate={vm.openDeactivateDialog}
          onReactivate={vm.setReactivateTarget}
          onResetFilters={vm.resetFilters}
        />
      )}

      <UserFormModal
        form={vm.userForm}
        departments={vm.departments}
        jobTypes={vm.jobTypes}
        saving={vm.savingUser}
        isEditingSelf={
          vm.userForm.mode === "edit" &&
          vm.userForm.userId === vm.currentUser?.id
        }
        onChange={vm.setUserForm}
        onClose={vm.closeUserForm}
        onSubmit={() => void vm.submitUserForm()}
      />

      <ResetPasswordModal
        state={vm.resetModal}
        loading={vm.resettingPassword}
        onChange={vm.setResetModal}
        onClose={() =>
          vm.setResetModal((prev) => ({ ...prev, open: false, manualPassword: "" }))
        }
        onSubmit={() => void vm.submitResetPassword()}
      />

      <PasswordResultModal
        state={vm.passwordResult}
        onClose={() =>
          vm.setPasswordResult((prev) => ({ ...prev, open: false, password: "" }))
        }
      />

      <DeactivateUserDialog
        state={vm.deactivateDialog}
        loading={vm.deactivating}
        onChange={vm.setDeactivateDialog}
        onClose={() =>
          vm.setDeactivateDialog({
            open: false,
            user: null,
            endActiveAssignments: true,
          })
        }
        onConfirm={() => void vm.confirmDeactivate()}
      />

      <ConfirmDialog
        open={vm.reactivateTarget !== null}
        onClose={() => vm.setReactivateTarget(null)}
        onConfirm={() => void vm.confirmReactivate()}
        title="社員アカウントの再有効化"
        confirmLabel="アカウントを再有効化する"
        variant="primary"
        loading={vm.reactivating}
        description={
          vm.reactivateTarget ? (
            <div className="space-y-2">
              <p>
                <strong>{vm.reactivateTarget.name}</strong>（
                {vm.reactivateTarget.email}）のアカウントを再有効化しますか？
              </p>
              <p className="text-xs text-fg-secondary">
                再有効化後、対象ユーザーは再度ログイン可能になります（無効化時に失効された MCP API トークンは自動復活しません）。
              </p>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <RoleGuard
      allow={ROLE_GROUPS.ADMIN_ONLY}
      title="管理者専用画面です（403）"
      description="社員アカウント管理画面は管理者（admin）ロールのみアクセスできます。"
    >
      <AdminUsersContent />
    </RoleGuard>
  );
}
