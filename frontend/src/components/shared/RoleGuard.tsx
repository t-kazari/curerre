"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useCurrentUser } from "@/context/UserContext";
import { hasAnyRole, type UserRole } from "@/lib/auth/rbac";
import { LoadingState } from "@/components/ui/LoadingState";

export interface RoleGuardProps {
  /** 許可するロール一覧 */
  allow: readonly UserRole[];
  /** メンターフラグ保有者も許可するか（コース作成画面等向け） */
  allowMentor?: boolean;
  /** カスタム権限エラー表示 */
  fallback?: React.ReactNode;
  title?: string;
  description?: string;
  children: React.ReactNode;
}

export function RoleGuard({
  allow,
  allowMentor = false,
  fallback,
  title = "アクセス権限がありません",
  description = "この画面を表示・操作するには権限が必要です。必要に応じて管理者へお問い合わせください。",
  children,
}: RoleGuardProps) {
  const { currentUser, isLoading } = useCurrentUser();

  if (isLoading) {
    return <LoadingState message="権限を確認しています..." fullHeight />;
  }

  const authorized =
    hasAnyRole(currentUser?.role, allow) ||
    (allowMentor && !!currentUser?.is_mentor);

  if (!authorized) {
    if (fallback) return <>{fallback}</>;
    return (
      <div className="max-w-lg mx-auto my-16 p-8 rounded-2xl bg-surface-card border border-border-subtle shadow-xs text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-foreground">{title}</h2>
          <p className="text-xs sm:text-sm text-fg-secondary leading-relaxed">
            {description}
          </p>
        </div>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            ダッシュボードへ戻る
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
