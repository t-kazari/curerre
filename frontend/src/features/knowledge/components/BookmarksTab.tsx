import React from "react";
import Link from "next/link";
import {
  FileText,
  Code,
  User as UserIcon,
  ChevronRight,
  Bookmark,
} from "lucide-react";
import type { BookmarkItem } from "@/lib/api";
import type { BookmarkFilterKey, KnowledgeTabKey } from "../hooks/useKnowledgePage";
import { ErrorState } from "@/components/ui";

export interface BookmarksTabProps {
  bookmarks: BookmarkItem[];
  bookmarkFilter: BookmarkFilterKey;
  onChangeFilter: (filter: BookmarkFilterKey) => void;
  totalBookmarksCount: number;
  loadingBookmarks: boolean;
  error?: string | null;
  onRetry?: () => void;
  onToggleBookmark: (
    targetType: "article" | "snippet",
    targetId: number
  ) => void;
  onNavigateTab: (tab: KnowledgeTabKey) => void;
}

export function BookmarksTab({
  bookmarks,
  bookmarkFilter,
  onChangeFilter,
  totalBookmarksCount,
  loadingBookmarks,
  error,
  onRetry,
  onToggleBookmark,
  onNavigateTab,
}: BookmarksTabProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => onChangeFilter("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              bookmarkFilter === "all"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            すべて ({totalBookmarksCount})
          </button>
          <button
            type="button"
            onClick={() => onChangeFilter("article")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
              bookmarkFilter === "article"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            <span>記事のみ</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeFilter("snippet")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
              bookmarkFilter === "snippet"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Code className="w-3.5 h-3.5 text-emerald-600" />
            <span>スニペット・テンプレートのみ</span>
          </button>
        </div>

        <div className="text-xs text-slate-500 flex items-center gap-1">
          <Bookmark className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
          <span>ブックマーク一覧（個人用）</span>
        </div>
      </div>

      {loadingBookmarks ? (
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
          保存したナレッジを読み込み中...
        </div>
      ) : error ? (
        <ErrorState
          title="ブックマークの読み込みに失敗しました"
          description={error}
          onRetry={onRetry}
        />
      ) : bookmarks.length === 0 ? (
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
          <Bookmark className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
            保存されたナレッジはありません
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 max-w-sm mx-auto leading-relaxed">
            業務でよく参照する記事や定型テンプレート・スニペットの「ブックマーク」アイコンをクリックすると、ここにお気に入りが集約されます。
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab("articles")}
              className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>記事を探す</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("snippets")}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Code className="w-4 h-4" />
              <span>テンプレートを探す</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {bookmarks.map((bm) => (
            <div
              key={bm.id}
              className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1 ${
                      bm.target_type === "article"
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60"
                        : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                    }`}
                  >
                    {bm.target_type === "article" ? (
                      <>
                        <FileText className="w-3 h-3" />
                        <span>記事</span>
                      </>
                    ) : (
                      <>
                        <Code className="w-3 h-3" />
                        <span>テンプレート ({bm.extra_info})</span>
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(bm.target_type, bm.target_id)}
                    title="ブックマークを解除"
                    className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 p-1 rounded-lg transition cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4 fill-amber-500 text-amber-500" />
                  </button>
                </div>

                <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 line-clamp-2 mb-2 leading-snug">
                  {bm.title}
                </h4>

                {bm.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mb-4">
                    {bm.description}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-1.5 truncate max-w-[150px]">
                  <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate text-slate-700 dark:text-slate-300 font-medium">
                    {bm.author_name}
                  </span>
                </div>

                <Link
                  href={bm.detail_url}
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition"
                >
                  <span>開く</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
