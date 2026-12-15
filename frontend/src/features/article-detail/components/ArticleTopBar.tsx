"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Edit3, Trash2 } from "lucide-react";
import type { ArticleDetail } from "@/lib/api";

interface ArticleTopBarProps {
  article: ArticleDetail;
  isAuthorOrManager: boolean;
  isApprover: boolean;
  publishing: boolean;
  onRequestPublish: () => void;
  onRequestDelete: () => void;
}

export function ArticleTopBar({
  article,
  isAuthorOrManager,
  isApprover,
  publishing,
  onRequestPublish,
  onRequestDelete,
}: ArticleTopBarProps) {
  return (
    <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 flex-wrap">
        <Link
          href="/knowledge"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ナレッジ一覧へ戻る</span>
        </Link>

        {/* 編集・公開・削除アクション */}
        {isAuthorOrManager && (
          <div className="flex items-center gap-2 flex-wrap">
            {!article.is_published && (
              <button
                type="button"
                onClick={onRequestPublish}
                disabled={publishing}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {publishing
                    ? "公開中..."
                    : isApprover
                    ? "承認して公開する"
                    : "この記事を公開する"}
                </span>
              </button>
            )}
            <Link
              href={`/knowledge/articles/${article.id}/edit`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>編集</span>
            </Link>
            <button
              type="button"
              onClick={onRequestDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>削除</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
