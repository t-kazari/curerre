"use client";

import React from "react";
import Link from "next/link";
import {
  Heart,
  Eye,
  Tag,
  Calendar,
  Bookmark,
  ListTree,
  Award,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/shared/MarkdownRenderer";
import type { ArticleDetail, KnowledgeContributorBadge } from "@/lib/api";
import type { TocItem } from "../hooks/useArticleDetail";

interface ArticleMainContentProps {
  article: ArticleDetail;
  contributorBadge: KnowledgeContributorBadge | null;
  tocItems: TocItem[];
  likeAnimating: boolean;
  onLike: () => void;
  onBookmark: () => void;
  onCodeCopied: () => void;
}

export function ArticleMainContent({
  article,
  contributorBadge,
  tocItems,
  likeAnimating,
  onLike,
  onBookmark,
  onCodeCopied,
}: ArticleMainContentProps) {
  const formattedDate = new Date(article.created_at).toLocaleDateString(
    "ja-JP",
    {
      year: "numeric",
      month: "long",
      day: "numeric",
    }
  );

  return (
    <article className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 sm:p-10 md:p-12">
      {/* ヘッダーメタ情報（スキル ＆ 複数タグ ＆ 公開状態） */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {article.skill_name ? (
          <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold px-3 py-1 rounded-lg flex items-center gap-1">
            <Tag className="w-3 h-3" />
            {article.skill_name}
          </span>
        ) : (
          <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700 text-xs font-medium px-3 py-1 rounded-lg">
            General
          </span>
        )}

        {/* 複数タグピル */}
        {article.tags && article.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {article.tags.map((tag) => (
              <Link
                key={tag}
                href={`/knowledge?tag=${encodeURIComponent(tag)}`}
                className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950 dark:hover:text-indigo-300 border border-slate-200/60 dark:border-slate-700 transition"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}

        {!article.is_published && (
          <span className="bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-xs font-bold px-3 py-1 rounded-full">
            下書き（非公開）
          </span>
        )}
      </div>

      {/* タイトル */}
      <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight leading-snug mb-6">
        {article.title}
      </h1>

      {/* 著者情報 ＆ 日時 ＆ リアクションカウンタ */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 border-y border-slate-100 dark:border-slate-800 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shadow-xs">
            {article.author_name.slice(0, 1)}
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {article.author_name}
            </p>
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" /> {formattedDate}
              </span>
            </p>
          </div>
        </div>

        {/* 統計バッジ */}
        <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
          <span className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
            <Eye className="w-3.5 h-3.5 text-slate-400" />
            <span>{article.views_count} 閲覧</span>
          </span>

          <button
            type="button"
            onClick={onBookmark}
            title={
              article.has_bookmarked ? "ブックマーク解除" : "ブックマーク保存"
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition cursor-pointer ${
              article.has_bookmarked
                ? "bg-amber-50 border-amber-300 text-amber-600 font-bold shadow-xs"
                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-300 hover:text-amber-600"
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${
                article.has_bookmarked
                  ? "fill-amber-500 text-amber-500"
                  : "text-slate-400"
              }`}
            />
            <span>{article.has_bookmarked ? "保存済み" : "保存"}</span>
          </button>

          <button
            type="button"
            onClick={onLike}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition cursor-pointer ${
              article.has_liked
                ? "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-bold"
                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300"
            } ${likeAnimating ? "scale-110" : ""}`}
          >
            <Heart
              className={`w-4 h-4 transition-transform ${
                article.has_liked
                  ? "fill-rose-500 text-rose-500"
                  : "text-slate-400"
              }`}
            />
            <span>{article.likes_count}</span>
          </button>
        </div>
      </div>

      {/* モバイル向け目次表示（画面が小さい場合のみ） */}
      {tocItems.length > 0 && (
        <div className="block lg:hidden mb-8 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <ListTree className="w-4 h-4 text-indigo-500" />
            <span>目次</span>
          </div>
          <ul className="space-y-1.5 text-xs">
            {tocItems.map((item) => (
              <li
                key={item.id}
                style={{
                  paddingLeft: `${Math.max(0, item.level - 2) * 12}px`,
                }}
              >
                <a
                  href={`#${item.id}`}
                  className="text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition block truncate"
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 本文 */}
      <MarkdownRenderer
        content={article.content}
        variant="article"
        enableHeadingIds
        showCodeCopyHeader
        onCodeCopied={onCodeCopied}
        className="prose prose-slate dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 leading-relaxed font-sans"
      />

      {/* 記事下部のアクションエリア */}
      <div className="mt-14 pt-8 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center text-center">
        <p className="text-xs text-slate-500 mb-3">
          この記事が役に立ったら「LGTM（いいね）」や「保存」をしましょう！
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLike}
            className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-sm shadow-md hover:shadow-lg transition-all transform active:scale-95 cursor-pointer ${
              article.has_liked
                ? "bg-gradient-to-r from-rose-500 to-pink-500 text-white ring-4 ring-rose-100 dark:ring-rose-950"
                : "bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-rose-400 hover:text-rose-600"
            }`}
          >
            <Heart
              className={`w-5 h-5 ${article.has_liked ? "fill-white" : ""}`}
            />
            <span>
              {article.has_liked ? "いいね済み (LGTM)" : "いいね！(LGTM)"}
            </span>
            <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-black/10">
              {article.likes_count}
            </span>
          </button>

          <button
            type="button"
            onClick={onBookmark}
            className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm border-2 transition-all transform active:scale-95 cursor-pointer ${
              article.has_bookmarked
                ? "bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-800 dark:text-amber-200 shadow-md ring-4 ring-amber-100 dark:ring-amber-950"
                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400 hover:text-amber-600 shadow-xs"
            }`}
          >
            <Bookmark
              className={`w-5 h-5 ${
                article.has_bookmarked
                  ? "fill-amber-500 text-amber-500"
                  : "text-slate-400"
              }`}
            />
            <span>
              {article.has_bookmarked
                ? "ブックマーク保存中"
                : "ブックマークに保存"}
            </span>
          </button>
        </div>
      </div>

      {/* 執筆者カード */}
      <div className="mt-12 bg-slate-50/80 dark:bg-slate-900/60 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-black text-lg flex items-center justify-center shadow-xs shrink-0">
            {article.author_name.slice(0, 1)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
                執筆者
              </p>
              {contributorBadge && contributorBadge.tier !== "none" && (
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                    contributorBadge.tier === "evangelist"
                      ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                      : contributorBadge.tier === "specialist"
                      ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300"
                      : "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  <Award className="w-3 h-3" />
                  <span>{contributorBadge.label}</span>
                </span>
              )}
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {article.author_name}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              現場での知見・Tipsをシェアしています
            </p>
          </div>
        </div>

        <Link
          href={`/knowledge?author_id=${article.author_id}`}
          className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 shrink-0"
        >
          この著者の記事一覧 →
        </Link>
      </div>
    </article>
  );
}
