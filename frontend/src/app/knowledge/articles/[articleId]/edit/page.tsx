"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useCurrentUser } from "@/context/UserContext";
import {
  fetchArticleDetail,
  updateArticle,
  fetchSkillCategories,
  SkillCategory,
  ArticleDetail,
} from "@/lib/api";
import ArticleForm from "@/components/knowledge/ArticleForm";
import { ArrowLeft, BookOpen } from "lucide-react";

export default function EditArticlePage() {
  const params = useParams();
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const articleId = Number(params.articleId);

  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchArticleDetail(articleId, currentUser?.id),
      fetchSkillCategories(),
    ])
      .then(([artData, catData]) => {
        setArticle(artData);
        setCategories(catData);
      })
      .catch((e) => {
        console.error(e);
        setError(e.message || "記事の取得に失敗しました");
      })
      .finally(() => setLoading(false));
  }, [articleId, currentUser?.id]);

  const handleUpdate = async (data: {
    title: string;
    content: string;
    skill_id?: number;
    tags?: string[];
    is_published: boolean;
  }) => {
    if (!currentUser) throw new Error("ログインユーザーが必要です");
    await updateArticle(articleId, data, currentUser.id);
    return articleId;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17]">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">記事データを読み込み中...</p>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17] p-4">
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-8 max-w-md w-full text-center border border-slate-200 dark:border-slate-800">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">記事が見つかりません</h2>
          <p className="text-xs text-slate-500 mb-6">{error || "アクセス権限がないか、削除された記事です。"}</p>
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

  // 権限チェック
  const canEdit =
    currentUser &&
    (currentUser.id === article.author_id ||
      currentUser.role === "manager" ||
      currentUser.role === "admin");

  if (!canEdit) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17] p-4">
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-8 max-w-md w-full text-center border border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold text-rose-600 mb-2">権限がありません</h2>
          <p className="text-xs text-slate-500 mb-6">
            この記事を編集できるのは作成者本人または管理者のみです。
          </p>
          <Link
            href={`/knowledge/articles/${article.id}`}
            className="inline-flex items-center gap-2 bg-slate-900 text-white px-5 py-2.5 rounded-xl text-xs font-bold hover:bg-black transition"
          >
            <ArrowLeft className="w-4 h-4" /> 記事に戻る
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ArticleForm
      initialData={{
        id: article.id,
        title: article.title,
        content: article.content,
        skill_id: article.skill_id,
        tags: article.tags || [],
        is_published: article.is_published,
      }}
      categories={categories}
      isEditing={true}
      onSubmit={handleUpdate}
    />
  );
}
