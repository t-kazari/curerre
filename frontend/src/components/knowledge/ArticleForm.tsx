"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { SkillCategory, uploadImageApi } from "@/lib/api";
import {
  ArrowLeft,
  Save,
  Eye,
  Edit3,
  Columns,
  Code,
  Heading,
  Bold,
  List,
  Quote,
  Minus,
  Sparkles,
  Tag,
  CheckCircle2,
  FileCode,
  Image as ImageIcon,
  Loader2,
  UploadCloud,
  AlertCircle,
  X,
} from "lucide-react";
import CodeBlock from "@/components/CodeBlock";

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
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  // ツールバーによるマークダウン記法挿入
  const insertText = (before: string, after: string = "", placeholder: string = "") => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = content.substring(start, end) || placeholder;

    const newText =
      content.substring(0, start) +
      before +
      selectedText +
      after +
      content.substring(end);

    setContent(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + selectedText.length
      );
    }, 0);
  };

  // 画像アップロード処理共通関数
  const handleUploadImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMessage("画像ファイル（PNG, JPG, GIF, WebP等）を選択してください");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage(`画像サイズが上限（10MB）を超えています（${(file.size / (1024 * 1024)).toFixed(1)}MB）`);
      return;
    }

    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : content.length;
    const end = textarea ? textarea.selectionEnd : content.length;

    const safeName = file.name ? file.name.replace(/[\[\]]/g, "") : "image";
    const uploadToken = `__UPLOADING_${Date.now()}_${Math.random().toString(36).substring(2, 7)}__`;
    const placeholder = `\n\n![アップロード中: ${safeName}...](${uploadToken})\n\n`;
    const textBefore = content.substring(0, start);
    const textAfter = content.substring(end);
    setContent(textBefore + placeholder + textAfter);

    setIsUploading(true);
    setErrorMessage(null);

    try {
      const res = await uploadImageApi(file, currentUser?.id);
      const markdownImage = `\n\n![${safeName}](${res.url})\n\n`;
      setContent((prev) => {
        if (prev.includes(uploadToken)) {
          return prev.replace(new RegExp(`\\n*!\\[[^\\]]*\\]\\(${uploadToken}\\)\\n*`, "g"), markdownImage);
        }
        return prev + markdownImage;
      });
    } catch (err: any) {
      setContent((prev) => prev.replace(new RegExp(`\\n*!\\[[^\\]]*\\]\\(${uploadToken}\\)\\n*`, "g"), "\n"));
      setErrorMessage(err.message || "画像のアップロードに失敗しました");
    } finally {
      setIsUploading(false);
    }
  };

  // クリップボードからの画像貼り付け（Ctrl+V）
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleUploadImageFile(file);
          return;
        }
      }
    }
  };

  // ドラッグ＆ドロップ対応
  const handleDragOver = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        if (files[i].type.startsWith("image/")) {
          handleUploadImageFile(files[i]);
          return;
        }
      }
    }
  };

  // インラインテキストパース（プレビュー用）
  const renderInlineText = (text: string) => {
    const parts: React.ReactNode[] = [];
    let key = 0;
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
            className="inline-block max-h-64 rounded-lg border border-slate-200 my-1 align-middle"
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

  // プレビュー用 Markdown レンダラー
  const renderPreview = (markdownText: string) => {
    const lines = markdownText.split("\n");
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeBlockContent: string[] = [];
    let codeLanguage = "";
    let key = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        if (inCodeBlock) {
          elements.push(
            <CodeBlock
              key={key++}
              code={codeBlockContent.join("\n")}
              language={codeLanguage}
            />
          );
          codeBlockContent = [];
          codeLanguage = "";
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeLanguage = trimmed.replace("```", "").trim();
        }
        continue;
      }

      if (inCodeBlock) {
        codeBlockContent.push(line);
        continue;
      }

      // 画像記法 ![alt](url) の単独ブロックパース
      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        const alt = imgMatch[1];
        const src = imgMatch[2];
        elements.push(
          <figure key={key++} className="my-5 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt || "記事画像"}
              className="max-h-[460px] max-w-full rounded-xl border border-slate-200 shadow-sm object-contain bg-slate-50"
            />
            {alt && (
              <figcaption className="text-xs text-slate-500 mt-1.5 text-center font-medium">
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
          <figure key={key++} className="my-5 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="記事画像"
              className="max-h-[460px] max-w-full rounded-xl border border-slate-200 shadow-sm object-contain bg-slate-50"
            />
          </figure>
        );
        continue;
      }

      if (line.startsWith("# ")) {
        elements.push(
          <h1 key={key++} className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-6 mb-3 pb-2 border-b border-slate-200">
            {line.replace("# ", "")}
          </h1>
        );
      } else if (line.startsWith("## ")) {
        elements.push(
          <h2 key={key++} className="text-xl font-bold text-slate-800 dark:text-slate-200 mt-6 mb-3 flex items-center gap-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full inline-block" />
            {line.replace("## ", "")}
          </h2>
        );
      } else if (line.startsWith("### ")) {
        elements.push(
          <h3 key={key++} className="text-base font-bold text-slate-800 dark:text-slate-200 mt-4 mb-2">
            {line.replace("### ", "")}
          </h3>
        );
      } else if (line.startsWith("- ")) {
        elements.push(
          <li key={key++} className="ml-5 text-slate-700 text-sm leading-relaxed list-disc my-1">
            {renderInlineText(line.replace("- ", ""))}
          </li>
        );
      } else if (line.startsWith("> ")) {
        elements.push(
          <blockquote key={key++} className="my-3 p-3 border-l-4 border-indigo-500 bg-indigo-50/50 rounded-r-lg text-slate-700 italic text-sm">
            {renderInlineText(line.replace("> ", ""))}
          </blockquote>
        );
      } else if (line.trim() === "---") {
        elements.push(<hr key={key++} className="my-6 border-slate-200" />);
      } else if (line.trim() !== "") {
        elements.push(
          <p key={key++} className="my-2.5 text-slate-700 text-sm leading-relaxed">
            {renderInlineText(line)}
          </p>
        );
      }
    }

    if (inCodeBlock && codeBlockContent.length > 0) {
      elements.push(
        <CodeBlock
          key={key++}
          code={codeBlockContent.join("\n")}
          language={codeLanguage}
        />
      );
    }

    return elements;
  };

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
    } catch (e: any) {
      setErrorMessage(e.message || "記事の保存に失敗しました");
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

      {/* クイックMarkdownツールバー */}
      <div className="bg-slate-900 text-slate-300 px-4 sm:px-6 py-2 flex items-center gap-1 overflow-x-auto text-xs border-b border-slate-800">
        <span className="text-slate-400 font-bold mr-2 shrink-0 flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" /> クイック挿入:
        </span>
        <button
          type="button"
          onClick={() => insertText("## ", "\n", "大見出し")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Heading className="w-3.5 h-3.5 text-indigo-400" /> H2 見出し
        </button>
        <button
          type="button"
          onClick={() => insertText("### ", "\n", "小見出し")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition shrink-0 cursor-pointer"
        >
          H3 見出し
        </button>
        <button
          type="button"
          onClick={() => insertText("**", "**", "強調テキスト")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Bold className="w-3.5 h-3.5" /> 太字
        </button>
        <button
          type="button"
          onClick={() => insertText("- ", "\n", "リスト項目")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <List className="w-3.5 h-3.5" /> 箇条書き
        </button>
        <button
          type="button"
          onClick={() => insertText("`", "`", "code")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition shrink-0 font-mono text-[11px] cursor-pointer"
        >
          `code`
        </button>
        <button
          type="button"
          onClick={() =>
            insertText("```typescript\n", "\n```\n", '// ここにコードを記述\nconst greeting = "Hello World";')
          }
          className="px-2.5 py-1 rounded bg-indigo-950/80 border border-indigo-700/60 hover:bg-indigo-900 text-indigo-300 transition flex items-center gap-1 shrink-0 cursor-pointer font-mono text-[11px]"
        >
          <FileCode className="w-3.5 h-3.5" /> コードブロック
        </button>
        <button
          type="button"
          onClick={() => insertText("> ", "\n", "引用文")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Quote className="w-3.5 h-3.5" /> 引用
        </button>
        <button
          type="button"
          onClick={() => insertText("\n---\n", "", "")}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-white transition flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" /> 区切り線
        </button>

        {/* 画像アップロードボタン */}
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="px-2.5 py-1 rounded bg-indigo-950/90 border border-indigo-700/80 hover:bg-indigo-900 text-indigo-200 hover:text-white transition flex items-center gap-1.5 shrink-0 cursor-pointer font-sans text-xs"
          title="画像・スクリーンショットを挿入（ドラッグ＆ドロップ、Ctrl+V貼り付け対応）"
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-300" />
          ) : (
            <ImageIcon className="w-3.5 h-3.5 text-indigo-300" />
          )}
          <span>{isUploading ? "アップロード中..." : "画像挿入"}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              handleUploadImageFile(file);
              e.target.value = "";
            }
          }}
        />
      </div>

      {/* メインエディタエリア (分割 / フルエディタ / プレビュー) */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左: エディタ入力 */}
        {(viewMode === "split" || viewMode === "edit") && (
          <div
            className={`flex flex-col border-r border-slate-250 ${
              viewMode === "split" ? "w-full md:w-1/2" : "w-full"
            }`}
          >
            <div className="bg-slate-800 px-4 py-1.5 text-[11px] font-mono font-bold text-slate-300 flex items-center justify-between border-b border-slate-700">
              <span className="flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-indigo-400" />
                MARKDOWN エディタ（画像D&D / Ctrl+V貼り付け対応）
              </span>
              <span className="text-slate-400">{content.length} 文字</span>
            </div>
            <div className="relative flex-1 flex flex-col">
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onPaste={handlePaste}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                placeholder="Markdown形式で技術記事を記述してください...（画像をドラッグ＆ドロップまたはCtrl+Vで貼り付け可能）"
                style={{
                  color: "#f8fafc",
                  backgroundColor: "#0f172a",
                }}
                className="flex-1 p-5 font-mono text-xs sm:text-sm leading-relaxed resize-none focus:outline-none selection:bg-indigo-500/40"
              />

              {/* ドラッグ＆ドロップ時の視覚的オーバーレイ */}
              {isDragging && (
                <div className="absolute inset-0 z-20 bg-indigo-950/90 backdrop-blur-xs border-2 border-dashed border-indigo-400 flex flex-col items-center justify-center text-white pointer-events-none transition-all">
                  <UploadCloud className="w-12 h-12 text-indigo-300 animate-bounce mb-3" />
                  <p className="text-base font-bold text-indigo-100">ここに画像をドロップしてアップロード</p>
                  <p className="text-xs text-indigo-300 mt-1">PNG, JPG, GIF, WebP（最大10MB）に対応</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 右: リアルタイムプレビュー */}
        {(viewMode === "split" || viewMode === "preview") && (
          <div
            className={`flex flex-col bg-white dark:bg-[#121824] overflow-y-auto ${
              viewMode === "split" ? "hidden md:flex md:w-1/2" : "w-full"
            }`}
          >
            <div className="bg-slate-100 dark:bg-slate-800 px-4 py-1.5 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between border-b border-slate-200 dark:border-slate-700">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-indigo-600" />
                リアルタイムプレビュー
              </span>
              <span className="text-slate-400 text-[10px]">即時レンダリング</span>
            </div>
            <div className="p-6 sm:p-8 prose prose-slate max-w-none flex-1">
              {title.trim() ? (
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
                  {title}
                </h1>
              ) : (
                <div className="text-slate-300 italic text-xl font-bold mb-6">
                  （タイトル未入力）
                </div>
              )}
              {renderPreview(content)}
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
