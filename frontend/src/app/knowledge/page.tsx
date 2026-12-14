"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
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
  publishSnippetApi,
  ArticleSummary,
  CodeSnippet,
  SkillCategory,
  BookmarkItem,
  KnowledgeRankingItem,
  KnowledgeTagSummary,
} from "@/lib/api";
import {
  FileText,
  Code,
  Plus,
  Search,
  Heart,
  Eye,
  Clock,
  Copy,
  Check,
  Tag,
  Trash2,
  Sparkles,
  BookOpen,
  Filter,
  FileCode,
  User as UserIcon,
  ChevronRight,
  ExternalLink,
  Bookmark,
  X,
  Code2,
  Trophy,
  Flame,
  TrendingUp,
  Hash,
  ClipboardCheck,
  Lock,
  CheckCircle2,
} from "lucide-react";
import CodeBlock from "@/components/CodeBlock";

export default function KnowledgePage() {
  const router = useRouter();
  const { currentUser } = useCurrentUser();

  // タブ: articles | snippets | bookmarks
  const [activeTab, setActiveTab] = useState<"articles" | "snippets" | "bookmarks">("articles");

  // 記事用ステート
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [articleSort, setArticleSort] = useState<"latest" | "popular" | "my">("latest");
  const [articleSkillFilter, setArticleSkillFilter] = useState<number | undefined>(undefined);
  const [articleTagFilter, setArticleTagFilter] = useState<string | null>(null);
  const [articleQuery, setArticleQuery] = useState("");
  const [loadingArticles, setLoadingArticles] = useState(true);

  // 人気ランキング ＆ タグ集計
  const [rankingArticles, setRankingArticles] = useState<KnowledgeRankingItem[]>([]);
  const [popularTags, setPopularTags] = useState<KnowledgeTagSummary[]>([]);
  const [loadingRanking, setLoadingRanking] = useState(true);

  // スニペット用ステート
  const [snippets, setSnippets] = useState<CodeSnippet[]>([]);
  const [snippetLangFilter, setSnippetLangFilter] = useState<string>("all");
  const [snippetQuery, setSnippetQuery] = useState("");
  const [loadingSnippets, setLoadingSnippets] = useState(true);

  // ブックマーク用ステート
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [bookmarkFilter, setBookmarkFilter] = useState<"all" | "article" | "snippet">("all");
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);
  const [totalBookmarksCount, setTotalBookmarksCount] = useState<number>(0);

  // スキルマスタ
  const [categories, setCategories] = useState<SkillCategory[]>([]);

  // コピー完了トースト/状態
  const [copiedSnippetId, setCopiedSnippetId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // URLクエリ (tab=bookmarks, tag=xxx等) の同期
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (tabParam === "bookmarks" || tabParam === "snippets" || tabParam === "articles") {
        setActiveTab(tabParam);
      }
      const tagParam = params.get("tag");
      if (tagParam) {
        setArticleTagFilter(tagParam);
        setActiveTab("articles");
      }
    }
  }, []);

  // スニペット新規追加モーダル
  const [isSnippetModalOpen, setIsSnippetModalOpen] = useState(false);
  const [snipTitle, setSnipTitle] = useState("");
  const [snipDesc, setSnipDesc] = useState("");
  const [snipFilename, setSnipFilename] = useState("");
  const [snipLang, setSnipLang] = useState("typescript");
  const [snipCode, setSnipCode] = useState("");
  const [snipSkillId, setSnipSkillId] = useState<number | undefined>(undefined);
  const [creatingSnippet, setCreatingSnippet] = useState(false);

  // 総件数ステート（タブバッジ用）
  const [totalArticlesCount, setTotalArticlesCount] = useState<number>(0);
  const [totalSnippetsCount, setTotalSnippetsCount] = useState<number>(0);

  // データ取得
  const loadArticles = async () => {
    setLoadingArticles(true);
    try {
      const data = await fetchArticles({
        viewerId: currentUser?.id,
        skillId: articleSkillFilter,
        tag: articleTagFilter || undefined,
        query: articleQuery.trim() || undefined,
        sortBy: articleSort,
      });
      setArticles(data);
      if (!articleSkillFilter && !articleTagFilter && !articleQuery.trim() && articleSort === "latest") {
        setTotalArticlesCount(data.length);
      } else if (totalArticlesCount === 0) {
        setTotalArticlesCount(data.length);
      }
    } catch (e) {
      console.error("Failed to load articles", e);
    } finally {
      setLoadingArticles(false);
    }
  };

  const loadRankingAndTags = async () => {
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
  };

  const loadSnippets = async () => {
    setLoadingSnippets(true);
    try {
      const data = await fetchCodeSnippets({
        viewerId: currentUser?.id,
        language: snippetLangFilter === "all" ? undefined : snippetLangFilter,
        query: snippetQuery.trim() || undefined,
      });
      setSnippets(data);
      if (snippetLangFilter === "all" && !snippetQuery.trim()) {
        setTotalSnippetsCount(data.length);
      } else if (totalSnippetsCount === 0) {
        setTotalSnippetsCount(data.length);
      }
    } catch (e) {
      console.error("Failed to load snippets", e);
    } finally {
      setLoadingSnippets(false);
    }
  };

  const loadBookmarks = async () => {
    if (!currentUser) return;
    setLoadingBookmarks(true);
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
    } finally {
      setLoadingBookmarks(false);
    }
  };

  const loadCategories = async () => {
    try {
      const data = await fetchSkillCategories();
      setCategories(data);
    } catch (e) {
      console.error("Failed to load categories", e);
    }
  };

  // 初回マウント時：すべてロード
  useEffect(() => {
    loadCategories();
    loadArticles();
    loadRankingAndTags();
    loadSnippets();
    loadBookmarks();
  }, [currentUser?.id]);

  // 記事タブのフィルター変更時
  useEffect(() => {
    if (activeTab === "articles") {
      loadArticles();
    }
  }, [articleSort, articleSkillFilter, articleTagFilter, currentUser?.id]);

  // スニペットタブのフィルター変更時
  useEffect(() => {
    if (activeTab === "snippets") {
      loadSnippets();
    }
  }, [snippetLangFilter, currentUser?.id]);

  // ブックマークタブのフィルター変更時
  useEffect(() => {
    if (activeTab === "bookmarks") {
      loadBookmarks();
    }
  }, [bookmarkFilter, activeTab, currentUser?.id]);

  // ブックマークのトグル操作（楽観的UI更新）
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
      showToast("ブックマークするにはログインしてください");
      return;
    }

    // 楽観的更新
    if (targetType === "article") {
      setArticles((prev) =>
        prev.map((a) => (a.id === targetId ? { ...a, has_bookmarked: !a.has_bookmarked } : a))
      );
    } else {
      setSnippets((prev) =>
        prev.map((s) => (s.id === targetId ? { ...s, has_bookmarked: !s.has_bookmarked } : s))
      );
    }

    try {
      const res = await toggleBookmark(targetType, targetId, currentUser.id);
      if (res.has_bookmarked) {
        showToast("ブックマークに保存しました");
        setTotalBookmarksCount((prev) => prev + 1);
      } else {
        showToast("ブックマークを解除しました");
        setTotalBookmarksCount((prev) => Math.max(0, prev - 1));
        // 保存済みタブにいた場合は一覧から即時除去
        setBookmarks((prev) =>
          prev.filter((b) => !(b.target_type === targetType && b.target_id === targetId))
        );
      }
      // バックグラウンドでブックマーク一覧を同期
      loadBookmarks();
    } catch (err: any) {
      console.error("Failed to toggle bookmark", err);
      showToast("操作に失敗しました");
      // ロールバック
      if (targetType === "article") {
        setArticles((prev) =>
          prev.map((a) => (a.id === targetId ? { ...a, has_bookmarked: !a.has_bookmarked } : a))
        );
      } else {
        setSnippets((prev) =>
          prev.map((s) => (s.id === targetId ? { ...s, has_bookmarked: !s.has_bookmarked } : s))
        );
      }
    }
  };


  // クリップボードコピー
  const handleCopyCode = async (snippetId: number, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedSnippetId(snippetId);
      showToast("コードをクリップボードにコピーしました！");
      setTimeout(() => setCopiedSnippetId(null), 2000);
    } catch (e) {
      showToast("コピーに失敗しました");
    }
  };

  // スニペット新規作成
  const handleCreateSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !snipTitle.trim() || !snipCode.trim()) return;
    setCreatingSnippet(true);
    try {
      await createCodeSnippet(
        {
          title: snipTitle.trim(),
          description: snipDesc.trim() || undefined,
          filename: snipFilename.trim() || `snippet.${snipLang === "python" ? "py" : snipLang === "sql" ? "sql" : "ts"}`,
          language: snipLang,
          code_content: snipCode,
          skill_id: snipSkillId || undefined,
          is_public: true,
        },
        currentUser.id
      );
      showToast("コードスニペットを登録しました！");
      setIsSnippetModalOpen(false);
      setSnipTitle("");
      setSnipDesc("");
      setSnipFilename("");
      setSnipCode("");
      setTotalSnippetsCount((prev) => prev + 1);
      loadSnippets();
    } catch (e: any) {
      alert(e.message || "スニペットの作成に失敗しました");
    } finally {
      setCreatingSnippet(false);
    }
  };

  // スニペット削除
  const handleDeleteSnippet = async (snippetId: number) => {
    if (!currentUser || !confirm("このコードスニペットを削除しますか？")) return;
    try {
      await deleteCodeSnippet(snippetId, currentUser.id);
      showToast("スニペットを削除しました");
      setSnippets((prev) => prev.filter((s) => s.id !== snippetId));
      setTotalSnippetsCount((prev) => Math.max(0, prev - 1));
    } catch (e: any) {
      alert(e.message || "削除に失敗しました");
    }
  };

  const allSkills = categories.flatMap((cat) => cat.skills);

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-[#0b0f17] pb-20 transition-colors">
      {/* ヒーローヘッダー */}
      <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 py-10 px-4 sm:px-6 lg:px-8 transition-colors">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  ナレッジプラットフォーム
                </span>
                <span className="text-xs text-slate-500 font-mono">Phase 4</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                社内ナレッジ ＆ コードストレージ
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                現場の実践ノウハウ、トラブルシューティング、再利用可能なコードスニペットを共有し、組織全体の学習と開発効率を加速させます。
              </p>
            </div>

            {/* アクションボタン */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {(currentUser?.role === "manager" || currentUser?.role === "admin") && (
                <Link
                  href="/admin/reviews"
                  className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300/90 dark:border-amber-700 font-bold py-2.5 px-4 rounded-xl transition flex items-center gap-2 text-xs sm:text-sm"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>下書きレビュー・承認</span>
                </Link>
              )}
              {activeTab === "articles" ? (
                <Link
                  href="/knowledge/articles/new"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl shadow-md hover:shadow-lg transition flex items-center gap-2 text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>新規記事を執筆</span>
                </Link>
              ) : (
                <button
                  onClick={() => setIsSnippetModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl shadow-xs hover:shadow-md transition flex items-center gap-2 text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>スニペットを追加</span>
                </button>
              )}
            </div>
          </div>

          {/* メインタブ（技術記事 ⇄ コードスニペット） */}
          <div className="flex items-center gap-2 mt-8 border-b border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setActiveTab("articles")}
              className={`pb-3.5 px-4 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                activeTab === "articles"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>技術記事 (Articles)</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                {totalArticlesCount || articles.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("snippets")}
              className={`pb-3.5 px-4 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                activeTab === "snippets"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Code className="w-4 h-4" />
              <span>プログラムストレージ (Snippets)</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                {totalSnippetsCount || snippets.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("bookmarks")}
              className={`pb-3.5 px-4 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                activeTab === "bookmarks"
                  ? "border-amber-500 text-amber-600"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${activeTab === "bookmarks" ? "fill-amber-500" : ""}`} />
              <span>保存したナレッジ</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                activeTab === "bookmarks" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"
              }`}>
                {totalBookmarksCount}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {/* ======================================================== */}
        {/* タブ 1: 技術記事 (Articles) */}
        {/* ======================================================== */}
        {activeTab === "articles" && (
          <div className="space-y-6">
            {/* フィルタ ＆ 検索バー */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* サブソートタブ */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                <button
                  onClick={() => setArticleSort("latest")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    articleSort === "latest" ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  新着順
                </button>
                <button
                  onClick={() => setArticleSort("popular")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    articleSort === "popular" ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  人気順 (いいね)
                </button>
                <button
                  onClick={() => setArticleSort("my")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    articleSort === "my" ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  自分が書いた記事
                </button>
              </div>

              {/* 検索入力 */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadArticles();
                }}
                className="relative flex-1 max-w-md"
              >
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="記事のタイトルや本文を検索..."
                  value={articleQuery}
                  onChange={(e) => setArticleQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50 dark:bg-slate-900/60 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900"
                />
              </form>
            </div>

            {/* 人気タグクラウド */}
            {popularTags.length > 0 && (
              <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Hash className="w-3.5 h-3.5 text-indigo-500" />
                    <span>人気タグ・トピック</span>
                  </div>
                  {articleTagFilter && (
                    <button
                      onClick={() => setArticleTagFilter(null)}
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
                        onClick={() => setArticleTagFilter(isSelected ? null : pt.tag)}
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

            {/* スキルタグピルフィルター */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
              <span className="text-slate-400 font-semibold shrink-0 flex items-center gap-1 mr-1">
                <Tag className="w-3.5 h-3.5" /> スキル:
              </span>
              <button
                onClick={() => setArticleSkillFilter(undefined)}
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
                  onClick={() => setArticleSkillFilter(s.id)}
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

            {/* メインレイアウト: 記事一覧 + 社内人気ランキング TOP 5 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* 左側: 記事一覧 */}
              <div className="lg:col-span-8 xl:col-span-8">
                {loadingArticles ? (
                  <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
                    記事を読み込み中...
                  </div>
                ) : articles.length === 0 ? (
                  <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
                    <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">記事が見つかりませんでした</h3>
                    <p className="text-xs text-slate-500 mb-4">最初の知見を記事として投稿してみませんか？</p>
                    <Link
                      href="/knowledge/articles/new"
                      className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition"
                    >
                      <Plus className="w-4 h-4" /> 新規記事を執筆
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
                          {/* カテゴリ ＆ ステータス ＆ ブックマーク */}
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

                            {/* ブックマークトグルボタン */}
                            <button
                              type="button"
                              onClick={(e) => handleToggleBookmark("article", article.id, e)}
                              title={article.has_bookmarked ? "ブックマークを解除" : "ブックマークに保存"}
                              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                                article.has_bookmarked
                                  ? "bg-amber-50 text-amber-500 hover:bg-amber-100"
                                  : "text-slate-400 hover:text-amber-500 hover:bg-slate-100"
                              }`}
                            >
                              <Bookmark className={`w-4 h-4 ${article.has_bookmarked ? "fill-amber-500" : ""}`} />
                            </button>
                          </div>

                          {/* タイトル */}
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2 mb-2 leading-snug">
                            {article.title}
                          </h3>

                          {/* 抜粋 */}
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed mb-3">
                            {article.excerpt}
                          </p>

                          {/* タグピル */}
                          {article.tags && article.tags.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 mb-4">
                              {article.tags.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setArticleTagFilter(articleTagFilter === t ? null : t);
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

                        {/* フッター（作成者 ＆ リアクション） */}
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center">
                              {article.author_name.slice(0, 1)}
                            </div>
                            <span className="font-medium text-slate-700 dark:text-slate-300">{article.author_name}</span>
                          </div>

                          <div className="flex items-center gap-3 text-slate-400">
                            <span className="flex items-center gap-1">
                              <Eye className="w-3.5 h-3.5" /> {article.views_count}
                            </span>
                            <span className={`flex items-center gap-1 ${article.has_liked ? "text-rose-500 font-bold" : ""}`}>
                              <Heart className={`w-3.5 h-3.5 ${article.has_liked ? "fill-rose-500" : ""}`} />
                              {article.likes_count}
                            </span>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* 右側: 社内人気記事ランキング TOP 5 */}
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
                        let badgeBg = "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400";
                        if (rankNumber === 1) {
                          badgeBg = "bg-amber-400 text-amber-950 font-extrabold shadow-xs";
                        } else if (rankNumber === 2) {
                          badgeBg = "bg-slate-300 dark:bg-slate-400 text-slate-900 font-extrabold shadow-xs";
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
                                  <Heart className="w-3 h-3 fill-rose-500" /> {rankItem.likes_count}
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
        )}

        {/* ======================================================== */}
        {/* タブ 2: プログラムストレージ (Snippets) */}
        {/* ======================================================== */}
        {activeTab === "snippets" && (
          <div className="space-y-6">
            {/* 言語フィルター ＆ 検索バー */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* 言語フィルター */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
                {["all", "typescript", "python", "sql", "yaml", "bash", "dockerfile"].map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setSnippetLangFilter(lang)}
                    className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
                      snippetLangFilter === lang
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
              </div>

              {/* 検索入力 */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadSnippets();
                }}
                className="relative flex-1 max-w-md"
              >
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="スニペット名やコード内容を検索..."
                  value={snippetQuery}
                  onChange={(e) => setSnippetQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50 dark:bg-slate-900/60 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900"
                />
              </form>
            </div>

            {/* スニペット一覧（Gist風カード） */}
            {loadingSnippets ? (
              <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
                コードスニペットを読み込み中...
              </div>
            ) : snippets.length === 0 ? (
              <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
                <Code className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">スニペットが見つかりませんでした</h3>
                <p className="text-xs text-slate-500 mb-4">チームで共有したいコードや設定ファイルを登録してみましょう。</p>
                <button
                  onClick={() => setIsSnippetModalOpen(true)}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> スニペットを追加
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6">
                {snippets.map((snippet) => {
                  const isAuthor = currentUser?.id === snippet.author_id;
                  const canManage = isAuthor || currentUser?.role === "admin" || currentUser?.role === "manager";
                  const isCopied = copiedSnippetId === snippet.id;

                  return (
                    <div
                      key={snippet.id}
                      className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition hover:shadow-md"
                    >
                      {/* カードヘッダー */}
                      <div className="bg-slate-50/80 dark:bg-[#161d2d]/80 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{snippet.title}</span>
                              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md">
                                {snippet.filename}
                              </span>
                              <span className="text-xs font-mono font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-md border border-indigo-200/50 dark:border-indigo-800/50">
                                {snippet.language}
                              </span>
                            </div>
                            {snippet.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{snippet.description}</p>
                            )}
                          </div>
                        </div>

                        {/* アクションボタン */}
                        <div className="flex items-center gap-2 shrink-0">
                          {/* ブックマークボタン */}
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark("snippet", snippet.id)}
                            title={snippet.has_bookmarked ? "ブックマークを解除" : "ブックマークに保存"}
                            className={`px-2.5 py-1.5 text-xs font-bold rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                              snippet.has_bookmarked
                                ? "bg-amber-50 text-amber-600 border-amber-300 shadow-xs"
                                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-amber-600 shadow-xs"
                            }`}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${snippet.has_bookmarked ? "fill-amber-500 text-amber-500" : ""}`} />
                            <span className="hidden sm:inline">{snippet.has_bookmarked ? "保存済み" : "保存"}</span>
                          </button>

                          <button
                            onClick={() => handleCopyCode(snippet.id, snippet.code_content)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                              isCopied
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs"
                            }`}
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{isCopied ? "コピー完了!" : "コードをコピー"}</span>
                          </button>

                          {canManage && (
                            <button
                              onClick={() => handleDeleteSnippet(snippet.id)}
                              title="スニペットを削除"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* コードビューワー (シンタックスハイライト) */}
                      <CodeBlock
                        code={snippet.code_content}
                        language={snippet.language}
                        filename={snippet.filename}
                        className="my-0 rounded-none border-x-0 border-y-0 shadow-none"
                      />

                      {/* カードフッター */}
                      <div className="bg-slate-50/50 dark:bg-[#161d2d]/50 px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-1.5">
                          <UserIcon className="w-3 h-3 text-slate-400" />
                          <span>共有者: <strong className="text-slate-700 dark:text-slate-300">{snippet.author_name}</strong></span>
                        </div>
                        <span>{new Date(snippet.created_at).toLocaleDateString("ja-JP")} 登録</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* タブ 3: 保存したナレッジ (Bookmarks) */}
        {/* ======================================================== */}
        {activeTab === "bookmarks" && (
          <div className="space-y-6">
            {/* フィルタバー */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {/* タイプ切り替えサブタブ */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                <button
                  onClick={() => setBookmarkFilter("all")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    bookmarkFilter === "all"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  すべて ({totalBookmarksCount})
                </button>
                <button
                  onClick={() => setBookmarkFilter("article")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                    bookmarkFilter === "article"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  <span>記事のみ</span>
                </button>
                <button
                  onClick={() => setBookmarkFilter("snippet")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                    bookmarkFilter === "snippet"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Code className="w-3.5 h-3.5 text-emerald-600" />
                  <span>スニペットのみ</span>
                </button>
              </div>

              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Bookmark className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span>ブックマーク一覧（個人用）</span>
              </div>
            </div>

            {/* 一覧 */}
            {loadingBookmarks ? (
              <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
                保存したナレッジを読み込み中...
              </div>
            ) : bookmarks.length === 0 ? (
              <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
                <Bookmark className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
                  保存されたナレッジはありません
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 max-w-sm mx-auto leading-relaxed">
                  業務でよく参照する技術記事やコードスニペットの「ブックマーク」アイコンをクリックすると、ここにお気に入りが集約されます。
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => setActiveTab("articles")}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>記事を探す</span>
                  </button>
                  <button
                    onClick={() => setActiveTab("snippets")}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    <Code className="w-4 h-4" />
                    <span>スニペットを探す</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* タイプバッジ ＆ 解除ボタン */}
                      <div className="flex items-center justify-between mb-3">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1 ${
                            bm.target_type === "article"
                              ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60"
                              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                          }`}
                        >
                          {bm.target_type === "article" ? (
                            <>
                              <FileText className="w-3 h-3" />
                              <span>技術記事</span>
                            </>
                          ) : (
                            <>
                              <Code className="w-3 h-3" />
                              <span>スニペット ({bm.extra_info})</span>
                            </>
                          )}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(bm.target_type, bm.target_id)}
                          title="ブックマークを解除"
                          className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 p-1 rounded-lg transition cursor-pointer"
                        >
                          <Bookmark className="w-4 h-4 fill-amber-500 text-amber-500" />
                        </button>
                      </div>

                      {/* タイトル */}
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 line-clamp-2 mb-2 leading-snug">
                        {bm.title}
                      </h4>

                      {/* 抜粋/説明 */}
                      {bm.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mb-4">
                          {bm.description}
                        </p>
                      )}
                    </div>

                    {/* フッター */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5 truncate max-w-[150px]">
                        <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate text-slate-700 dark:text-slate-300 font-medium">{bm.author_name}</span>
                      </div>

                      <Link
                        href={bm.detail_url}
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition"
                      >
                        <span>開く</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* スニペット新規登録モーダル */}
      {isSnippetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-3xl max-w-xl w-full p-7 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 font-bold text-lg">
                <Code className="w-5 h-5 text-indigo-600" />
                <span>新規コードスニペット登録</span>
              </div>
              <button
                onClick={() => setIsSnippetModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSnippet} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  タイトル <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: FastAPI 共通DBセッション取得 Dependency"
                  value={snipTitle}
                  onChange={(e) => setSnipTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    ファイル名 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="例: get_db.py, useAuth.ts"
                    value={snipFilename}
                    onChange={(e) => setSnipFilename(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">言語</label>
                  <select
                    value={snipLang}
                    onChange={(e) => setSnipLang(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="typescript">TypeScript</option>
                    <option value="javascript">JavaScript</option>
                    <option value="python">Python</option>
                    <option value="sql">SQL</option>
                    <option value="yaml">YAML</option>
                    <option value="bash">Bash / Shell</option>
                    <option value="dockerfile">Dockerfile</option>
                    <option value="html">HTML / CSS</option>
                    <option value="json">JSON</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">概要・用途の説明</label>
                <input
                  type="text"
                  placeholder="どんな場面で使えるコードかの簡単な説明..."
                  value={snipDesc}
                  onChange={(e) => setSnipDesc(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  コード本文 <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={10}
                  required
                  placeholder="コードを貼り付けてください..."
                  value={snipCode}
                  onChange={(e) => setSnipCode(e.target.value)}
                  style={{ color: "#f8fafc", backgroundColor: "#0f172a" }}
                  className="w-full p-3.5 text-xs font-mono border border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 bg-slate-900 text-slate-100 placeholder-slate-500 caret-white selection:bg-indigo-600 selection:text-white leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSnippetModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={creatingSnippet}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-xs hover:shadow-md transition cursor-pointer disabled:opacity-50"
                >
                  {creatingSnippet ? "登録中..." : "スニペットを登録"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* トースト通知 */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 border border-slate-700 animate-in slide-in-from-bottom-5">
          <Check className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-medium">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
