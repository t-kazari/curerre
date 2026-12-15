"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bold,
  Edit3,
  Eye,
  FileCode,
  FileText,
  Heading,
  Image as ImageIcon,
  List,
  Loader2,
  Minus,
  Quote,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { uploadImageApi } from "@/lib/api/uploads";
import { getErrorMessage } from "@/lib/errors";
import { useToast } from "@/context/ToastContext";
import { MarkdownRenderer } from "./MarkdownRenderer";

export type MarkdownEditorViewMode = "split" | "edit" | "preview";

export interface MarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  viewerId?: number;
  variant?: "full" | "compact";
  viewMode?: MarkdownEditorViewMode;
  placeholder?: string;
  previewHeader?: React.ReactNode;
  onError?: (message: string) => void;
  rows?: number;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function MarkdownEditor({
  value,
  onChange,
  viewerId,
  variant = "full",
  viewMode = "split",
  placeholder,
  previewHeader,
  onError,
  rows = 16,
}: MarkdownEditorProps) {
  const { showToast } = useToast();
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const reportError = (msg: string) => {
    if (onError) {
      onError(msg);
    } else {
      showToast(msg, "error");
    }
  };

  const insertText = (before: string, after = "", defaultText = "") => {
    const textarea = textareaRef.current;
    const currentText = valueRef.current || "";
    if (!textarea) {
      const next = `${currentText}\n${before}${defaultText}${after}`;
      valueRef.current = next;
      onChange(next);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = currentText.substring(start, end) || defaultText;
    const next =
      currentText.substring(0, start) +
      before +
      selectedText +
      after +
      currentText.substring(end);

    valueRef.current = next;
    onChange(next);

    window.setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + selectedText.length
      );
    }, 0);
  };

  const handleUploadImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      reportError("画像ファイル（PNG, JPG, GIF, WebP等）を選択してください");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reportError(
        `画像サイズが上限（10MB）を超えています（${(
          file.size /
          (1024 * 1024)
        ).toFixed(1)}MB）`
      );
      return;
    }

    const textarea = textareaRef.current;
    const currentText = valueRef.current || "";
    const start = textarea ? textarea.selectionStart : currentText.length;
    const end = textarea ? textarea.selectionEnd : currentText.length;

    const safeName = file.name ? file.name.replace(/[\[\]]/g, "") : "image";
    const uploadToken = `__UPLOADING_${Date.now()}_${Math.random()
      .toString(36)
      .substring(2, 7)}__`;
    const placeholderMd = `\n\n![アップロード中: ${safeName}...](${uploadToken})\n\n`;

    const withPlaceholder =
      currentText.substring(0, start) +
      placeholderMd +
      currentText.substring(end);
    valueRef.current = withPlaceholder;
    onChange(withPlaceholder);

    setIsUploading(true);
    try {
      const res = await uploadImageApi(file, viewerId);
      const markdownImage = `\n\n![${safeName}](${res.url})\n\n`;
      const latest = valueRef.current || "";
      const replaced = latest.includes(uploadToken)
        ? latest.replace(
            new RegExp(`\\n*!\\[[^\\]]*\\]\\(${uploadToken}\\)\\n*`, "g"),
            markdownImage
          )
        : latest + markdownImage;
      valueRef.current = replaced;
      onChange(replaced);
    } catch (err: unknown) {
      const latest = valueRef.current || "";
      const cleaned = latest.replace(
        new RegExp(`\\n*!\\[[^\\]]*\\]\\(${uploadToken}\\)\\n*`, "g"),
        "\n"
      );
      valueRef.current = cleaned;
      onChange(cleaned);
      reportError(getErrorMessage(err, "画像のアップロードに失敗しました"));
    } finally {
      setIsUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleUploadImageFile(file);
          return;
        }
      }
    }
  };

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
          void handleUploadImageFile(files[i]);
          return;
        }
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleUploadImageFile(file);
      e.target.value = "";
    }
  };

  // ========================================================
  // コンパクトモード（コース単元エディタ等の埋め込み 5:5 エディタ）
  // ========================================================
  if (variant === "compact") {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <div>
          <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Markdown本文エディタ
            </label>
            <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => insertText("## ", "", "テキスト")}
                title="大見出し (##)"
                className="px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs rounded transition-colors cursor-pointer"
              >
                H2
              </button>
              <button
                type="button"
                onClick={() => insertText("### ", "", "テキスト")}
                title="中見出し (###)"
                className="px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs rounded transition-colors cursor-pointer"
              >
                H3
              </button>
              <button
                type="button"
                onClick={() => insertText("**", "**", "テキスト")}
                title="太字 (**bold**)"
                className="px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs rounded transition-colors font-serif cursor-pointer"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertText("- ", "", "テキスト")}
                title="箇条書き (- )"
                className="px-1.5 py-0.5 text-[10px] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs rounded transition-colors cursor-pointer"
              >
                •リスト
              </button>
              <button
                type="button"
                onClick={() => insertText("```\n", "\n```", "テキスト")}
                title="コードブロック (```)"
                className="px-1.5 py-0.5 text-[10px] font-mono text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs rounded transition-colors cursor-pointer"
              >
                &lt;/&gt;
              </button>
              <button
                type="button"
                onClick={() => insertText("> ", "", "テキスト")}
                title="引用 (> )"
                className="px-1.5 py-0.5 text-[10px] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs rounded transition-colors cursor-pointer"
              >
                &ldquo;引用
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                title="画像・スクリーンショットを挿入（ドラッグ＆ドロップ、Ctrl+V対応）"
                className="px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded transition-colors flex items-center gap-1 cursor-pointer"
              >
                {isUploading ? (
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-2.5 h-2.5" />
                )}
                <span>{isUploading ? "..." : "画像"}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </div>

          <div className="relative flex flex-col">
            <textarea
              ref={textareaRef}
              rows={rows}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onPaste={handlePaste}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              style={{ color: "#f8fafc", backgroundColor: "#0f172a" }}
              className="w-full p-3.5 text-xs font-mono border border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 bg-slate-900 text-slate-100 placeholder-slate-500 caret-white selection:bg-indigo-600 selection:text-white leading-relaxed"
              placeholder={
                placeholder ||
                "# 見出しや教材の内容をMarkdownで入力してください...（画像ドラッグ＆ドロップやCtrl+V貼り付け対応）"
              }
            />
            {isDragging && (
              <div className="absolute inset-0 z-20 bg-indigo-950/90 backdrop-blur-xs border-2 border-dashed border-indigo-400 rounded-2xl flex flex-col items-center justify-center text-white pointer-events-none transition-all">
                <UploadCloud className="w-10 h-10 text-indigo-300 animate-bounce mb-2" />
                <p className="text-sm font-bold text-indigo-100">
                  ここに画像をドロップしてアップロード
                </p>
                <p className="text-[11px] text-indigo-300">
                  PNG, JPG, GIF, WebP（最大10MB）
                </p>
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            リアルタイム・ライブプレビュー
          </label>
          <div className="h-[345px] overflow-y-auto p-4 border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900/60 shadow-inner">
            <MarkdownRenderer
              content={value}
              variant="compact"
              emptyPlaceholder="本文が空です"
            />
          </div>
        </div>
      </div>
    );
  }

  // ========================================================
  // フルモード（技術記事エディタ等の分割・切替エディタ）
  // ========================================================
  return (
    <>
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
            insertText(
              "```typescript\n",
              "\n```\n",
              '// ここにコードを記述\nconst greeting = "Hello World";'
            )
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
          onChange={handleFileChange}
        />
      </div>

      {/* メインエディタエリア (分割 / フルエディタ / プレビュー) */}
      <div className="flex-1 flex overflow-hidden">
        {(viewMode === "split" || viewMode === "edit") && (
          <div
            className={`flex flex-col border-r border-slate-200 dark:border-slate-800 ${
              viewMode === "split" ? "w-full md:w-1/2" : "w-full"
            }`}
          >
            <div className="bg-slate-800 px-4 py-1.5 text-[11px] font-mono font-bold text-slate-300 flex items-center justify-between border-b border-slate-700">
              <span className="flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-indigo-400" />
                MARKDOWN エディタ（画像D&D / Ctrl+V貼り付け対応）
              </span>
              <span className="text-slate-400">{value.length} 文字</span>
            </div>
            <div className="relative flex-1 flex flex-col">
              <textarea
                ref={textareaRef}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onPaste={handlePaste}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                placeholder={
                  placeholder ||
                  "Markdown形式で技術記事を記述してください...（画像をドラッグ＆ドロップまたはCtrl+Vで貼り付け可能）"
                }
                style={{
                  color: "#f8fafc",
                  backgroundColor: "#0f172a",
                }}
                className="flex-1 p-5 font-mono text-xs sm:text-sm leading-relaxed resize-none focus:outline-none selection:bg-indigo-500/40"
              />

              {isDragging && (
                <div className="absolute inset-0 z-20 bg-indigo-950/90 backdrop-blur-xs border-2 border-dashed border-indigo-400 flex flex-col items-center justify-center text-white pointer-events-none transition-all">
                  <UploadCloud className="w-12 h-12 text-indigo-300 animate-bounce mb-3" />
                  <p className="text-base font-bold text-indigo-100">
                    ここに画像をドロップしてアップロード
                  </p>
                  <p className="text-xs text-indigo-300 mt-1">
                    PNG, JPG, GIF, WebP（最大10MB）に対応
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {(viewMode === "split" || viewMode === "preview") && (
          <div
            className={`flex flex-col bg-white dark:bg-[#121824] overflow-y-auto ${
              viewMode === "split" ? "hidden md:flex md:w-1/2" : "w-full"
            }`}
          >
            <div className="bg-slate-100 dark:bg-slate-800 px-4 py-1.5 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between border-b border-slate-200 dark:border-slate-700">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                リアルタイムプレビュー
              </span>
              <span className="text-slate-400 text-[10px]">即時レンダリング</span>
            </div>
            <div className="p-6 sm:p-8 prose prose-slate max-w-none flex-1">
              {previewHeader}
              <MarkdownRenderer content={value} variant="preview" />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
