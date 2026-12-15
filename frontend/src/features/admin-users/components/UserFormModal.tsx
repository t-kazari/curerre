"use client";

import React from "react";
import { UserPlus, Save } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { ROLE_GROUPS, ROLE_META } from "@/lib/auth/rbac";
import type { JobType } from "@/lib/api";
import type { UserFormState } from "../types";

interface UserFormModalProps {
  form: UserFormState;
  departments: string[];
  jobTypes: JobType[];
  saving: boolean;
  isEditingSelf: boolean;
  onChange: React.Dispatch<React.SetStateAction<UserFormState>>;
  onClose: () => void;
  onSubmit: () => void;
}

export function UserFormModal({
  form,
  departments,
  jobTypes,
  saving,
  isEditingSelf,
  onChange,
  onClose,
  onSubmit,
}: UserFormModalProps) {
  const isCreate = form.mode === "create";

  return (
    <Modal
      open={form.open}
      onClose={onClose}
      size="lg"
      title={isCreate ? "新規社員アカウント登録" : "社員アカウント編集"}
      subtitle={
        isCreate
          ? "社員の基本情報・権限ロール・初期パスワードを設定します。"
          : "氏名・メールアドレス・部署・権限ロール・目標職種を更新します。"
      }
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            キャンセル
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            onClick={onSubmit}
            leftIcon={
              isCreate ? (
                <UserPlus className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )
            }
          >
            {isCreate ? "登録する" : "変更を保存"}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-user-name"
              className="block text-xs font-bold text-foreground"
            >
              氏名 <span className="text-rose-500">*</span>
            </label>
            <input
              id="admin-user-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => onChange((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="例: 山田 太郎"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-user-name-kana"
              className="block text-xs font-bold text-foreground"
            >
              ヨミガナ（フリガナ）
            </label>
            <input
              id="admin-user-name-kana"
              type="text"
              value={form.name_kana}
              onChange={(e) => onChange((prev) => ({ ...prev, name_kana: e.target.value }))}
              placeholder="例: ヤマダ タロウ"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="admin-user-email"
            className="block text-xs font-bold text-foreground"
          >
            メールアドレス <span className="text-rose-500">*</span>
          </label>
          <input
            id="admin-user-email"
            type="email"
            required
            value={form.email}
            onChange={(e) => onChange((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="例: taro.yamada@example.com"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-user-role"
              className="block text-xs font-bold text-foreground"
            >
              権限ロール <span className="text-rose-500">*</span>
            </label>
            <select
              id="admin-user-role"
              value={form.role}
              disabled={isEditingSelf}
              onChange={(e) => onChange((prev) => ({ ...prev, role: e.target.value }))}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
            >
              {ROLE_GROUPS.ALL_AUTHENTICATED.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label} ({r})
                </option>
              ))}
            </select>
            {isEditingSelf && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                自分自身の管理者ロールは変更できません。
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-user-dept"
              className="block text-xs font-bold text-foreground"
            >
              部署
            </label>
            <input
              id="admin-user-dept"
              type="text"
              list="admin-user-department-options"
              value={form.department}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, department: e.target.value }))
              }
              placeholder="例: クラウド推進部 / 法人営業部"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <datalist id="admin-user-department-options">
              {departments.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-user-job-type"
              className="block text-xs font-bold text-foreground"
            >
              目標職種
            </label>
            <select
              id="admin-user-job-type"
              value={form.target_job_type_id}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, target_job_type_id: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">未設定</option>
              {jobTypes.map((jt) => (
                <option key={jt.id} value={String(jt.id)}>
                  {jt.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-user-teams"
              className="block text-xs font-bold text-foreground"
            >
              Teams / チャットID
            </label>
            <input
              id="admin-user-teams"
              type="text"
              value={form.teams_id}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, teams_id: e.target.value }))
              }
              placeholder="任意"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-border-subtle bg-canvas-subtle/70 text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="pt-1">
          <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.is_mentor}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, is_mentor: e.target.checked }))
              }
              className="w-4 h-4 rounded border-border-highlight text-indigo-600 focus:ring-indigo-500"
            />
            <span>社内メンターとして認定する（学習コース作成やメンター表示の対象）</span>
          </label>
        </div>

        {isCreate && (
          <div className="p-3.5 rounded-xl bg-canvas-subtle border border-border-subtle space-y-2">
            <label
              htmlFor="admin-user-password"
              className="block text-xs font-bold text-foreground"
            >
              初期パスワード（任意・空欄で12文字の安全なパスワードを自動生成）
            </label>
            <input
              id="admin-user-password"
              type="text"
              value={form.initial_password}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, initial_password: e.target.value }))
              }
              placeholder="指定する場合は8文字以上（空欄推奨）"
              className="w-full px-3 py-2 text-xs sm:text-sm font-mono rounded-xl border border-border-subtle bg-surface-card text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <p className="text-[11px] text-fg-secondary">
              空欄で登録するとランダムな初期パスワードが生成され、登録完了画面で1回だけコピーできます。
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
}
