"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ROLE_GROUPS, canApproveDrafts } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  AdminDraftsResponse,
  ArticleSummary,
  CodeSnippet,
  CourseAdminSummary,
  fetchAdminDraftsApi,
  publishArticleApi,
  publishSnippetApi,
  toggleCmsCoursePublish,
} from "@/lib/api";
import CodeBlock from "@/components/CodeBlock";
import {
  ClipboardCheck,
  FileText,
  Code,
  BookOpen,
  CheckCircle2,
  Eye,
  Edit3,
  AlertTriangle,
  Search,
  ChevronDown,
  ChevronUp,
  User as UserIcon,
  Clock,
  RefreshCw,
} from "lucide-react";

type ReviewTabKey = "all" | "articles" | "snippets" | "courses";

type PendingPublishTarget =
  | { type: "article"; item: ArticleSummary }
  | { type: "snippet"; item: CodeSnippet }
  | { type: "course"; item: CourseAdminSummary }
  | null;

export default function AdminReviewsPage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();
  const { showToast } = useToast();

  const [data, setData] = useState<AdminDraftsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ReviewTabKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedSnippets, setExpandedSnippets] = useState<Record<number, boolean>>({});
  const [publishingKey, setPublishingKey] = useState<string | null>(null);
  const [pendingPublish, setPendingPublish] = useState<PendingPublishTarget>(null);

  const isReviewer = canApproveDrafts(currentUser);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  const loadDrafts = useCallback(async () => {
    if (!currentUser || !isReviewer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminDraftsApi(currentUser.id);
      setData(res);
    } catch (err: unknown) {
      console.error("Failed to fetch admin drafts:", err);
      const msg = err instanceof Error ? err.message : "下書き一覧の読み込みに失敗しました。";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [currentUser, isReviewer]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (isAuthenticated && currentUser && isReviewer) {
        void loadDrafts();
      } else if (!isAuthLoading) {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser, isReviewer, isAuthLoading, loadDrafts]);

  const handlePublishArticle = (article: ArticleSummary) => {
    if (!currentUser) return;
    setPendingPublish({ type: "article", item: article });
  };

  const handlePublishSnippet = (snippet: CodeSnippet) => {
    if (!currentUser) return;
    setPendingPublish({ type: "snippet", item: snippet });
  };

  const handlePublishCourse = (course: CourseAdminSummary) => {
    if (!currentUser) return;
    setPendingPublish({ type: "course", item: course });
  };

  const executeConfirmPublish = async () => {
    if (!currentUser || !pendingPublish) return;

    if (pendingPublish.type === "article") {
      const article = pendingPublish.item;
      const key = `article-${article.id}`;
      setPublishingKey(key);
      try {
        await publishArticleApi(article.id, true, currentUser.id);
        showToast(
          `技術記事「${article.title}」を承認・公開しました（作成者へ通知送信）`,
          "success"
        );
        setPendingPublish(null);
        await loadDrafts();
      } catch (err: unknown) {
        showToast(getErrorMessage(err, "記事の公開に失敗しました。"), "error");
      } finally {
        setPublishingKey(null);
      }
      return;
    }

    if (pendingPublish.type === "snippet") {
      const snippet = pendingPublish.item;
      const key = `snippet-${snippet.id}`;
      setPublishingKey(key);
      try {
        await publishSnippetApi(snippet.id, true, currentUser.id);
        showToast(
          `スニペット「${snippet.title}」を承認・公開しました（作成者へ通知送信）`,
          "success"
        );
        setPendingPublish(null);
        await loadDrafts();
      } catch (err: unknown) {
        showToast(getErrorMessage(err, "スニペットの公開に失敗しました。"), "error");
      } finally {
        setPublishingKey(null);
      }
      return;
    }

    const course = pendingPublish.item;
    const key = `course-${course.id}`;
    setPublishingKey(key);
    try {
      await toggleCmsCoursePublish(course.id, currentUser.id);
      showToast(`学習コース「${course.title}」を承認・公開しました`, "success");
      setPendingPublish(null);
      await loadDrafts();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "コースの公開に失敗しました。"), "error");
    } finally {
      setPublishingKey(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredArticles = useMemo(() => {
    const list = data?.articles || [];
    if (!normalizedQuery) return list;
    return list.filter(
      (a) =>
        a.title.toLowerCase().includes(normalizedQuery) ||
        a.author_name.toLowerCase().includes(normalizedQuery) ||
        (a.excerpt || "").toLowerCase().includes(normalizedQuery) ||
        (a.skill_name || "").toLowerCase().includes(normalizedQuery)
    );
  }, [data?.articles, normalizedQuery]);

  const filteredSnippets = useMemo(() => {
    const list = data?.snippets || [];
    if (!normalizedQuery) return list;
    return list.filter(
      (s) =>
        s.title.toLowerCase().includes(normalizedQuery) ||
        s.filename.toLowerCase().includes(normalizedQuery) ||
        s.language.toLowerCase().includes(normalizedQuery) ||
        s.author_name.toLowerCase().includes(normalizedQuery)
    );
  }, [data?.snippets, normalizedQuery]);

  const filteredCourses = useMemo(() => {
    const list = data?.courses || [];
    if (!normalizedQuery) return list;
    return list.filter(
      (c) =>
        c.title.toLowerCase().includes(normalizedQuery) ||
        (c.description || "").toLowerCase().includes(normalizedQuery) ||
        (c.author_name || "").toLowerCase().includes(normalizedQuery) ||
        (c.skill_name || "").toLowerCase().includes(normalizedQuery)
    );
  }, [data?.courses, normalizedQuery]);

  const formatDate = (iso?: string | null) => {
    if (!iso) return "-";
    try {
      const d = new Date(iso);
      return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(
        d.getDate()
      ).padStart(2, "0")}`;
    } catch {
      return iso;
    }
  };

  const counts = data?.counts || {
    articles: data?.articles.length || 0,
    snippets: data?.snippets.length || 0,
    courses: data?.courses.length || 0,
    total: data?.total_count || 0,
  };

  const showArticles = activeTab === "all" || activeTab === "articles";
  const showSnippets = activeTab === "all" || activeTab === "snippets";
  const showCourses = activeTab === "all" || activeTab === "courses";

  const hasAnyFiltered =
    (showArticles && filteredArticles.length > 0) ||
    (showSnippets && filteredSnippets.length > 0) ||
    (showCourses && filteredCourses.length > 0);

  return (
    <RoleGuard
      allow={ROLE_GROUPS.MANAGERS}
      title="承認者専用画面です（403）"
      description="下書きレビュー・公開承認画面は管理職（manager）および管理者（admin）のみアクセスできます。"
    >
      <div className="space-y-6 pb-16">
      {/* ヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2.5 tracking-tight">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <span>下書きレビュー・公開承認</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            AI エージェント（MCP）や Web から登録された下書き記事・非公開スニペット・下書き学習コースを一元確認し、承認して社内公開できます。
          </p>
        </div>

        <button
          type="button"
          onClick={loadDrafts}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors shrink-0 self-start sm:self-center cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>最新の状態に更新</span>
        </button>
      </div>

      {/* 公開前チェックガイド */}
      <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-800/80 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">公開前チェックガイド：</span>
          <span>
            社外秘情報・顧客の固有名詞・APIキーやパスワード等の機密認証情報が含まれていないか確認のうえ、「承認して公開」を実行してください（公開操作は監査ログに記録され、作成者へ通知されます）。
          </span>
        </div>
      </div>

      {/* タブ ＆ 検索バー */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {(
            [
              { key: "all", label: "すべて", count: counts.total },
              { key: "articles", label: "技術記事の下書き", count: counts.articles },
              { key: "snippets", label: "非公開スニペット", count: counts.snippets },
              { key: "courses", label: "下書き学習コース", count: counts.courses },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeTab === tab.key
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11px] font-mono px-1.5 py-0.2 rounded-full ${
                  activeTab === tab.key
                    ? "bg-indigo-500 text-white"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="タイトル・作成者・言語で絞り込み..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
      </div>

      {/* メインリスト */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 dark:text-slate-400">承認待ちの下書きを読み込んでいます...</p>
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-rose-200 dark:border-rose-900 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{error}</p>
          <button
            type="button"
            onClick={loadDrafts}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
          >
            再試行
          </button>
        </div>
      ) : !hasAnyFiltered ? (
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-2.5">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {normalizedQuery
              ? "検索条件に一致する下書きはありません"
              : "現在レビュー待ちの下書きはありません"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            社員が MCP や Web から下書きを作成すると、ここに一覧表示されます。
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* 1. 下書き技術記事 */}
          {showArticles && filteredArticles.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>技術記事の下書き（{filteredArticles.length}件）</span>
              </h2>
              <div className="grid grid-cols-1 gap-3.5">
                {filteredArticles.map((article) => {
                  const busy = publishingKey === `article-${article.id}`;
                  return (
                    <div
                      key={article.id}
                      className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            下書き記事
                          </span>
                          {article.skill_name && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {article.skill_name}
                            </span>
                          )}
                          {(article.tags || []).slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          {article.title}
                        </h3>
                        {article.excerpt && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {article.excerpt}
                          </p>
                        )}
                        <div className="flex items-center gap-4 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <UserIcon className="w-3 h-3" />
                            作成者: <strong className="text-slate-600 dark:text-slate-300">{article.author_name}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            更新: {formatDate(article.updated_at || article.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          href={`/knowledge/articles/${article.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>プレビュー</span>
                        </Link>
                        <Link
                          href={`/knowledge/articles/${article.id}/edit`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>編集</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handlePublishArticle(article)}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{busy ? "公開中..." : "承認して公開"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. 非公開コードスニペット */}
          {showSnippets && filteredSnippets.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Code className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>非公開コードスニペット（{filteredSnippets.length}件）</span>
              </h2>
              <div className="grid grid-cols-1 gap-3.5">
                {filteredSnippets.map((snippet) => {
                  const busy = publishingKey === `snippet-${snippet.id}`;
                  const isExpanded = !!expandedSnippets[snippet.id];
                  return (
                    <div
                      key={snippet.id}
                      className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
                    >
                      <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              非公開スニペット
                            </span>
                            <code className="text-[11px] font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                              {snippet.filename}
                            </code>
                            <span className="text-[10px] font-mono font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded">
                              {snippet.language}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            {snippet.title}
                          </h3>
                          {snippet.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {snippet.description}
                            </p>
                          )}
                          <div className="flex items-center gap-4 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <UserIcon className="w-3 h-3" />
                              作成者: <strong className="text-slate-600 dark:text-slate-300">{snippet.author_name}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              作成: {formatDate(snippet.created_at)}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSnippets((prev) => ({
                                ...prev,
                                [snippet.id]: !prev[snippet.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>コードを閉じる</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>コードを確認</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePublishSnippet(snippet)}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{busy ? "公開中..." : "承認して公開"}</span>
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-200 dark:border-slate-800">
                          <CodeBlock
                            code={snippet.code_content}
                            language={snippet.language}
                            filename={snippet.filename}
                            className="my-0 rounded-none border-none shadow-none"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. 下書き学習コース */}
          {showCourses && filteredCourses.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>下書き学習コース（{filteredCourses.length}件）</span>
              </h2>
              <div className="grid grid-cols-1 gap-3.5">
                {filteredCourses.map((course) => {
                  const busy = publishingKey === `course-${course.id}`;
                  return (
                    <div
                      key={course.id}
                      className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            下書きコース
                          </span>
                          {course.track_title && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                              {course.track_title}
                            </span>
                          )}
                          {course.skill_name && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {course.skill_name}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          {course.title}
                        </h3>
                        {course.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {course.description}
                          </p>
                        )}
                        <div className="flex items-center gap-4 flex-wrap text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <UserIcon className="w-3 h-3" />
                            作成者: <strong className="text-slate-700 dark:text-slate-200">{course.author_name || "未設定"}</strong>
                          </span>
                          <span>単元数: <strong>{course.lessons_count}</strong></span>
                          <span>修了クイズ: <strong>{course.has_quiz ? "あり" : "なし"}</strong></span>
                          <span>目安: 約{course.estimated_minutes}分</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          href={`/admin/courses/${course.id}/edit`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>CMSで詳細確認・編集</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handlePublishCourse(course)}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{busy ? "公開中..." : "承認して公開"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
      <ConfirmDialog
        open={pendingPublish !== null}
        onClose={() => setPendingPublish(null)}
        onConfirm={executeConfirmPublish}
        title={
          pendingPublish?.type === "article"
            ? "技術記事の承認・社内公開"
            : pendingPublish?.type === "snippet"
            ? "コードスニペットの承認・社内公開"
            : "学習コースの承認・全体公開"
        }
        description={
          pendingPublish?.type === "article"
            ? `技術記事「${pendingPublish.item.title}」（作成者: ${pendingPublish.item.author_name}）を承認して社内公開しますか？※公開前に社外秘・顧客固有名詞・機密情報が含まれていないかご確認ください。`
            : pendingPublish?.type === "snippet"
            ? `コードスニペット「${pendingPublish.item.title}」（作成者: ${pendingPublish.item.author_name}）を承認して社内公開しますか？※公開前にAPIキーや顧客固有コードが含まれていないかご確認ください。`
            : pendingPublish?.type === "course"
            ? `学習コース「${pendingPublish.item.title}」（作成者: ${pendingPublish.item.author_name || "未設定"}）を承認して全体公開しますか？※単元・クイズ構成に問題がないかご確認ください。`
            : undefined
        }
        confirmLabel="承認して公開"
        variant="primary"
        loading={publishingKey !== null}
      />
      </div>
    </RoleGuard>
  );
}
