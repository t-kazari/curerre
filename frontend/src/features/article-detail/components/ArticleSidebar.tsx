"use client";

import React from "react";
import Link from "next/link";
import {
  ListTree,
  Award,
  Flame,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import type { ArticleDetail, KnowledgeContributorBadge } from "@/lib/api";
import type { TocItem } from "../hooks/useArticleDetail";

interface ArticleSidebarProps {
  article: ArticleDetail;
  contributorBadge: KnowledgeContributorBadge | null;
  tocItems: TocItem[];
  activeHeadingId: string | null;
  onSelectHeading: (id: string) => void;
}

export function ArticleSidebar({
  article,
  contributorBadge,
  tocItems,
  activeHeadingId,
  onSelectHeading,
}: ArticleSidebarProps) {
  const authorDepartment =
    "author_department" in article &&
    typeof article.author_department === "string"
      ? article.author_department
      : undefined;

  return (
    <aside className="hidden lg:block lg:col-span-4 space-y-6 sticky top-24 self-start">
      {/* 目次ウィジェット */}
      {tocItems.length > 0 && (
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100">
            <ListTree className="w-4 h-4 text-indigo-600" />
            <span>目次 (Contents)</span>
            <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded font-mono">
              {tocItems.length}
            </span>
          </div>
          <nav className="mt-3 max-h-[420px] overflow-y-auto pr-1 space-y-1 text-xs">
            {tocItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectHeading(item.id);
                  document
                    .getElementById(item.id)
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                style={{
                  paddingLeft: `${Math.max(0, item.level - 2) * 12}px`,
                }}
                className={`block py-1.5 px-2 rounded-lg transition leading-snug truncate ${
                  activeHeadingId === item.id
                    ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {item.text}
              </a>
            ))}
          </nav>
        </div>
      )}

      {/* 執筆者貢献度バッジ ウィジェット */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100">
          <Award className="w-4 h-4 text-amber-500" />
          <span>執筆者プロフィール</span>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-black text-base flex items-center justify-center shadow-xs shrink-0">
              {article.author_name.slice(0, 1)}
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {article.author_name}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {article.author_job_type || authorDepartment || "メンバー"}
              </p>
            </div>
          </div>

          {/* 執筆者貢献度称号 */}
          {contributorBadge && contributorBadge.tier !== "none" ? (
            <div
              className={`p-3 rounded-xl border flex items-center gap-2.5 ${
                contributorBadge.tier === "evangelist"
                  ? "bg-gradient-to-r from-amber-500/10 to-orange-500/10 border-amber-300/60 text-amber-800 dark:text-amber-200"
                  : contributorBadge.tier === "specialist"
                  ? "bg-gradient-to-r from-indigo-500/10 to-blue-500/10 border-indigo-300/60 text-indigo-800 dark:text-indigo-200"
                  : "bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border-emerald-300/60 text-emerald-800 dark:text-emerald-200"
              }`}
            >
              <div className="p-1.5 rounded-lg bg-white dark:bg-slate-800 shadow-2xs">
                {contributorBadge.tier === "evangelist" ? (
                  <Flame className="w-4 h-4 text-amber-500" />
                ) : contributorBadge.tier === "specialist" ? (
                  <Award className="w-4 h-4 text-indigo-600" />
                ) : (
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                )}
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-semibold">
                  ナレッジ貢献度バッジ
                </span>
                <span className="text-xs font-black">
                  {contributorBadge.label}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
              <span>ナレッジ執筆者</span>
            </div>
          )}

          {/* 執筆統計 */}
          {contributorBadge && (
            <div className="grid grid-cols-2 gap-2 pt-2 text-center text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 border border-slate-100 dark:border-slate-750">
                <span className="text-[11px] text-slate-400 block">
                  公開記事数
                </span>
                <span className="text-sm font-black text-slate-900 dark:text-slate-100 font-mono">
                  {contributorBadge.article_count}
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 border border-slate-100 dark:border-slate-750">
                <span className="text-[11px] text-slate-400 block">
                  獲得総いいね
                </span>
                <span className="text-sm font-black text-rose-600 font-mono">
                  {contributorBadge.total_likes}
                </span>
              </div>
            </div>
          )}

          <Link
            href={`/knowledge?author_id=${article.author_id}`}
            className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 text-center flex items-center justify-center gap-1 transition"
          >
            <span>この著者の記事をすべて見る</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
