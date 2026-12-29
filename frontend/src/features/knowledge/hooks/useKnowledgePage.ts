"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canApproveDrafts, canEditResource } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  readUrlQueryParam,
  updateUrlQueryParams,
} from "@/hooks/useUrlQueryState";
import {
  fetchArticles,
  fetchCodeSnippets,
  createCodeSnippet,
  deleteCodeSnippet,
  fetchSkillCategories,
  fetchBookmarks,
  toggleBookmark,
  fetchKnowledgeRanking,
  fetchKnowledgeTags,
  ArticleSummary,
  CodeSnippet,
  SkillCategory,
  BookmarkItem,
  KnowledgeRankingItem,
  KnowledgeTagSummary,
} from "@/lib/api";

export type KnowledgeTabKey = "articles" | "snippets" | "bookmarks";
export type ArticleSortKey = "latest" | "popular" | "my";
export type BookmarkFilterKey = "all" | "article" | "snippet";

function isValidKnowledgeTab(value: string | null): value is KnowledgeTabKey {
  return value === "articles" || value === "snippets" || value === "bookmarks";
}

function isValidArticleSort(value: string | null): value is ArticleSortKey {
  return value === "latest" || value === "popular" || value === "my";
}

export function useKnowledgePage() {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [activeTab, setActiveTabState] = useState<KnowledgeTabKey>(() => {
    if (readUrlQueryParam("tag")) return "articles";
    const tabParam = readUrlQueryParam("tab");
    return isValidKnowledgeTab(tabParam) ? tabParam : "articles";
  });

  // 記事用ステート
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [articleSort, setArticleSortState] = useState<ArticleSortKey>(() => {
    const sortParam = readUrlQueryParam("sort");
    return isValidArticleSort(sortParam) ? sortParam : "latest";
  });
  const [articleSkillFilter, setArticleSkillFilter] = useState<number | undefined>(
    undefined
  );
  const [articleTagFilter, setArticleTagFilterState] = useState<string | null>(
    () => readUrlQueryParam("tag") || null
  );
  const [articleQuery, setArticleQuery] = useState("");
  const [loadingArticles, setLoadingArticles] = useState(true);
  const [articlesError, setArticlesError] = useState<string | null>(null);

  // 人気ランキング ＆ タグ集計
  const [rankingArticles, setRankingArticles] = useState<KnowledgeRankingItem[]>([]);
  const [popularTags, setPopularTags] = useState<KnowledgeTagSummary[]>([]);
  const [loadingRanking, setLoadingRanking] = useState(true);

  // スニペット用ステート
  const [snippets, setSnippets] = useState<CodeSnippet[]>([]);
  const [snippetLangFilter, setSnippetLangFilterState] = useState<string>(
    () => readUrlQueryParam("lang") || "all"
  );
  const [snippetQuery, setSnippetQuery] = useState("");
  const [loadingSnippets, setLoadingSnippets] = useState(true);
  const [snippetsError, setSnippetsError] = useState<string | null>(null);

  // ブックマーク用ステート
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [bookmarkFilter, setBookmarkFilter] = useState<BookmarkFilterKey>("all");
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);
  const [bookmarksError, setBookmarksError] = useState<string | null>(null);
  const [totalBookmarksCount, setTotalBookmarksCount] = useState<number>(0);

  // スキルマスタ
  const [categories, setCategories] = useState<SkillCategory[]>([]);

  // コピー状態
  const [copiedSnippetId, setCopiedSnippetId] = useState<number | null>(null);

  // スニペット新規追加モーダル
  const [isSnippetModalOpen, setIsSnippetModalOpen] = useState(false);
  const [snipTitle, setSnipTitle] = useState("");
  const [snipDesc, setSnipDesc] = useState("");
  const [snipFilename, setSnipFilename] = useState("");
  const [snipLang, setSnipLang] = useState("typescript");
  const [snipCode, setSnipCode] = useState("");
  const [creatingSnippet, setCreatingSnippet] = useState(false);

  // スニペット削除確認モーダル
  const [deleteTargetSnippetId, setDeleteTargetSnippetId] = useState<number | null>(null);
  const [deletingSnippet, setDeletingSnippet] = useState(false);

  // 総件数ステート（タブバッジ用）
  const [totalArticlesCount, setTotalArticlesCount] = useState<number>(0);
  const [totalSnippetsCount, setTotalSnippetsCount] = useState<number>(0);

  // URLクエリ同期付きセッター
  const setActiveTab = useCallback((next: KnowledgeTabKey) => {
    setActiveTabState(next);
    updateUrlQueryParams({ tab: next === "articles" ? null : next });
  }, []);

  const setArticleSort = useCallback((next: ArticleSortKey) => {
    setArticleSortState(next);
    updateUrlQueryParams({ sort: next === "latest" ? null : next });
  }, []);

  const setArticleTagFilter = useCallback((next: string | null) => {
    setArticleTagFilterState(next);
    updateUrlQueryParams({ tag: next || null });
  }, []);

  const setSnippetLangFilter = useCallback((next: string) => {
    setSnippetLangFilterState(next);
    updateUrlQueryParams({ lang: next === "all" ? null : next });
  }, []);

  const loadArticles = useCallback(async () => {
    await Promise.resolve();
    setLoadingArticles(true);
    setArticlesError(null);
    try {
      const data = await fetchArticles({
        viewerId: currentUser?.id,
        skillId: articleSkillFilter,
        tag: articleTagFilter || undefined,
        query: articleQuery.trim() || undefined,
        sortBy: articleSort,
      });
      setArticles(data);
      const isDefaultFilter =
        !articleSkillFilter &&
        !articleTagFilter &&
        !articleQuery.trim() &&
        articleSort === "latest";
      setTotalArticlesCount((prev) =>
        isDefaultFilter || prev === 0 ? data.length : prev
      );
    } catch (e) {
      console.error("Failed to load articles", e);
      setArticlesError(getErrorMessage(e, "記事一覧の取得に失敗しました"));
    } finally {
      setLoadingArticles(false);
    }
  }, [currentUser, articleSkillFilter, articleTagFilter, articleQuery, articleSort]);

  const loadRankingAndTags = useCallback(async () => {
    await Promise.resolve();
    setLoadingRanking(true);
    try {
      const [rankingData, tagsData] = await Promise.all([
        fetchKnowledgeRanking(5),
        fetchKnowledgeTags(15),
      ]);
      setRankingArticles(rankingData);
      setPopularTags(tagsData);
    } catch (e) {
      console.error("Failed to load ranking and tags", e);
    } finally {
      setLoadingRanking(false);
    }
  }, []);

  const loadSnippets = useCallback(async () => {
    await Promise.resolve();
    setLoadingSnippets(true);
    setSnippetsError(null);
    try {
      const data = await fetchCodeSnippets({
        viewerId: currentUser?.id,
        language: snippetLangFilter === "all" ? undefined : snippetLangFilter,
        query: snippetQuery.trim() || undefined,
      });
      setSnippets(data);
      const isDefaultFilter = snippetLangFilter === "all" && !snippetQuery.trim();
      setTotalSnippetsCount((prev) =>
        isDefaultFilter || prev === 0 ? data.length : prev
      );
    } catch (e) {
      console.error("Failed to load snippets", e);
      setSnippetsError(getErrorMessage(e, "スニペット・テンプレートの取得に失敗しました"));
    } finally {
      setLoadingSnippets(false);
    }
  }, [currentUser, snippetLangFilter, snippetQuery]);

  const loadBookmarks = useCallback(async () => {
    if (!currentUser) return;
    await Promise.resolve();
    setLoadingBookmarks(true);
    setBookmarksError(null);
    try {
      const data = await fetchBookmarks(
        currentUser.id,
        bookmarkFilter === "all" ? undefined : bookmarkFilter
      );
      setBookmarks(data.bookmarks);
      if (bookmarkFilter === "all") {
        setTotalBookmarksCount(data.total_count);
      }
    } catch (e) {
      console.error("Failed to load bookmarks", e);
      setBookmarksError(getErrorMessage(e, "ブックマーク一覧の取得に失敗しました"));
    } finally {
      setLoadingBookmarks(false);
    }
  }, [currentUser, bookmarkFilter]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await fetchSkillCategories();
      setCategories(data);
    } catch (e) {
      console.error("Failed to load categories", e);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      void loadCategories();
      void loadRankingAndTags();
    });
    return () => {
      active = false;
    };
  }, [loadCategories, loadRankingAndTags]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadArticles();
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, articleSort, articleSkillFilter, articleTagFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadSnippets();
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, snippetLangFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadBookmarks();
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, bookmarkFilter, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleBookmark = async (
    targetType: "article" | "snippet",
    targetId: number,
    e?: React.MouseEvent
  ) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!currentUser) {
      showToast("ブックマークするにはログインしてください", "info");
      return;
    }

    if (targetType === "article") {
      setArticles((prev) =>
        prev.map((a) =>
          a.id === targetId ? { ...a, has_bookmarked: !a.has_bookmarked } : a
        )
      );
    } else {
      setSnippets((prev) =>
        prev.map((s) =>
          s.id === targetId ? { ...s, has_bookmarked: !s.has_bookmarked } : s
        )
      );
    }

    try {
      const res = await toggleBookmark(targetType, targetId, currentUser.id);
      if (res.has_bookmarked) {
        showToast("ブックマークに保存しました", "success");
        setTotalBookmarksCount((prev) => prev + 1);
      } else {
        showToast("ブックマークを解除しました", "info");
        setTotalBookmarksCount((prev) => Math.max(0, prev - 1));
        setBookmarks((prev) =>
          prev.filter(
            (b) => !(b.target_type === targetType && b.target_id === targetId)
          )
        );
      }
      void loadBookmarks();
    } catch (err: unknown) {
      console.error("Failed to toggle bookmark", err);
      showToast(getErrorMessage(err, "操作に失敗しました"), "error");
      if (targetType === "article") {
        setArticles((prev) =>
          prev.map((a) =>
            a.id === targetId ? { ...a, has_bookmarked: !a.has_bookmarked } : a
          )
        );
      } else {
        setSnippets((prev) =>
          prev.map((s) =>
            s.id === targetId ? { ...s, has_bookmarked: !s.has_bookmarked } : s
          )
        );
      }
    }
  };

  const handleCopyCode = async (snippetId: number, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedSnippetId(snippetId);
      showToast("クリップボードにコピーしました！", "success");
      window.setTimeout(() => setCopiedSnippetId(null), 2000);
    } catch {
      showToast("コピーに失敗しました", "error");
    }
  };

  const handleCreateSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !snipTitle.trim() || !snipCode.trim()) return;
    setCreatingSnippet(true);
    try {
      await createCodeSnippet(
        {
          title: snipTitle.trim(),
          description: snipDesc.trim() || undefined,
          filename:
            snipFilename.trim() ||
            `snippet.${
              snipLang === "python"
                ? "py"
                : snipLang === "sql"
                ? "sql"
                : snipLang === "markdown"
                ? "md"
                : snipLang === "text"
                ? "txt"
                : "ts"
            }`,
          language: snipLang,
          code_content: snipCode,
          is_public: true,
        },
        currentUser.id
      );
      showToast("スニペット・テンプレートを登録しました！", "success");
      setIsSnippetModalOpen(false);
      setSnipTitle("");
      setSnipDesc("");
      setSnipFilename("");
      setSnipCode("");
      setTotalSnippetsCount((prev) => prev + 1);
      void loadSnippets();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "スニペットの作成に失敗しました"), "error");
    } finally {
      setCreatingSnippet(false);
    }
  };

  const requestDeleteSnippet = (snippetId: number) => {
    if (!currentUser) return;
    setDeleteTargetSnippetId(snippetId);
  };

  const confirmDeleteSnippet = async () => {
    if (!currentUser || deleteTargetSnippetId === null) return;
    setDeletingSnippet(true);
    try {
      await deleteCodeSnippet(deleteTargetSnippetId, currentUser.id);
      showToast("スニペット・テンプレートを削除しました", "info");
      setSnippets((prev) => prev.filter((s) => s.id !== deleteTargetSnippetId));
      setTotalSnippetsCount((prev) => Math.max(0, prev - 1));
      setDeleteTargetSnippetId(null);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "削除に失敗しました"), "error");
    } finally {
      setDeletingSnippet(false);
    }
  };

  const allSkills = useMemo(
    () => categories.flatMap((cat) => cat.skills),
    [categories]
  );

  const canReviewDrafts = canApproveDrafts(currentUser);

  const canManageSnippet = useCallback(
    (snippet: CodeSnippet) => canEditResource(currentUser, snippet.author_id),
    [currentUser]
  );

  return {
    activeTab,
    setActiveTab,
    canReviewDrafts,
    canManageSnippet,
    articles,
    articleSort,
    setArticleSort,
    articleSkillFilter,
    setArticleSkillFilter,
    articleTagFilter,
    setArticleTagFilter,
    articleQuery,
    setArticleQuery,
    loadingArticles,
    articlesError,
    loadArticles,
    rankingArticles,
    popularTags,
    loadingRanking,
    snippets,
    snippetLangFilter,
    setSnippetLangFilter,
    snippetQuery,
    setSnippetQuery,
    loadingSnippets,
    snippetsError,
    loadSnippets,
    bookmarks,
    bookmarkFilter,
    setBookmarkFilter,
    loadingBookmarks,
    bookmarksError,
    loadBookmarks,
    totalBookmarksCount,
    totalArticlesCount,
    totalSnippetsCount,
    allSkills,
    copiedSnippetId,
    isSnippetModalOpen,
    setIsSnippetModalOpen,
    snipTitle,
    setSnipTitle,
    snipDesc,
    setSnipDesc,
    snipFilename,
    setSnipFilename,
    snipLang,
    setSnipLang,
    snipCode,
    setSnipCode,
    creatingSnippet,
    deleteTargetSnippetId,
    setDeleteTargetSnippetId,
    deletingSnippet,
    handleToggleBookmark,
    handleCopyCode,
    handleCreateSnippet,
    requestDeleteSnippet,
    confirmDeleteSnippet,
  };
}
