"use client";

import React, { useState } from "react";
import { Copy, Check, ShieldAlert } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useToast } from "@/context/ToastContext";
import type { PasswordResultState } from "../types";

interface PasswordResultModalProps {
  state: PasswordResultState;
  onClose: () => void;
}

export function PasswordResultModal({ state, onClose }: PasswordResultModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(state.password);
      setCopied(true);
      showToast("パスワードをクリップボードにコピーしました。", "success");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast("コピーに失敗しました。手動で選択してコピーしてください。", "error");
    }
  };

  return (
    <Modal
      open={state.open}
      onClose={() => {
        setCopied(false);
        onClose();
      }}
      closeOnBackdrop={false}
      size="md"
      title={state.title}
      subtitle={`${state.userName} (${state.email})`}
      footer={
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setCopied(false);
            onClose();
          }}
        >
          確認して閉じる
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            セキュリティ保護のため、生成されたパスワードはこの画面を閉じると再表示できません。必ず今コピーして対象者へ安全に共有してください。
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-fg-secondary">
            発行された一時パスワード
          </span>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3.5 py-2.5 rounded-xl bg-canvas-subtle border border-border-subtle font-mono text-sm font-bold text-foreground select-all break-all">
              {state.password}
            </code>
            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleCopy()}
              leftIcon={
                copied ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )
              }
            >
              {copied ? "コピー済み" : "コピー"}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
