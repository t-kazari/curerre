"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { createArticle, fetchSkillCategories, SkillCategory } from "@/lib/api";
import ArticleForm from "@/components/knowledge/ArticleForm";

export default function NewArticlePage() {
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSkillCategories()
      .then(setCategories)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async (data: {
    title: string;
    content: string;
    skill_id?: number;
    tags?: string[];
    is_published: boolean;
  }) => {
    if (!currentUser) throw new Error("ログインユーザーが必要です");
    const created = await createArticle(data, currentUser.id);
    return created.id;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17]">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">エディタを準備中...</p>
        </div>
      </div>
    );
  }

  return <ArticleForm categories={categories} onSubmit={handleCreate} />;
}
