"use client";

import React, { use, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import CareerSheetTab from "@/components/career/CareerSheetTab";
import { ArrowLeft, FileText, Search } from "lucide-react";

interface MemberCareerPageProps {
  params: Promise<{ userId: string }>;
}

export default function MemberCareerPage({ params }: MemberCareerPageProps) {
  const resolved = use(params);
  const targetUserId = Number(resolved.userId);
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading } = useCurrentUser();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || (!isAuthenticated && !currentUser)) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-500 dark:text-slate-400">認証状態を確認しています...</p>
      </div>
    );
  }

  if (Number.isNaN(targetUserId) || targetUserId <= 0) {
    return (
      <div className="max-w-md mx-auto mt-16 p-6 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
          不正なユーザーIDが指定されました。
        </p>
        <Link
          href="/talent"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
        >
          <Search className="w-3.5 h-3.5" />
          <span>タレント検索へ戻る</span>
        </Link>
      </div>
    );
  }

  const isViewingSelf = currentUser?.id === targetUserId;

  return (
    <div className="space-y-6 pb-16">
      {/* パンくず・戻り導線（印刷時は非表示） */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/talent"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>タレント検索へ戻る</span>
          </Link>
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              業務経歴書
            </h1>
          </div>
        </div>

        {isViewingSelf && (
          <Link
            href="/?tab=career"
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            マイダッシュボードの業務経歴書タブで開く →
          </Link>
        )}
      </div>

      {/* 他メンバー閲覧時は誤送信防止のためイニシャルマスキングON・プレビューを初期値 */}
      <CareerSheetTab
        targetUserId={targetUserId}
        defaultMasked={!isViewingSelf}
        defaultMode={isViewingSelf ? "edit" : "preview"}
      />
    </div>
  );
}
