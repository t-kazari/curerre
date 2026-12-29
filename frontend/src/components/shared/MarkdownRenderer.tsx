"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import CodeBlock from "@/components/CodeBlock";

export type MarkdownVariant = "article" | "lesson" | "preview" | "compact";

export interface MarkdownRendererProps {
  content: string;
  variant?: MarkdownVariant;
  enableHeadingIds?: boolean;
  showCodeCopyHeader?: boolean;
  onCodeCopied?: () => void;
  emptyPlaceholder?: string;
  className?: string;
}

/**
 * インライン修飾（![alt](url) / `code` / **bold**）の共通パーサ
 */
export function renderInlineMarkdown(
  text: string,
  variant: MarkdownVariant = "article"
): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let key = 0;

  const regex = /(!\[(.*?)\]\((.*?)\)|`[^`]+`|\*\*[^*]+\*\*)/g;
  let match: RegExpExecArray | null;
  let lastIndex = 0;

  const inlineImgClass =
    variant === "compact"
      ? "inline-block max-h-60 rounded-xl border border-slate-200 dark:border-slate-700 my-1 align-middle shadow-xs bg-slate-50 dark:bg-slate-900 object-contain"
      : variant === "preview"
        ? "inline-block max-h-64 rounded-lg border border-slate-200 dark:border-slate-700 my-1 align-middle"
        : "inline-block max-h-80 rounded-xl border border-slate-200 dark:border-slate-700 my-2 align-middle shadow-xs";

  const codeSizeClass = variant === "compact" ? "text-[11px]" : "text-[13px]";

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    const val = match[0];
    if (val.startsWith("![") && val.endsWith(")")) {
      const alt = match[2] || "画像";
      const src = match[3] || "";
      parts.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img key={key++} src={src} alt={alt} className={inlineImgClass} />
      );
    } else if (val.startsWith("`") && val.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className={`px-1.5 py-0.5 mx-0.5 bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 rounded-md font-mono ${codeSizeClass} border border-slate-200 dark:border-slate-700 font-semibold`}
        >
          {val.slice(1, -1)}
        </code>
      );
    } else if (val.startsWith("**") && val.endsWith("**")) {
      parts.push(
        <strong
          key={key++}
          className="font-bold text-slate-900 dark:text-slate-100"
        >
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
}

export function MarkdownRenderer({
  content,
  variant = "article",
  enableHeadingIds = false,
  showCodeCopyHeader = false,
  onCodeCopied,
  emptyPlaceholder,
  className = "",
}: MarkdownRendererProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (!content) {
    if (emptyPlaceholder) {
      return (
        <p className="text-slate-400 dark:text-slate-500 italic text-xs">
          {emptyPlaceholder}
        </p>
      );
    }
    return null;
  }

  const handleCopyCode = (code: string, blockIdx: number) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedIndex(blockIdx);
    onCodeCopied?.();
    window.setTimeout(() => setCopiedIndex(null), 2000);
  };

  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBlockContent: string[] = [];
  let codeLanguage = "";
  let codeBlockCounter = 0;
  let headingIndex = 0;
  let key = 0;

  const isCompact = variant === "compact";
  const isArticle = variant === "article";
  const isLesson = variant === "lesson";

  const figureMaxH = isCompact
    ? "max-h-60"
    : variant === "preview"
      ? "max-h-[460px]"
      : isLesson
        ? "max-h-[480px]"
        : "max-h-[540px]";

  const figureMargin = isCompact ? "my-4" : isArticle ? "my-6" : "my-5";
  const defaultAlt = isLesson || isCompact ? "教材画像" : "記事画像";

  const renderCodeBlockElement = (codeString: string, lang: string) => {
    if (!showCodeCopyHeader) {
      return <CodeBlock key={key++} code={codeString} language={lang} />;
    }
    const currentIdx = codeBlockCounter++;
    return (
      <div key={key++} className="my-5 relative group">
        <div className="flex items-center justify-between px-4 py-2 bg-slate-800 rounded-t-xl text-xs font-mono text-slate-400 border-b border-slate-700">
          <span className="font-bold text-slate-300">{lang || "code"}</span>
          <button
            type="button"
            onClick={() => handleCopyCode(codeString, currentIdx)}
            className="flex items-center gap-1 hover:text-white transition cursor-pointer"
          >
            {copiedIndex === currentIdx ? (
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
        <CodeBlock code={codeString} language={lang} />
      </div>
    );
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      if (inCodeBlock) {
        elements.push(
          renderCodeBlockElement(codeBlockContent.join("\n"), codeLanguage)
        );
        codeBlockContent = [];
        codeLanguage = "";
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

    // 単独画像ブロック ![alt](url)
    const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1];
      const src = imgMatch[2];
      elements.push(
        <figure
          key={key++}
          className={`${figureMargin} flex flex-col items-center`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt || defaultAlt}
            className={`${figureMaxH} max-w-full rounded-2xl border border-slate-200 dark:border-slate-800 shadow-md object-contain bg-slate-50 dark:bg-slate-900`}
          />
          {alt && (
            <figcaption
              className={`${
                isCompact ? "text-[11px] mt-1" : "text-xs mt-1.5"
              } text-slate-500 dark:text-slate-400 text-center font-medium`}
            >
              {alt}
            </figcaption>
          )}
        </figure>
      );
      continue;
    }

    // 画像URL単独行フォールバック
    const bareUrlMatch = trimmed.match(
      /^\(?https?:\/\/[^\s)]+\.(png|jpe?g|gif|webp)\)?$/i
    );
    if (bareUrlMatch) {
      const src = trimmed.replace(/^\(|\)$/g, "");
      elements.push(
        <figure
          key={key++}
          className={`${figureMargin} flex flex-col items-center`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={defaultAlt}
            className={`${figureMaxH} max-w-full rounded-2xl border border-slate-200 dark:border-slate-800 shadow-md object-contain bg-slate-50 dark:bg-slate-900`}
          />
        </figure>
      );
      continue;
    }

    // 見出し
    if (line.startsWith("# ")) {
      const id = enableHeadingIds ? `heading-${headingIndex++}` : undefined;
      elements.push(
        <h1
          key={key++}
          id={id}
          className={
            isCompact
              ? "text-xl font-extrabold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2 mt-4"
              : isArticle
                ? "text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mt-10 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800 scroll-mt-24"
                : "text-2xl font-black text-slate-900 dark:text-slate-100 mt-6 mb-4 pb-2 border-b border-slate-200 dark:border-slate-800"
          }
        >
          {line.replace("# ", "")}
        </h1>
      );
    } else if (line.startsWith("## ")) {
      const id = enableHeadingIds ? `heading-${headingIndex++}` : undefined;
      const barColor = isLesson ? "bg-blue-600" : "bg-indigo-600";
      elements.push(
        <h2
          key={key++}
          id={id}
          className={
            isCompact
              ? "text-lg font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1 mt-3"
              : isArticle
                ? "text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-200 mt-8 mb-4 flex items-center gap-2.5 scroll-mt-24"
                : "text-xl font-bold text-slate-800 dark:text-slate-200 mt-6 mb-3 flex items-center gap-2"
          }
        >
          {!isCompact && (
            <span
              className={`${
                isArticle ? "w-2 h-6" : "w-1.5 h-5"
              } ${barColor} rounded-full inline-block shrink-0`}
            />
          )}
          {line.replace("## ", "")}
        </h2>
      );
    } else if (line.startsWith("### ")) {
      const id = enableHeadingIds ? `heading-${headingIndex++}` : undefined;
      elements.push(
        <h3
          key={key++}
          id={id}
          className={
            isCompact
              ? "text-base font-bold text-slate-800 dark:text-slate-200 mt-2"
              : isArticle
                ? "text-lg font-bold text-slate-800 dark:text-slate-200 mt-6 mb-3 flex items-center gap-2 scroll-mt-24"
                : "text-base font-bold text-slate-800 dark:text-slate-200 mt-4 mb-2"
          }
        >
          {isArticle && (
            <span className="w-1.5 h-4 bg-indigo-400 rounded-full inline-block shrink-0" />
          )}
          {line.replace("### ", "")}
        </h3>
      );
    } else if (line.startsWith("- ")) {
      elements.push(
        <li
          key={key++}
          className={
            isCompact
              ? "text-slate-700 dark:text-slate-300 ml-4 list-disc text-xs my-0.5"
              : isArticle
                ? "ml-6 text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed list-disc my-1"
                : "ml-5 text-slate-700 dark:text-slate-300 text-sm leading-relaxed list-disc my-1"
          }
        >
          {renderInlineMarkdown(line.replace("- ", ""), variant)}
        </li>
      );
    } else if (line.startsWith("> ")) {
      elements.push(
        <blockquote
          key={key++}
          className={
            isCompact
              ? "border-l-4 border-indigo-400 pl-3 py-1 my-2 bg-indigo-50/50 dark:bg-indigo-950/30 text-slate-700 dark:text-slate-300 text-xs italic rounded-r"
              : "my-4 p-4 border-l-4 border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-r-xl text-slate-700 dark:text-slate-300 italic text-sm sm:text-base"
          }
        >
          {renderInlineMarkdown(line.replace("> ", ""), variant)}
        </blockquote>
      );
    } else if (line.startsWith("|") && line.endsWith("|")) {
      const cols = line
        .split("|")
        .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
      const isHeader = lines[i + 1]?.includes("---");
      if (line.includes("---")) continue;

      elements.push(
        <div key={key++} className="overflow-x-auto my-2">
          <div
            style={{
              gridTemplateColumns: `repeat(${Math.max(cols.length, 1)}, minmax(0, 1fr))`,
            }}
            className={`grid gap-2 p-2 text-xs rounded ${
              isHeader
                ? "bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-200 border-b border-slate-300 dark:border-slate-700"
                : "border-b border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            {cols.map((col, cIdx) => (
              <span key={cIdx} className="px-2">
                {renderInlineMarkdown(col.trim(), variant)}
              </span>
            ))}
          </div>
        </div>
      );
    } else if (trimmed === "---") {
      elements.push(
        <hr
          key={key++}
          className={`${isArticle ? "my-8" : "my-6"} border-slate-200 dark:border-slate-800`}
        />
      );
    } else if (trimmed === "") {
      if (isCompact) {
        elements.push(<div key={key++} className="h-1.5" />);
      }
    } else {
      elements.push(
        <p
          key={key++}
          className={
            isCompact
              ? "text-slate-700 dark:text-slate-300 leading-relaxed text-xs"
              : isArticle
                ? "my-3.5 text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed"
                : "my-2.5 text-slate-700 dark:text-slate-300 text-sm leading-relaxed"
          }
        >
          {renderInlineMarkdown(line, variant)}
        </p>
      );
    }
  }

  // 未閉じコードブロックのフォールバック（執筆中プレビュー向け）
  if (inCodeBlock && codeBlockContent.length > 0) {
    elements.push(
      <CodeBlock
        key={key++}
        code={codeBlockContent.join("\n")}
        language={codeLanguage}
      />
    );
  }

  return <div className={className}>{elements}</div>;
}
