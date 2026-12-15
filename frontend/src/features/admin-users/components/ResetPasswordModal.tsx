"use client";

import React from "react";
import { KeyRound } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import type { ResetPasswordModalState } from "../types";

interface ResetPasswordModalProps {
  state: ResetPasswordModalState;
  loading: boolean;
  onChange: React.Dispatch<React.SetStateAction<ResetPasswordModalState>>;
  onClose: () => void;
  onSubmit: () => void;
}

export function ResetPasswordModal({
  state,
  loading,
  onChange,
  onClose,
  onSubmit,
}: ResetPasswordModalProps) {
  return (
    <Modal
      open={state.open}
      onClose={onClose}
      size="md"
      title={
        <span className="inline-flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>一時パスワード再発行</span>
        </span>
      }
      subtitle={
        state.user
          ? `対象: ${state.user.name} (${state.user.email})`
          : undefined
      }
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            キャンセル
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={loading}
            onClick={onSubmit}
            leftIcon={<KeyRound className="w-3.5 h-3.5" />}
          >
            再発行する
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs sm:text-sm text-fg-secondary leading-relaxed">
          対象ユーザーのパスワードを新しい一時パスワードへ上書きします。本人に安全な経路で共有し、ログイン後のパスワード変更を案内してください。
        </p>

        <div className="space-y-2">
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border-subtle bg-canvas-subtle/60 cursor-pointer">
            <input
              type="radio"
              name="pw-reset-mode"
              checked={state.mode === "auto"}
              onChange={() =>
                onChange((prev) => ({ ...prev, mode: "auto", manualPassword: "" }))
              }
              className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <div className="text-xs font-bold text-foreground">
                12文字の安全なパスワードを自動生成（推奨）
              </div>
              <div className="text-[11px] text-fg-secondary mt-0.5">
                発行直後のダイアログに1回のみ表示され、ワンクリックでコピーできます。
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border-subtle bg-canvas-subtle/60 cursor-pointer">
            <input
              type="radio"
              name="pw-reset-mode"
              checked={state.mode === "manual"}
              onChange={() => onChange((prev) => ({ ...prev, mode: "manual" }))}
              className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
            />
            <div className="flex-1 space-y-2">
              <div className="text-xs font-bold text-foreground">
                任意のパスワードを指定（8文字以上）
              </div>
              {state.mode === "manual" && (
                <input
                  type="text"
                  value={state.manualPassword}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, manualPassword: e.target.value }))
                  }
                  placeholder="8文字以上のパスワードを入力"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono rounded-xl border border-border-subtle bg-surface-card text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              )}
            </div>
          </label>
        </div>
      </div>
    </Modal>
  );
}
