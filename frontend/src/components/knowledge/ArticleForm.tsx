"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { SkillCategory } from "@/lib/api";
import {
  ArrowLeft,
  Save,
  Eye,
  Edit3,
  Columns,
  Sparkles,
  Tag,
  AlertCircle,
  X,
} from "lucide-react";
import { getErrorMessage } from "@/lib/errors";
import { MarkdownEditor } from "@/components/shared/MarkdownEditor";

interface ArticleFormProps {
  initialData?: {
    id?: number;
    title: string;
    content: string;
    skill_id?: number | null;
    tags?: string[];
    is_published: boolean;
  };
  categories: SkillCategory[];
  isEditing?: boolean;
  onSubmit: (data: {
    title: string;
    content: string;
    skill_id?: number;
    tags?: string[];
    is_published: boolean;
  }) => Promise<number | void>;
}

export default function ArticleForm({
  initialData,
  categories,
  isEditing = false,
  onSubmit,
}: ArticleFormProps) {
  const router = useRouter();
  const { currentUser } = useCurrentUser();

  const DEFAULT_CONTENT = [
    "## 概要",
    "ここに記事の概要や目的を記載します。",
    "",
    "## 解決した課題・背景",
    "どのようなエラーや仕様課題に直面したか、背景をまとめます。",
    "",
    "## 実装例・手順",
    "```typescript",
    "// ここにサンプルコードを記述します",
    "export const example = () => {",
    '  console.log("Hello Currere!");',
    "};",
    "```",
    "",
    "## まとめ・Tips",
    "- 重要な注意点やパフォーマンス考慮事項",
    "- 参考リンクや公式ドキュメント",
  ].join("\n");

  const [title, setTitle] = useState(initialData?.title || "");
  const [content, setContent] = useState(initialData?.content || DEFAULT_CONTENT);
  const [skillId, setSkillId] = useState<number | undefined>(
    initialData?.skill_id || undefined
  );
  const [tags, setTags] = useState<string[]>(initialData?.tags || []);
  const [tagInput, setTagInput] = useState<string>("");
  const [isPublished, setIsPublished] = useState<boolean>(
    initialData ? initialData.is_published : true
  );

  const [viewMode, setViewMode] = useState<"split" | "edit" | "preview">("split");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const POPULAR_TAG_SUGGESTIONS = [
    "React",
    "Next.js",
    "TypeScript",
    "Python",
    "FastAPI",
    "Docker",
    "SQLAlchemy",
    "CI/CD",
    "インフラ",
    "UI/UX",
  ];

  const handleAddTag = (tagToAdd: string) => {
    const clean = tagToAdd.trim().replace(/^#/, "").trim();
    if (clean && !tags.includes(clean) && tags.length < 8) {
      setTags([...tags, clean]);
    }
    setTagInput("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (tagInput.trim()) {
        handleAddTag(tagInput);
      }
    } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags(tags.slice(0, -1));
    }
  };

  const allSkills = categories.flatMap((cat) => cat.skills);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage("記事タイトルを入力してください");
      return;
    }
    if (!content.trim()) {
      setErrorMessage("記事の本文を入力してください");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      const result = await onSubmit({
        title: title.trim(),
        content: content.trim(),
        skill_id: skillId || undefined,
        tags: tags,
        is_published: isPublished,
      });
      if (typeof result === "number") {
        router.push(`/knowledge/articles/${result}`);
      } else {
        router.push("/knowledge");
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, "記事の保存に失敗しました"));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="min-h-screen bg-slate-100 dark:bg-[#0b0f17] flex flex-col">
      {/* トップヘッダー */}
      <header className="bg-white dark:bg-[#0e131f] border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 sticky top-0 z-30 flex items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/knowledge"
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>{isEditing ? "記事を編集" : "新規技術記事を執筆"}</span>
            </h1>
            <p className="text-[11px] text-slate-500 hidden sm:block">
              社内の仲間に役立つ知見やTipsをMarkdownで共有しましょう
            </p>
          </div>
        </div>

        {/* 表示切替 ＆ 保存ボタン */}
        <div className="flex items-center gap-2.5">
          {/* デスクトップ用表示モード切替 */}
          <div className="hidden md:flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className={`px-3 py-1 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                viewMode === "split"
                  ? "bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              <span>分割表示</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("edit")}
              className={`px-3 py-1 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                viewMode === "edit"
                  ? "bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>編集のみ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              className={`px-3 py-1 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                viewMode === "preview"
                  ? "bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>プレビュー</span>
            </button>
          </div>

          {/* モバイル用タブ切替 */}
          <div className="flex md:hidden items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setViewMode(viewMode === "edit" ? "preview" : "edit")}
              className="px-3 py-1 rounded-lg font-bold bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs"
            >
              {viewMode === "edit" ? "プレビュー表示" : "エディタに戻る"}
            </button>
          </div>

          {/* 公開ステータスセレクタ */}
          <select
            value={isPublished ? "public" : "draft"}
            onChange={(e) => setIsPublished(e.target.value === "public")}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="public">公開する</option>
            <option value="draft">下書き保存</option>
          </select>

          {/* 保存実行ボタン */}
          <button
            type="submit"
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold px-4 py-1.5 rounded-xl shadow-xs transition flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
          >
            {saving ? (
              <span className="inline-block animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? "保存中..." : isPublished ? "投稿・保存" : "下書き保存"}</span>
          </button>
        </div>
      </header>

      {/* エラーメッセージ */}
      {errorMessage && (
        <div className="bg-rose-50 border-b border-rose-200 px-6 py-2.5 text-xs text-rose-700 font-bold flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* メタ情報入力フォーム（タイトル ＆ スキル選択） */}
      <div className="bg-white dark:bg-[#121824] border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 py-4 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* タイトル入力 */}
          <input
            type="text"
            placeholder="記事のタイトルを入力（例: Dockerコンテナ軽量化の実践Tips 5選）"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="flex-1 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />

          {/* スキル紐づけ */}
          <div className="flex items-center gap-2 shrink-0">
            <Tag className="w-4 h-4 text-slate-400 hidden sm:block" />
            <select
              value={skillId || ""}
              onChange={(e) =>
                setSkillId(e.target.value ? Number(e.target.value) : undefined)
              }
              className="text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-full sm:w-auto"
            >
              <option value="">関連スキルを選択（任意）</option>
              {allSkills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 複数タグ設定 */}
        <div className="max-w-7xl mx-auto mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-indigo-500" />
              <span>タグ:</span>
            </span>

            {/* 選択中タグピル */}
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold"
              >
                <span>#{tag}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-200 transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {/* タグ入力欄 */}
            {tags.length < 8 && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="タグを入力 (Enterで追加)"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  className="text-xs px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500 min-w-[180px]"
                />
                {tagInput.trim() && (
                  <button
                    type="button"
                    onClick={() => handleAddTag(tagInput)}
                    className="px-2.5 py-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition cursor-pointer"
                  >
                    追加
                  </button>
                )}
              </div>
            )}
          </div>

          {/* おすすめサジェスト */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span className="text-slate-500 font-medium">おすすめ:</span>
            {POPULAR_TAG_SUGGESTIONS.filter((s) => !tags.includes(s)).slice(0, 7).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleAddTag(s)}
                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-900/40 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700/60 transition cursor-pointer"
              >
                +{s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 共通 Markdown エディタ＆リアルタイムプレビュー */}
      <MarkdownEditor
        value={content}
        onChange={setContent}
        viewerId={currentUser?.id}
        variant="full"
        viewMode={viewMode}
        onError={(msg) => setErrorMessage(msg)}
        previewHeader={
          title.trim() ? (
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
              {title}
            </h1>
          ) : (
            <div className="text-slate-300 dark:text-slate-600 italic text-xl font-bold mb-6">
              （タイトル未入力）
            </div>
          )
        }
      />
    </form>
  );
}
