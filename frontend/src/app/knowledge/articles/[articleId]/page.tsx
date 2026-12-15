"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  useArticleDetail,
  ArticleTopBar,
  ArticleMainContent,
  ArticleSidebar,
} from "@/features/article-detail";

export default function ArticleDetailPage() {
  const vm = useArticleDetail();

  if (vm.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17]">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">
            記事を読み込み中...
          </p>
        </div>
      </div>
    );
  }

  if (vm.error || !vm.article) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17] p-4">
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-8 max-w-md w-full text-center border border-slate-200 dark:border-slate-800 shadow-sm">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">
            記事が見つかりません
          </h2>
          <p className="text-xs text-slate-500 mb-6">
            {vm.error || "削除されたか、非公開の記事です。"}
          </p>
          <Link
            href="/knowledge"
            className="inline-flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold hover:bg-indigo-700 transition"
          >
            <ArrowLeft className="w-4 h-4" /> ナレッジ一覧に戻る
          </Link>
        </div>
      </div>
    );
  }

  const { article } = vm;

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#0b0f17] pb-24">
      <ArticleTopBar
        article={article}
        isAuthorOrManager={vm.isAuthorOrManager}
        isApprover={vm.isApprover}
        publishing={vm.publishing}
        onRequestPublish={() => vm.setConfirmAction("publish")}
        onRequestDelete={() => vm.setConfirmAction("delete")}
      />

      {/* 下書きレビュー中（非公開）バナー */}
      {!article.is_published && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
          <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <div className="font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200 text-[10px]">
                  下書き（非公開）
                </span>
                <span>
                  この記事は下書きレビュー中です（一般社員にはまだ表示されません）
                </span>
              </div>
              <p className="text-amber-800 dark:text-amber-300">
                内容および社外秘・顧客固有名詞の有無をご確認のうえ、問題なければ公開してください。
              </p>
            </div>
            {vm.isAuthorOrManager && (
              <button
                type="button"
                onClick={() => vm.setConfirmAction("publish")}
                disabled={vm.publishing}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {vm.publishing
                    ? "公開中..."
                    : vm.isApprover
                    ? "承認して公開する"
                    : "公開する"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2カラムレイアウト（メイン記事 ＆ サイドバー） */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <ArticleMainContent
          article={article}
          contributorBadge={vm.contributorBadge}
          tocItems={vm.tocItems}
          likeAnimating={vm.likeAnimating}
          onLike={() => void vm.handleLike()}
          onBookmark={() => void vm.handleBookmark()}
          onCodeCopied={vm.handleCodeCopied}
        />

        <ArticleSidebar
          article={article}
          contributorBadge={vm.contributorBadge}
          tocItems={vm.tocItems}
          activeHeadingId={vm.activeHeadingId}
          onSelectHeading={vm.setActiveHeadingId}
        />
      </div>

      <ConfirmDialog
        open={vm.confirmAction === "publish"}
        onClose={() => vm.setConfirmAction(null)}
        onConfirm={vm.executePublishArticle}
        title={vm.isApprover ? "記事の承認・社内公開" : "記事の社内公開"}
        description={
          vm.isApprover
            ? `下書き記事「${article.title}」を承認して社内公開しますか？※社外秘情報や顧客固有名詞が含まれていないかご確認ください。`
            : `下書き記事「${article.title}」を社内公開しますか？`
        }
        confirmLabel={vm.isApprover ? "承認して公開する" : "公開する"}
        variant="primary"
        loading={vm.publishing}
      />

      <ConfirmDialog
        open={vm.confirmAction === "delete"}
        onClose={() => vm.setConfirmAction(null)}
        onConfirm={vm.executeDeleteArticle}
        title="記事の削除"
        description={`記事「${article.title}」を削除してもよろしいですか？この操作は元に戻せません。`}
        confirmLabel="削除する"
        variant="danger"
        loading={vm.deleting}
      />
    </div>
  );
}
