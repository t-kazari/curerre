import React from "react";
import Link from "next/link";
import {
  Search,
  Heart,
  Eye,
  Tag,
  BookOpen,
  Plus,
  Bookmark,
  X,
  Trophy,
  Flame,
  Hash,
} from "lucide-react";
import type {
  ArticleSummary,
  KnowledgeRankingItem,
  KnowledgeTagSummary,
  Skill,
} from "@/lib/api";
import type { ArticleSortKey } from "../hooks/useKnowledgePage";
import { ErrorState } from "@/components/ui";

export interface ArticlesTabProps {
  articles: ArticleSummary[];
  articleSort: ArticleSortKey;
  onChangeSort: (sort: ArticleSortKey) => void;
  articleQuery: string;
  onChangeQuery: (query: string) => void;
  onSearchSubmit: () => void;
  popularTags: KnowledgeTagSummary[];
  articleTagFilter: string | null;
  onChangeTagFilter: (tag: string | null) => void;
  allSkills: Skill[];
  articleSkillFilter: number | undefined;
  onChangeSkillFilter: (skillId: number | undefined) => void;
  loadingArticles: boolean;
  error?: string | null;
  onRetry?: () => void;
  rankingArticles: KnowledgeRankingItem[];
  loadingRanking: boolean;
  onToggleBookmark: (
    targetType: "article" | "snippet",
    targetId: number,
    e?: React.MouseEvent
  ) => void;
}

function cleanExcerpt(excerpt: string | null | undefined): string {
  if (!excerpt) return "";
  const nonEmpty = excerpt
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const withoutLeadingHeading =
    nonEmpty.length > 1 && /^#{1,6}\s+/.test(nonEmpty[0])
      ? nonEmpty.slice(1)
      : nonEmpty;
  return withoutLeadingHeading
    .map((line) => line.replace(/^#{1,6}\s+/, "").trim())
    .filter((line) => line.length > 0)
    .join(" ");
}

export function ArticlesTab({
  articles,
  articleSort,
  onChangeSort,
  articleQuery,
  onChangeQuery,
  onSearchSubmit,
  popularTags,
  articleTagFilter,
  onChangeTagFilter,
  allSkills,
  articleSkillFilter,
  onChangeSkillFilter,
  loadingArticles,
  error,
  onRetry,
  rankingArticles,
  loadingRanking,
  onToggleBookmark,
}: ArticlesTabProps) {
  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => onChangeSort("latest")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              articleSort === "latest"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            新着順
          </button>
          <button
            type="button"
            onClick={() => onChangeSort("popular")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              articleSort === "popular"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            人気順 (いいね)
          </button>
          <button
            type="button"
            onClick={() => onChangeSort("my")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              articleSort === "my"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            自分が書いた記事
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="relative flex-1 max-w-md"
        >
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="記事のタイトルや本文を検索..."
            value={articleQuery}
            onChange={(e) => onChangeQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50 dark:bg-slate-900/60 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900"
          />
        </form>
      </div>

      {popularTags.length > 0 && (
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Hash className="w-3.5 h-3.5 text-indigo-500" />
              <span>人気タグ・トピック</span>
            </div>
            {articleTagFilter && (
              <button
                type="button"
                onClick={() => onChangeTagFilter(null)}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
              >
                <span>タグ解除 (#{articleTagFilter})</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {popularTags.map((pt) => {
              const isSelected = articleTagFilter === pt.tag;
              return (
                <button
                  key={pt.tag}
                  type="button"
                  onClick={() => onChangeTagFilter(isSelected ? null : pt.tag)}
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                    isSelected
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700/60"
                  }`}
                >
                  <Hash className="w-3 h-3 text-slate-400" />
                  <span>{pt.tag}</span>
                  <span
                    className={`text-[10px] ml-0.5 px-1.5 py-0.2 rounded-full ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-slate-200/60 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {pt.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400 font-semibold shrink-0 flex items-center gap-1 mr-1">
          <Tag className="w-3.5 h-3.5" /> スキル・分野:
        </span>
        <button
          type="button"
          onClick={() => onChangeSkillFilter(undefined)}
          className={`px-3 py-1 rounded-full shrink-0 font-medium transition cursor-pointer ${
            articleSkillFilter === undefined
              ? "bg-indigo-600 text-white shadow-xs"
              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
          }`}
        >
          すべて
        </button>
        {allSkills.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onChangeSkillFilter(s.id)}
            className={`px-3 py-1 rounded-full shrink-0 font-medium transition cursor-pointer ${
              articleSkillFilter === s.id
                ? "bg-indigo-600 text-white"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 xl:col-span-8">
          {loadingArticles ? (
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
              記事を読み込み中...
            </div>
          ) : error ? (
            <ErrorState
              title="記事の読み込みに失敗しました"
              description={error}
              onRetry={onRetry}
            />
          ) : articles.length === 0 ? (
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
                記事が見つかりませんでした
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                最初の知見を記事として投稿してみませんか？
              </p>
              <Link
                href="/knowledge/articles/new"
                className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition"
              >
                <Plus className="w-4 h-4" /> 新規記事を作成
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {articles.map((article) => (
                <Link
                  key={article.id}
                  href={`/knowledge/articles/${article.id}`}
                  className="bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5">
                        {article.skill_name ? (
                          <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-[11px] font-bold px-2 py-0.5 rounded-lg">
                            {article.skill_name}
                          </span>
                        ) : (
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700 text-[11px] font-medium px-2 py-0.5 rounded-lg">
                            General
                          </span>
                        )}
                        {!article.is_published && (
                          <span className="bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-xs font-bold px-2 py-0.5 rounded-full">
                            下書き
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => onToggleBookmark("article", article.id, e)}
                        title={article.has_bookmarked ? "ブックマークを解除" : "ブックマークに保存"}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          article.has_bookmarked
                            ? "bg-amber-50 text-amber-500 hover:bg-amber-100"
                            : "text-slate-400 hover:text-amber-500 hover:bg-slate-100"
                        }`}
                      >
                        <Bookmark
                          className={`w-4 h-4 ${article.has_bookmarked ? "fill-amber-500" : ""}`}
                        />
                      </button>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2 mb-2 leading-snug">
                      {article.title}
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed mb-3">
                      {cleanExcerpt(article.excerpt)}
                    </p>

                    {article.tags && article.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mb-4">
                        {article.tags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onChangeTagFilter(articleTagFilter === t ? null : t);
                            }}
                            className={`text-[11px] px-2 py-0.5 rounded-md font-medium transition cursor-pointer ${
                              articleTagFilter === t
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700/60"
                            }`}
                          >
                            #{t}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center">
                        {article.author_name.slice(0, 1)}
                      </div>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {article.author_name}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-slate-400">
                      <span className="flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> {article.views_count}
                      </span>
                      <span
                        className={`flex items-center gap-1 ${
                          article.has_liked ? "text-rose-500 font-bold" : ""
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${article.has_liked ? "fill-rose-500" : ""}`}
                        />
                        {article.likes_count}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 xl:col-span-4 space-y-6">
          <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 rounded-lg">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    社内人気記事 TOP 5
                  </h3>
                  <p className="text-[11px] text-slate-400">いいね・閲覧数から算出</p>
                </div>
              </div>
              <Trophy className="w-4 h-4 text-amber-500" />
            </div>

            {loadingRanking ? (
              <div className="text-center py-6 text-xs text-slate-400">
                ランキングを集計中...
              </div>
            ) : rankingArticles.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400">
                記事がまだありません
              </div>
            ) : (
              <div className="space-y-3">
                {rankingArticles.map((rankItem, index) => {
                  const rankNumber = index + 1;
                  let badgeBg =
                    "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400";
                  if (rankNumber === 1) {
                    badgeBg = "bg-amber-400 text-amber-950 font-extrabold shadow-xs";
                  } else if (rankNumber === 2) {
                    badgeBg =
                      "bg-slate-300 dark:bg-slate-400 text-slate-900 font-extrabold shadow-xs";
                  } else if (rankNumber === 3) {
                    badgeBg = "bg-amber-700 text-amber-100 font-extrabold shadow-xs";
                  }

                  return (
                    <Link
                      key={rankItem.id}
                      href={`/knowledge/articles/${rankItem.id}`}
                      className="group flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition cursor-pointer"
                    >
                      <span
                        className={`shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-xs font-mono ${badgeBg}`}
                      >
                        {rankNumber}
                      </span>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 line-clamp-2 leading-snug transition-colors">
                          {rankItem.title}
                        </h4>
                        <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                          <span>{rankItem.author_name}</span>
                          <span className="flex items-center gap-1 text-rose-500 font-medium">
                            <Heart className="w-3 h-3 fill-rose-500" />{" "}
                            {rankItem.likes_count}
                          </span>
                          <span className="flex items-center gap-1">
                            <Eye className="w-3 h-3" /> {rankItem.views_count}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
