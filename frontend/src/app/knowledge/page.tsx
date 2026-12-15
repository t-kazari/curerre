"use client";

import React from "react";
import Link from "next/link";
import {
  FileText,
  Code,
  Plus,
  Sparkles,
  Bookmark,
  ClipboardCheck,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  useKnowledgePage,
  ArticlesTab,
  SnippetsTab,
  BookmarksTab,
  SnippetCreateModal,
} from "@/features/knowledge";

export default function KnowledgePage() {
  const kp = useKnowledgePage();

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-[#0b0f17] pb-20 transition-colors">
      {/* ヒーローヘッダー */}
      <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 py-10 px-4 sm:px-6 lg:px-8 transition-colors">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  ナレッジプラットフォーム
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">Phase 4</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                社内ナレッジ ＆ テンプレートハブ
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                技術メモ、営業提案・商談事例、業務マニュアル、定型テンプレートやコードスニペットまで全社の知見を共有し、業務効率と学びを加速させます。
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {kp.canReviewDrafts && (
                <Link
                  href="/admin/reviews"
                  className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300/90 dark:border-amber-700 font-bold py-2.5 px-4 rounded-xl transition flex items-center gap-2 text-xs sm:text-sm"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>下書きレビュー・承認</span>
                </Link>
              )}
              {kp.activeTab === "articles" ? (
                <Link
                  href="/knowledge/articles/new"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl shadow-md hover:shadow-lg transition flex items-center gap-2 text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>新規記事を作成</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => kp.setIsSnippetModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl shadow-xs hover:shadow-md transition flex items-center gap-2 text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>スニペット・テンプレートを追加</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 mt-8 border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => kp.setActiveTab("articles")}
              className={`pb-3.5 px-4 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                kp.activeTab === "articles"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>記事 (Articles)</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                {kp.totalArticlesCount || kp.articles.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => kp.setActiveTab("snippets")}
              className={`pb-3.5 px-4 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                kp.activeTab === "snippets"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Code className="w-4 h-4" />
              <span>スニペット・定型テンプレート</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                {kp.totalSnippetsCount || kp.snippets.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => kp.setActiveTab("bookmarks")}
              className={`pb-3.5 px-4 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                kp.activeTab === "bookmarks"
                  ? "border-amber-500 text-amber-600"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${kp.activeTab === "bookmarks" ? "fill-amber-500" : ""}`}
              />
              <span>保存したナレッジ</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                  kp.activeTab === "bookmarks"
                    ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {kp.totalBookmarksCount}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {kp.activeTab === "articles" && (
          <ArticlesTab
            articles={kp.articles}
            articleSort={kp.articleSort}
            onChangeSort={kp.setArticleSort}
            articleQuery={kp.articleQuery}
            onChangeQuery={kp.setArticleQuery}
            onSearchSubmit={kp.loadArticles}
            popularTags={kp.popularTags}
            articleTagFilter={kp.articleTagFilter}
            onChangeTagFilter={kp.setArticleTagFilter}
            allSkills={kp.allSkills}
            articleSkillFilter={kp.articleSkillFilter}
            onChangeSkillFilter={kp.setArticleSkillFilter}
            loadingArticles={kp.loadingArticles}
            rankingArticles={kp.rankingArticles}
            loadingRanking={kp.loadingRanking}
            onToggleBookmark={kp.handleToggleBookmark}
          />
        )}

        {kp.activeTab === "snippets" && (
          <SnippetsTab
            snippets={kp.snippets}
            snippetLangFilter={kp.snippetLangFilter}
            onChangeLangFilter={kp.setSnippetLangFilter}
            snippetQuery={kp.snippetQuery}
            onChangeQuery={kp.setSnippetQuery}
            onSearchSubmit={kp.loadSnippets}
            loadingSnippets={kp.loadingSnippets}
            copiedSnippetId={kp.copiedSnippetId}
            canManageSnippet={kp.canManageSnippet}
            onOpenSnippetModal={() => kp.setIsSnippetModalOpen(true)}
            onToggleBookmark={kp.handleToggleBookmark}
            onCopyCode={kp.handleCopyCode}
            onRequestDelete={kp.requestDeleteSnippet}
          />
        )}

        {kp.activeTab === "bookmarks" && (
          <BookmarksTab
            bookmarks={kp.bookmarks}
            bookmarkFilter={kp.bookmarkFilter}
            onChangeFilter={kp.setBookmarkFilter}
            totalBookmarksCount={kp.totalBookmarksCount}
            loadingBookmarks={kp.loadingBookmarks}
            onToggleBookmark={kp.handleToggleBookmark}
            onNavigateTab={kp.setActiveTab}
          />
        )}
      </div>

      <SnippetCreateModal
        open={kp.isSnippetModalOpen}
        onClose={() => kp.setIsSnippetModalOpen(false)}
        title={kp.snipTitle}
        onChangeTitle={kp.setSnipTitle}
        filename={kp.snipFilename}
        onChangeFilename={kp.setSnipFilename}
        language={kp.snipLang}
        onChangeLanguage={kp.setSnipLang}
        description={kp.snipDesc}
        onChangeDescription={kp.setSnipDesc}
        code={kp.snipCode}
        onChangeCode={kp.setSnipCode}
        creating={kp.creatingSnippet}
        onSubmit={kp.handleCreateSnippet}
      />

      <ConfirmDialog
        open={kp.deleteTargetSnippetId !== null}
        onClose={() => kp.setDeleteTargetSnippetId(null)}
        onConfirm={kp.confirmDeleteSnippet}
        title="スニペット・テンプレートの削除"
        description="このスニペット・定型テンプレートを削除しますか？"
        confirmLabel="削除する"
        variant="danger"
        loading={kp.deletingSnippet}
      />
    </div>
  );
}
