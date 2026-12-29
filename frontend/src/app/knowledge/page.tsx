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
import { Tabs, type TabItem } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  useKnowledgePage,
  type KnowledgeTabKey,
  ArticlesTab,
  SnippetsTab,
  BookmarksTab,
  SnippetCreateModal,
} from "@/features/knowledge";

export default function KnowledgePage() {
  const kp = useKnowledgePage();

  const knowledgeTabs: TabItem<KnowledgeTabKey>[] = [
    {
      id: "articles",
      label: "記事 (Articles)",
      icon: <FileText className="w-4 h-4" />,
      count:
        kp.loadingArticles && kp.totalArticlesCount === 0 && kp.articles.length === 0
          ? undefined
          : kp.totalArticlesCount || kp.articles.length,
    },
    {
      id: "snippets",
      label: "スニペット・定型テンプレート",
      icon: <Code className="w-4 h-4" />,
      count:
        kp.loadingSnippets && kp.totalSnippetsCount === 0 && kp.snippets.length === 0
          ? undefined
          : kp.totalSnippetsCount || kp.snippets.length,
    },
    {
      id: "bookmarks",
      label: "保存したナレッジ",
      icon: (
        <Bookmark
          className={`w-4 h-4 ${
            kp.activeTab === "bookmarks" ? "fill-amber-500 text-amber-500" : ""
          }`}
        />
      ),
      count:
        kp.loadingBookmarks && kp.totalBookmarksCount === 0
          ? undefined
          : kp.totalBookmarksCount,
    },
  ];

  return (
    <div className="space-y-6 pb-12 transition-colors">
      {/* ヒーローヘッダー */}
      <div className="bg-white dark:bg-[#0e131f] border border-slate-200/80 dark:border-slate-800 py-5 px-5 rounded-2xl shadow-2xs transition-colors">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                ナレッジプラットフォーム
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              社内ナレッジ ＆ テンプレートハブ
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              技術メモ、営業提案・商談事例、業務マニュアル、定型テンプレートやコードスニペットまで全社の知見を共有し、業務効率と学びを加速させます。
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {kp.canReviewDrafts && (
              <Link
                href="/admin/reviews"
                className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300/90 dark:border-amber-700 font-bold py-2 px-3.5 rounded-xl transition flex items-center gap-1.5 text-xs sm:text-sm"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>下書きレビュー・承認</span>
              </Link>
            )}
            {kp.activeTab === "articles" ? (
              <Link
                href="/knowledge/articles/new"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl shadow-md hover:shadow-lg transition flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>新規記事を作成</span>
              </Link>
            ) : kp.activeTab === "bookmarks" ? (
              <>
                <Link
                  href="/knowledge/articles/new"
                  className="bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold py-2 px-3.5 rounded-xl transition flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>新規記事を作成</span>
                </Link>
                <button
                  type="button"
                  onClick={() => kp.setIsSnippetModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl shadow-xs hover:shadow-md transition flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>テンプレートを追加</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => kp.setIsSnippetModalOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl shadow-xs hover:shadow-md transition flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>スニペット・テンプレートを追加</span>
              </button>
            )}
          </div>
        </div>

        <Tabs
          variant="underline"
          items={knowledgeTabs}
          value={kp.activeTab}
          onChange={kp.setActiveTab}
          className="mt-5"
        />
      </div>

      <div>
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
            error={kp.articlesError}
            onRetry={kp.loadArticles}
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
            error={kp.snippetsError}
            onRetry={kp.loadSnippets}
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
            error={kp.bookmarksError}
            onRetry={kp.loadBookmarks}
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
