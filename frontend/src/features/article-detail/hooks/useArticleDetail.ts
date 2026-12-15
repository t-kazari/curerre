"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canEditResource, isManagerOrAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchArticleDetail,
  toggleArticleLike,
  deleteArticle,
  toggleBookmark,
  publishArticleApi,
  fetchKnowledgeContributorBadge,
  ArticleDetail,
  KnowledgeContributorBadge,
} from "@/lib/api";

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

export type ArticleConfirmAction = "publish" | "delete" | null;

export function useArticleDetail() {
  const params = useParams();
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();
  const articleId = Number(params.articleId);

  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [contributorBadge, setContributorBadge] =
    useState<KnowledgeContributorBadge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmAction, setConfirmAction] =
    useState<ArticleConfirmAction>(null);

  const isApprover = isManagerOrAdmin(currentUser);
  const currentUserId = currentUser?.id;

  const loadArticle = useCallback(async () => {
    if (!articleId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchArticleDetail(articleId, currentUserId);
      setArticle(data);
      if (data.author_id) {
        fetchKnowledgeContributorBadge(data.author_id)
          .then(setContributorBadge)
          .catch(() => null);
      }
    } catch (e: unknown) {
      console.error("Failed to load article detail", e);
      setError(getErrorMessage(e, "記事の取得に失敗しました"));
    } finally {
      setLoading(false);
    }
  }, [articleId, currentUserId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active && articleId) {
        void loadArticle();
      }
    });
    return () => {
      active = false;
    };
  }, [articleId, loadArticle]);

  const articleContent = article?.content;

  // 目次アイテムの自動抽出
  const tocItems = useMemo<TocItem[]>(() => {
    if (!articleContent) return [];
    const lines = articleContent.split("\n");
    const items: TocItem[] = [];
    let inCode = false;
    let headingIndex = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith("```")) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;

      if (trimmed.startsWith("### ")) {
        items.push({
          id: `heading-${headingIndex++}`,
          text: trimmed.replace(/^###\s+/, ""),
          level: 3,
        });
      } else if (trimmed.startsWith("## ")) {
        items.push({
          id: `heading-${headingIndex++}`,
          text: trimmed.replace(/^##\s+/, ""),
          level: 2,
        });
      } else if (trimmed.startsWith("# ")) {
        items.push({
          id: `heading-${headingIndex++}`,
          text: trimmed.replace(/^#\s+/, ""),
          level: 1,
        });
      }
    }
    return items;
  }, [articleContent]);

  const executePublishArticle = async () => {
    if (!currentUser || !article || publishing) return;
    setPublishing(true);
    try {
      await publishArticleApi(article.id, true, currentUser.id);
      setArticle((prev) => (prev ? { ...prev, is_published: true } : prev));
      showToast(
        isApprover
          ? "記事を承認して社内公開しました"
          : "記事を社内公開しました",
        "success"
      );
      setConfirmAction(null);
    } catch (e: unknown) {
      showToast(getErrorMessage(e, "記事の公開に失敗しました"), "error");
    } finally {
      setPublishing(false);
    }
  };

  const executeDeleteArticle = async () => {
    if (!currentUser || !article || deleting) return;
    setDeleting(true);
    try {
      await deleteArticle(article.id, currentUser.id);
      showToast("記事を削除しました", "success");
      setConfirmAction(null);
      router.push("/knowledge");
    } catch (e: unknown) {
      showToast(getErrorMessage(e, "記事の削除に失敗しました"), "error");
    } finally {
      setDeleting(false);
    }
  };

  // いいねトグル
  const handleLike = async () => {
    if (!currentUser || !article) return;
    setLikeAnimating(true);
    setTimeout(() => setLikeAnimating(false), 600);

    const prevHasLiked = article.has_liked;
    const prevLikesCount = article.likes_count;

    // 楽観的更新
    setArticle((prev) =>
      prev
        ? {
            ...prev,
            has_liked: !prevHasLiked,
            likes_count: prevHasLiked ? prevLikesCount - 1 : prevLikesCount + 1,
          }
        : prev
    );

    try {
      const res = await toggleArticleLike(article.id, currentUser.id);
      setArticle((prev) =>
        prev
          ? {
              ...prev,
              has_liked: res.has_liked,
              likes_count: res.likes_count,
            }
          : prev
      );
      if (res.has_liked) {
        showToast("LGTM! 高く評価しました", "success");
      }
    } catch (e: unknown) {
      console.error(e);
      // ロールバック
      setArticle((prev) =>
        prev
          ? {
              ...prev,
              has_liked: prevHasLiked,
              likes_count: prevLikesCount,
            }
          : prev
      );
    }
  };

  // ブックマーク
  const handleBookmark = async () => {
    if (!currentUser || !article) {
      showToast("ブックマークするにはログインしてください", "info");
      return;
    }
    const prevHasBookmarked = article.has_bookmarked;
    setArticle((prev) =>
      prev ? { ...prev, has_bookmarked: !prevHasBookmarked } : prev
    );

    try {
      const res = await toggleBookmark("article", article.id, currentUser.id);
      setArticle((prev) =>
        prev ? { ...prev, has_bookmarked: res.has_bookmarked } : prev
      );
      if (res.has_bookmarked) {
        showToast("ブックマークに保存しました", "success");
      } else {
        showToast("ブックマークを解除しました", "info");
      }
    } catch (e: unknown) {
      console.error(e);
      setArticle((prev) =>
        prev ? { ...prev, has_bookmarked: prevHasBookmarked } : prev
      );
      showToast("操作に失敗しました", "error");
    }
  };

  const handleCodeCopied = () => {
    showToast("コードをクリップボードにコピーしました", "success");
  };

  const isAuthorOrManager = Boolean(
    currentUser &&
      article &&
      canEditResource(currentUser, article.author_id)
  );

  return {
    article,
    contributorBadge,
    loading,
    error,
    likeAnimating,
    activeHeadingId,
    setActiveHeadingId,
    publishing,
    deleting,
    confirmAction,
    setConfirmAction,
    tocItems,
    isAuthorOrManager,
    isApprover,
    handleLike,
    handleBookmark,
    handleCodeCopied,
    executePublishArticle,
    executeDeleteArticle,
  };
}
