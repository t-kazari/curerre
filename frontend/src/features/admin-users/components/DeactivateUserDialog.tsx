"use client";

import React from "react";
import { ConfirmDialog } from "@/components/ui";
import type { DeactivateDialogState } from "../types";

interface DeactivateUserDialogProps {
  state: DeactivateDialogState;
  loading: boolean;
  onChange: React.Dispatch<React.SetStateAction<DeactivateDialogState>>;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeactivateUserDialog({
  state,
  loading,
  onChange,
  onClose,
  onConfirm,
}: DeactivateUserDialogProps) {
  const user = state.user;

  return (
    <ConfirmDialog
      open={state.open}
      onClose={onClose}
      onConfirm={onConfirm}
      title="社員アカウントの無効化（退職処理）"
      confirmLabel="アカウントを無効化する"
      variant="danger"
      loading={loading}
      description={
        user ? (
          <div className="space-y-3">
            <p>
              <strong>{user.name}</strong>（{user.email}）のアカウントを無効化しますか？
            </p>
            <ul className="list-disc pl-4 space-y-1 text-xs text-fg-secondary">
              <li>ログイン・既存 JWT・タレント検索・社員一覧から即時遮断・除外されます。</li>
              <li>
                有効な AI連携キー / APIトークン（現在 {user.active_pat_count} 本）はすべて自動失効します。
              </li>
              <li>過去の記事・業務経歴書・監査ログ等の履歴データは保持されます。</li>
            </ul>
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-canvas-subtle border border-border-subtle cursor-pointer">
              <input
                type="checkbox"
                checked={state.endActiveAssignments}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    endActiveAssignments: e.target.checked,
                  }))
                }
                className="mt-0.5 w-4 h-4 rounded border-border-highlight text-rose-600 focus:ring-rose-500"
              />
              <span className="text-xs text-foreground leading-relaxed">
                進行中の案件アサイン（現在 {user.active_assignment_count} 件）を本日付で終了（ended）にする
              </span>
            </label>
          </div>
        ) : undefined
      }
    />
  );
}
