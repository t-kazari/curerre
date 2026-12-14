"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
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
import {
  ArrowLeft,
  Heart,
  Eye,
  Clock,
  Edit3,
  Trash2,
  Share2,
  Copy,
  Check,
  Tag,
  User as UserIcon,
  Sparkles,
  BookOpen,
  Calendar,
  CheckCircle2,
  Bookmark,
  ListTree,
  Award,
  Flame,
  ChevronRight,
} from "lucide-react";
import CodeBlock from "@/components/CodeBlock";

interface TocItem {
  id: string;
  text: string;
  level: number;
}

export default function ArticleDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const articleId = Number(params.articleId);

  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [contributorBadge, setContributorBadge] = useState<KnowledgeContributorBadge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [copiedCodeIndex, setCopiedCodeIndex] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const handlePublishArticle = async () => {
    if (!currentUser || !article || publishing) return;
    const isApprover = currentUser.role === "manager" || currentUser.role === "admin";
    const confirmMsg = isApprover
      ? `下書き記事「${article.title}」を承認して社内公開しますか？\n※社外秘情報や顧客固有名詞が含まれていないかご確認ください。`
      : `下書き記事「${article.title}」を社内公開しますか？`;
    if (!confirm(confirmMsg)) return;

    setPublishing(true);
    try {
      await publishArticleApi(article.id, true, currentUser.id);
      setArticle((prev) => (prev ? { ...prev, is_published: true } : prev));
      showToast(isApprover ? "記事を承認して社内公開しました" : "記事を社内公開しました");
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "記事の公開に失敗しました");
    } finally {
      setPublishing(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const loadArticle = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchArticleDetail(articleId, currentUser?.id);
      setArticle(data);
      if (data.author_id) {
        fetchKnowledgeContributorBadge(data.author_id)
          .then(setContributorBadge)
          .catch(() => null);
      }
    } catch (e: any) {
      console.error("Failed to load article detail", e);
      setError(e.message || "記事の取得に失敗しました");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (articleId) {
      loadArticle();
    }
  }, [articleId, currentUser?.id]);

  // 目次アイテムの自動抽出
  const tocItems = useMemo<TocItem[]>(() => {
    if (!article?.content) return [];
    const lines = article.content.split("\n");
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
  }, [article?.content]);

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
        showToast("LGTM! 高く評価しました");
      }
    } catch (e: any) {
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
      showToast("ブックマークするにはログインしてください");
      return;
    }
    const prevHasBookmarked = article.has_bookmarked;
    setArticle((prev) => (prev ? { ...prev, has_bookmarked: !prevHasBookmarked } : prev));

    try {
      const res = await toggleBookmark("article", article.id, currentUser.id);
      setArticle((prev) => (prev ? { ...prev, has_bookmarked: res.has_bookmarked } : prev));
      if (res.has_bookmarked) {
        showToast("ブックマークに保存しました");
      } else {
        showToast("ブックマークを解除しました");
      }
    } catch (e: any) {
      console.error(e);
      setArticle((prev) => (prev ? { ...prev, has_bookmarked: prevHasBookmarked } : prev));
      showToast("操作に失敗しました");
    }
  };

  // 記事削除
  const handleDelete = async () => {
    if (!currentUser || !article) return;
    if (!confirm(`記事「${article.title}」を削除してもよろしいですか？この操作は元に戻せません。`)) {
      return;
    }
    try {
      await deleteArticle(article.id, currentUser.id);
      alert("記事を削除しました");
      router.push("/knowledge");
    } catch (e: any) {
      alert(e.message || "記事の削除に失敗しました");
    }
  };

  // コードブロックコピー
  const handleCopyCode = (code: string, index: number) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeIndex(index);
    showToast("コードをクリップボードにコピーしました");
    setTimeout(() => setCopiedCodeIndex(null), 2000);
  };

  // インライン修飾（太字・インラインコード・インライン画像）
  const renderInlineText = (text: string) => {
    const parts: React.ReactNode[] = [];
    let key = 0;

    // regex for ![alt](url) or `code` or **bold**
    const regex = /(!\[(.*?)\]\((.*?)\)|`[^`]+`|\*\*[^*]+\*\*)/g;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      const val = match[0];
      if (val.startsWith("![") && val.endsWith(")")) {
        const alt = match[2] || "画像";
        const src = match[3] || "";
        parts.push(
          <img
            key={key++}
            src={src}
            alt={alt}
            className="inline-block max-h-80 rounded-xl border border-slate-200 my-2 align-middle shadow-xs"
          />
        );
      } else if (val.startsWith("`") && val.endsWith("`")) {
        parts.push(
          <code
            key={key++}
            className="px-1.5 py-0.5 mx-0.5 bg-slate-100 text-indigo-700 rounded-md font-mono text-[13px] border border-slate-200"
          >
            {val.slice(1, -1)}
          </code>
        );
      } else if (val.startsWith("**") && val.endsWith("**")) {
        parts.push(
          <strong key={key++} className="font-bold text-slate-900">
            {val.slice(2, -2)}
          </strong>
        );
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  // Markdown レンダラー
  const renderMarkdown = (content: string) => {
    const lines = content.split("\n");
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeBlockContent: string[] = [];
    let codeLanguage = "";
    let codeBlockIdx = 0;
    let headingIndex = 0;
    let key = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        if (inCodeBlock) {
          const codeString = codeBlockContent.join("\n");
          elements.push(
            <div key={key++} className="my-5 relative group">
              <div className="flex items-center justify-between px-4 py-2 bg-slate-800 rounded-t-xl text-xs font-mono text-slate-400 border-b border-slate-700">
                <span className="font-bold text-slate-300">{codeLanguage || "code"}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(codeString, codeBlockIdx++)}
                  className="flex items-center gap-1 hover:text-white transition cursor-pointer"
                >
                  {copiedCodeIndex === codeBlockIdx - 1 ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">コピー完了</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>コードをコピー</span>
                    </>
                  )}
                </button>
              </div>
              <CodeBlock code={codeString} language={codeLanguage} />
            </div>
          );
          codeBlockContent = [];
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeLanguage = trimmed.replace("```", "").trim();
          codeBlockContent = [];
        }
        continue;
      }

      if (inCodeBlock) {
        codeBlockContent.push(line);
        continue;
      }

      // 画像記法 ![alt](url) の単独ブロック
      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        const alt = imgMatch[1];
        const src = imgMatch[2];
        elements.push(
          <figure key={key++} className="my-6 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt || "記事画像"}
              className="max-h-[540px] max-w-full rounded-2xl border border-slate-200 shadow-md object-contain bg-slate-50"
            />
            {alt && (
              <figcaption className="text-xs text-slate-500 mt-2 text-center font-medium">
                {alt}
              </figcaption>
            )}
          </figure>
        );
        continue;
      }

      // フォールバック: 画像URL単独行（例: (http://.../uploads/xxx.jpg) または http://.../uploads/xxx.jpg）
      const bareUrlMatch = trimmed.match(/^\(?https?:\/\/[^\s)]+\.(png|jpe?g|gif|webp)\)?$/i);
      if (bareUrlMatch) {
        const src = trimmed.replace(/^\(|\)$/g, "");
        elements.push(
          <figure key={key++} className="my-6 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="記事画像"
              className="max-h-[540px] max-w-full rounded-2xl border border-slate-200 shadow-md object-contain bg-slate-50"
            />
          </figure>
        );
        continue;
      }

      // 見出し
      if (line.startsWith("# ")) {
        const id = `heading-${headingIndex++}`;
        elements.push(
          <h1
            key={key++}
            id={id}
            className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mt-10 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800 scroll-mt-24"
          >
            {line.replace("# ", "")}
          </h1>
        );
      } else if (line.startsWith("## ")) {
        const id = `heading-${headingIndex++}`;
        elements.push(
          <h2
            key={key++}
            id={id}
            className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-200 mt-8 mb-4 flex items-center gap-2.5 scroll-mt-24"
          >
            <span className="w-2 h-6 bg-indigo-600 rounded-full inline-block shrink-0" />
            {line.replace("## ", "")}
          </h2>
        );
      } else if (line.startsWith("### ")) {
        const id = `heading-${headingIndex++}`;
        elements.push(
          <h3
            key={key++}
            id={id}
            className="text-lg font-bold text-slate-800 dark:text-slate-200 mt-6 mb-3 flex items-center gap-2 scroll-mt-24"
          >
            <span className="w-1.5 h-4 bg-indigo-400 rounded-full inline-block shrink-0" />
            {line.replace("### ", "")}
          </h3>
        );
      } else if (line.startsWith("- ")) {
        elements.push(
          <li
            key={key++}
            className="ml-6 text-slate-700 text-sm sm:text-base leading-relaxed list-disc my-1"
          >
            {renderInlineText(line.replace("- ", ""))}
          </li>
        );
      } else if (line.startsWith("> ")) {
        elements.push(
          <blockquote
            key={key++}
            className="my-4 p-4 border-l-4 border-indigo-500 bg-indigo-50/50 rounded-r-xl text-slate-700 italic text-sm sm:text-base"
          >
            {renderInlineText(line.replace("> ", ""))}
          </blockquote>
        );
      } else if (line.trim() === "---") {
        elements.push(<hr key={key++} className="my-8 border-slate-200" />);
      } else if (line.trim() !== "") {
        elements.push(
          <p
            key={key++}
            className="my-3.5 text-slate-700 text-sm sm:text-base leading-relaxed"
          >
            {renderInlineText(line)}
          </p>
        );
      }
    }

    // 未閉じコードブロック
    if (inCodeBlock && codeBlockContent.length > 0) {
      const codeString = codeBlockContent.join("\n");
      elements.push(
        <CodeBlock
          key={key++}
          code={codeString}
          language={codeLanguage}
        />
      );
    }

    return elements;
  };

  const isAuthorOrManager =
    currentUser &&
    article &&
    (currentUser.id === article.author_id ||
      currentUser.role === "manager" ||
      currentUser.role === "admin");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17]">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">記事を読み込み中...</p>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17] p-4">
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-8 max-w-md w-full text-center border border-slate-200 dark:border-slate-800 shadow-sm">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">記事が見つかりません</h2>
          <p className="text-xs text-slate-500 mb-6">{error || "削除されたか、非公開の記事です。"}</p>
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

  const formattedDate = new Date(article.created_at).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#0b0f17] pb-24">
      {/* トースト通知 */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-2.5 border border-slate-700 animate-in slide-in-from-top-4 duration-300">
          <Sparkles className="w-4 h-4 text-indigo-400" />
          <span className="text-xs font-bold">{toastMessage}</span>
        </div>
      )}

      {/* トップナビゲーションバー */}
      <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 flex-wrap">
          <Link
            href="/knowledge"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>ナレッジ一覧へ戻る</span>
          </Link>

          {/* 編集・公開・削除アクション */}
          {isAuthorOrManager && (
            <div className="flex items-center gap-2 flex-wrap">
              {!article.is_published && (
                <button
                  type="button"
                  onClick={handlePublishArticle}
                  disabled={publishing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {publishing
                      ? "公開中..."
                      : currentUser?.role === "manager" || currentUser?.role === "admin"
                      ? "承認して公開する"
                      : "この記事を公開する"}
                  </span>
                </button>
              )}
              <Link
                href={`/knowledge/articles/${article.id}/edit`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>編集</span>
              </Link>
              <button
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>削除</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 下書きレビュー中（非公開）バナー */}
      {!article.is_published && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
          <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <div className="font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200 text-[10px]">
                  下書き（非公開）
                </span>
                <span>この記事は下書きレビュー中です（一般社員にはまだ表示されません）</span>
              </div>
              <p className="text-amber-800 dark:text-amber-300">
                内容および社外秘・顧客固有名詞の有無をご確認のうえ、問題なければ公開してください。
              </p>
            </div>
            {isAuthorOrManager && (
              <button
                type="button"
                onClick={handlePublishArticle}
                disabled={publishing}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {publishing
                    ? "公開中..."
                    : currentUser?.role === "manager" || currentUser?.role === "admin"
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
        {/* メイン記事コンテンツ */}
        <article className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 sm:p-10 md:p-12">
          {/* ヘッダーメタ情報（スキル ＆ 複数タグ ＆ 公開状態） */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {article.skill_name ? (
              <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold px-3 py-1 rounded-lg flex items-center gap-1">
                <Tag className="w-3 h-3" />
                {article.skill_name}
              </span>
            ) : (
              <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700 text-xs font-medium px-3 py-1 rounded-lg">
                General
              </span>
            )}

            {/* 複数タグピル */}
            {article.tags && article.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {article.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/knowledge?tag=${encodeURIComponent(tag)}`}
                    className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950 dark:hover:text-indigo-300 border border-slate-200/60 dark:border-slate-700 transition"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}

            {!article.is_published && (
              <span className="bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-xs font-bold px-3 py-1 rounded-full">
                下書き（非公開）
              </span>
            )}
          </div>

          {/* タイトル */}
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight leading-snug mb-6">
            {article.title}
          </h1>

          {/* 著者情報 ＆ 日時 ＆ リアクションカウンタ */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 border-y border-slate-100 dark:border-slate-800 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shadow-xs">
                {article.author_name.slice(0, 1)}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{article.author_name}</p>
                <p className="text-xs text-slate-400 flex items-center gap-2">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> {formattedDate}
                  </span>
                </p>
              </div>
            </div>

            {/* 統計バッジ */}
            <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
              <span className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                <span>{article.views_count} 閲覧</span>
              </span>

              <button
                onClick={handleBookmark}
                title={article.has_bookmarked ? "ブックマーク解除" : "ブックマーク保存"}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition cursor-pointer ${
                  article.has_bookmarked
                    ? "bg-amber-50 border-amber-300 text-amber-600 font-bold shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-300 hover:text-amber-600"
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${
                    article.has_bookmarked ? "fill-amber-500 text-amber-500" : "text-slate-400"
                  }`}
                />
                <span>{article.has_bookmarked ? "保存済み" : "保存"}</span>
              </button>

              <button
                onClick={handleLike}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition cursor-pointer ${
                  article.has_liked
                    ? "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-bold"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300"
                } ${likeAnimating ? "scale-110" : ""}`}
              >
                <Heart
                  className={`w-4 h-4 transition-transform ${
                    article.has_liked ? "fill-rose-500 text-rose-500" : "text-slate-400"
                  }`}
                />
                <span>{article.likes_count}</span>
              </button>
            </div>
          </div>

          {/* モバイル向け目次表示（画面が小さい場合のみ） */}
          {tocItems.length > 0 && (
            <div className="block lg:hidden mb-8 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <ListTree className="w-4 h-4 text-indigo-500" />
                <span>目次</span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {tocItems.map((item) => (
                  <li
                    key={item.id}
                    style={{ paddingLeft: `${Math.max(0, item.level - 2) * 12}px` }}
                  >
                    <a
                      href={`#${item.id}`}
                      className="text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition block truncate"
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 本文 */}
          <div className="prose prose-slate dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 leading-relaxed font-sans">
            {renderMarkdown(article.content)}
          </div>

          {/* 記事下部のアクションエリア */}
          <div className="mt-14 pt-8 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center text-center">
            <p className="text-xs text-slate-500 mb-3">この記事が役に立ったら「LGTM（いいね）」や「保存」をしましょう！</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={handleLike}
                className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-sm shadow-md hover:shadow-lg transition-all transform active:scale-95 cursor-pointer ${
                  article.has_liked
                    ? "bg-gradient-to-r from-rose-500 to-pink-500 text-white ring-4 ring-rose-100 dark:ring-rose-950"
                    : "bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-rose-400 hover:text-rose-600"
                }`}
              >
                <Heart className={`w-5 h-5 ${article.has_liked ? "fill-white" : ""}`} />
                <span>{article.has_liked ? "いいね済み (LGTM)" : "いいね！(LGTM)"}</span>
                <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-black/10">
                  {article.likes_count}
                </span>
              </button>

              <button
                onClick={handleBookmark}
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm border-2 transition-all transform active:scale-95 cursor-pointer ${
                  article.has_bookmarked
                    ? "bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-800 dark:text-amber-200 shadow-md ring-4 ring-amber-100 dark:ring-amber-950"
                    : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400 hover:text-amber-600 shadow-xs"
                }`}
              >
                <Bookmark className={`w-5 h-5 ${article.has_bookmarked ? "fill-amber-500 text-amber-500" : "text-slate-400"}`} />
                <span>{article.has_bookmarked ? "ブックマーク保存中" : "ブックマークに保存"}</span>
              </button>
            </div>
          </div>

          {/* 執筆者カード */}
          <div className="mt-12 bg-slate-50/80 dark:bg-slate-900/60 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-black text-lg flex items-center justify-center shadow-xs shrink-0">
                {article.author_name.slice(0, 1)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">執筆者</p>
                  {contributorBadge && contributorBadge.tier !== "none" && (
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                        contributorBadge.tier === "evangelist"
                          ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                          : contributorBadge.tier === "specialist"
                          ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300"
                          : "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      <Award className="w-3 h-3" />
                      <span>{contributorBadge.label}</span>
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{article.author_name}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">現場での知見・Tipsをシェアしています</p>
              </div>
            </div>

            <Link
              href={`/knowledge?author_id=${article.author_id}`}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 shrink-0"
            >
              この著者の記事一覧 →
            </Link>
          </div>
        </article>

        {/* 右サイドバー: 目次 (TOC) ＆ 執筆者貢献度バッジウィジェット */}
        <aside className="hidden lg:block lg:col-span-4 space-y-6 sticky top-24 self-start">
          {/* 目次ウィジェット */}
          {tocItems.length > 0 && (
            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100">
                <ListTree className="w-4 h-4 text-indigo-600" />
                <span>目次 (Contents)</span>
                <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded font-mono">
                  {tocItems.length}
                </span>
              </div>
              <nav className="mt-3 max-h-[420px] overflow-y-auto pr-1 space-y-1 text-xs">
                {tocItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      setActiveHeadingId(item.id);
                      document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth" });
                    }}
                    style={{ paddingLeft: `${Math.max(0, item.level - 2) * 12}px` }}
                    className={`block py-1.5 px-2 rounded-lg transition leading-snug truncate ${
                      activeHeadingId === item.id
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    {item.text}
                  </a>
                ))}
              </nav>
            </div>
          )}

          {/* 執筆者貢献度バッジ ウィジェット */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100">
              <Award className="w-4 h-4 text-amber-500" />
              <span>執筆者プロフィール</span>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-black text-base flex items-center justify-center shadow-xs shrink-0">
                  {article.author_name.slice(0, 1)}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{article.author_name}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {article.author_job_type || "エンジニア"}
                  </p>
                </div>
              </div>

              {/* 執筆者貢献度称号 */}
              {contributorBadge && contributorBadge.tier !== "none" ? (
                <div
                  className={`p-3 rounded-xl border flex items-center gap-2.5 ${
                    contributorBadge.tier === "evangelist"
                      ? "bg-gradient-to-r from-amber-500/10 to-orange-500/10 border-amber-300/60 text-amber-800 dark:text-amber-200"
                      : contributorBadge.tier === "specialist"
                      ? "bg-gradient-to-r from-indigo-500/10 to-blue-500/10 border-indigo-300/60 text-indigo-800 dark:text-indigo-200"
                      : "bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border-emerald-300/60 text-emerald-800 dark:text-emerald-200"
                  }`}
                >
                  <div className="p-1.5 rounded-lg bg-white dark:bg-slate-800 shadow-2xs">
                    {contributorBadge.tier === "evangelist" ? (
                      <Flame className="w-4 h-4 text-amber-500" />
                    ) : contributorBadge.tier === "specialist" ? (
                      <Award className="w-4 h-4 text-indigo-600" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">ナレッジ貢献度バッジ</span>
                    <span className="text-xs font-black">{contributorBadge.label}</span>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                  <span>ナレッジ執筆者</span>
                </div>
              )}

              {/* 執筆統計 */}
              {contributorBadge && (
                <div className="grid grid-cols-2 gap-2 pt-2 text-center text-xs">
                  <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 border border-slate-100 dark:border-slate-750">
                    <span className="text-[11px] text-slate-400 block">公開記事数</span>
                    <span className="text-sm font-black text-slate-900 dark:text-slate-100 font-mono">
                      {contributorBadge.article_count}
                    </span>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 border border-slate-100 dark:border-slate-750">
                    <span className="text-[11px] text-slate-400 block">獲得総いいね</span>
                    <span className="text-sm font-black text-rose-600 font-mono">
                      {contributorBadge.total_likes}
                    </span>
                  </div>
                </div>
              )}

              <Link
                href={`/knowledge?author_id=${article.author_id}`}
                className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 text-center flex items-center justify-center gap-1 transition"
              >
                <span>この著者の記事をすべて見る</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
