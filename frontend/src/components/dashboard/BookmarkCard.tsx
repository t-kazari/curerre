"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Bookmark, FileText, Code2, ArrowRight } from "lucide-react";
import { fetchBookmarks, BookmarkItem } from "@/lib/api";
import { useCurrentUser } from "@/context/UserContext";

export default function BookmarkCard() {
  const { currentUser } = useCurrentUser();
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = currentUser?.id;

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    fetchBookmarks(userId)
      .then((data) => {
        if (isMounted) {
          setBookmarks(data.bookmarks.slice(0, 4));
        }
      })
      .catch((e) => console.error("Failed to load bookmarks for dashboard", e))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-amber-500 fill-amber-500" />
          <span>保存したナレッジ (お気に入り)</span>
        </h2>
        <Link
          href="/knowledge?tab=bookmarks"
          className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 transition"
        >
          <span>すべて見る</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-6 text-xs text-slate-400">ブックマークを読み込み中...</div>
      ) : bookmarks.length === 0 ? (
        <div className="text-center py-6 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
          <Bookmark className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
          <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">保存したナレッジはありません</p>
          <p className="text-xs text-slate-400 mt-0.5">
            気になる技術記事やコードスニペットをブックマークするとここに表示されます。
          </p>
          <Link
            href="/knowledge"
            className="inline-flex items-center gap-1 mt-3 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            ナレッジを探す
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {bookmarks.map((bm) => (
            <Link
              key={bm.id}
              href={bm.target_type === "article" ? `/knowledge/articles/${bm.target_id}` : `/knowledge?tab=snippets`}
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-all group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="p-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700 shrink-0">
                  {bm.target_type === "article" ? <FileText className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
                </span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                  {bm.title}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 shrink-0 ml-2 font-mono">
                {bm.author_name}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
