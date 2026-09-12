"use client";

import React, { useState } from "react";
import { LessonDetail, LessonSummary, completeLesson, LessonCompleteResponse } from "@/lib/api";
import { CheckCircle2, ChevronLeft, ChevronRight, PlayCircle, FileText, Presentation, Sparkles, Check } from "lucide-react";
import CodeBlock from "@/components/CodeBlock";

interface LessonViewerProps {
  lesson: LessonDetail;
  courseId: number;
  userId: number;
  allLessons: LessonSummary[];
  onLessonCompleted: (res: LessonCompleteResponse) => void;
  onNavigateLesson: (lessonId: number) => void;
  onNavigateQuiz?: () => void;
  hasQuiz?: boolean;
}

export default function LessonViewer({
  lesson,
  courseId,
  userId,
  allLessons,
  onLessonCompleted,
  onNavigateLesson,
  onNavigateQuiz,
  hasQuiz,
}: LessonViewerProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completed, setCompleted] = useState(lesson.is_completed);

  // 単元が切り替わった時に状態を確実にリセット・同期する
  React.useEffect(() => {
    setCompleted(lesson.is_completed);
    setIsSubmitting(false);
  }, [lesson.id, lesson.is_completed]);

  const currentIndex = allLessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;
  const isLastLesson = currentIndex === allLessons.length - 1;

  const handleComplete = async () => {
    if (completed || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await completeLesson(lesson.id, userId);
      setCompleted(true);
      onLessonCompleted(res);
    } catch (e) {
      console.error(e);
      alert("単元の完了保存に失敗しました");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 簡易インラインコード・太字・インライン画像パース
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
        const alt = match[2] || "教材画像";
        const src = match[3] || "";
        parts.push(
          <img
            key={key++}
            src={src}
            alt={alt}
            className="inline-block max-h-72 rounded-xl border border-slate-200 my-2 align-middle shadow-xs"
          />
        );
      } else if (val.startsWith("`") && val.endsWith("`")) {
        parts.push(
          <code
            key={key++}
            className="px-1.5 py-0.5 mx-0.5 bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 rounded-md font-mono text-[13px] border border-slate-200 dark:border-slate-700 font-semibold"
          >
            {val.slice(1, -1)}
          </code>
        );
      } else if (val.startsWith("**") && val.endsWith("**")) {
        parts.push(
          <strong key={key++} className="font-bold text-slate-900 dark:text-slate-100">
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

  // 簡易Markdownレンダラー（見出し、コードブロック、太字、箇条書き、テーブル等をTailwindで装飾）
  const renderMarkdown = (content: string) => {
    const lines = content.split("\n");
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeBlockContent: string[] = [];
    let key = 0;
    let codeLanguage = "";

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

      // 画像記法 ![alt](url) の単独ブロック
      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        const alt = imgMatch[1];
        const src = imgMatch[2];
        elements.push(
          <figure key={key++} className="my-5 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt || "単元画像"}
              className="max-h-[480px] max-w-full rounded-2xl border border-slate-200 dark:border-slate-800 shadow-md object-contain bg-slate-50 dark:bg-slate-900"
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
              alt="単元画像"
              className="max-h-[480px] max-w-full rounded-2xl border border-slate-200 dark:border-slate-800 shadow-md object-contain bg-slate-50 dark:bg-slate-900"
            />
          </figure>
        );
        continue;
      }

      if (line.startsWith("# ")) {
        elements.push(
          <h1 key={key++} className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-6 mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
            {line.replace("# ", "")}
          </h1>
        );
      } else if (line.startsWith("## ")) {
        elements.push(
          <h2 key={key++} className="text-xl font-bold text-slate-800 dark:text-slate-200 mt-6 mb-3 flex items-center gap-2">
            <span className="w-1.5 h-5 bg-blue-600 rounded-full inline-block" />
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
          <li key={key++} className="ml-5 text-slate-700 dark:text-slate-300 text-sm leading-relaxed list-disc my-1">
            {renderInlineText(line.replace("- ", ""))}
          </li>
        );
      } else if (line.startsWith("|") && line.endsWith("|")) {
        // 簡易テーブル行
        const cols = line.split("|").filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
        const isHeader = lines[i + 1]?.includes("---");
        if (line.includes("---")) continue;

        elements.push(
          <div key={key++} className="overflow-x-auto my-2">
            <div className={`grid grid-cols-${cols.length} gap-2 p-2 text-xs rounded ${isHeader ? "bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-200 border-b border-slate-300 dark:border-slate-700" : "border-b border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300"}`}>
              {cols.map((col, cIdx) => (
                <span key={cIdx} className="px-2">{col.trim()}</span>
              ))}
            </div>
          </div>
        );
      } else if (line.trim() === "---") {
        elements.push(<hr key={key++} className="my-6 border-slate-200 dark:border-slate-800" />);
      } else if (line.trim() !== "") {
        elements.push(
          <p key={key++} className="my-2.5 text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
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

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      {/* 単元ヘッダー */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 to-white dark:from-[#121824] dark:to-[#0e131f]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-2">
            <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 dark:border dark:border-blue-800/60 text-xs font-bold px-2.5 py-1 rounded-md">
              単元 {currentIndex + 1} / {allLessons.length}
            </span>
            <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold flex items-center gap-1">
              {lesson.content_type === "video" && <PlayCircle className="w-3.5 h-3.5 text-red-500" />}
              {lesson.content_type === "slide" && <Presentation className="w-3.5 h-3.5 text-amber-500" />}
              {lesson.content_type === "markdown" && <FileText className="w-3.5 h-3.5 text-blue-500" />}
              {lesson.content_type}
            </span>
          </div>

          {completed ? (
            <span className="inline-flex items-center gap-1.5 bg-green-50 dark:bg-emerald-950/50 text-green-700 dark:text-emerald-300 border border-green-200 dark:border-emerald-800/60 text-xs font-bold px-3 py-1 rounded-full">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
              完了済み
            </span>
          ) : (
            <span className="text-xs text-slate-400 font-medium">未完了</span>
          )}
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{lesson.title}</h2>

        {lesson.linked_skill_item_id && (
          <div className="mt-3 inline-flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300 text-xs px-3 py-1.5 rounded-lg shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>この単元を読了すると、対応するスキルチェック項目が自動加点されます</span>
          </div>
        )}
      </div>

      {/* コンテンツ本体 */}
      <div className="p-6 sm:p-8">
        {/* 動画埋め込み */}
        {lesson.content_type === "video" && lesson.media_url && (
          <div className="mb-8 rounded-xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 aspect-video bg-black">
            <iframe
              src={lesson.media_url}
              title={lesson.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}

        {/* スライド埋め込み */}
        {lesson.content_type === "slide" && lesson.media_url && (
          <div className="mb-8 rounded-xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 aspect-video bg-slate-900">
            <iframe
              src={lesson.media_url}
              title={lesson.title}
              className="w-full h-full border-0"
              allowFullScreen
            />
          </div>
        )}

        {/* Markdown本文 */}
        {lesson.content_body && (
          <div className="prose prose-slate max-w-none">
            {renderMarkdown(lesson.content_body)}
          </div>
        )}
      </div>

      {/* フッターナビゲーション ＆ 完了アクション */}
      <div className="p-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <button
          onClick={() => prevLesson && onNavigateLesson(prevLesson.id)}
          disabled={!prevLesson}
          className={`flex items-center gap-1 text-sm font-medium px-4 py-2 rounded-lg transition-colors ${
            prevLesson
              ? "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
              : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
          前の単元
        </button>

        {/* 完了ボタン */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-center">
          {!completed ? (
            <button
              onClick={handleComplete}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? "保存中..." : "この単元を完了にする"}</span>
            </button>
          ) : (
            <span className="text-xs text-green-700 dark:text-emerald-300 font-bold bg-green-100 dark:bg-emerald-950/60 border border-transparent dark:border-emerald-800/60 px-4 py-2 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
              受講完了済み
            </span>
          )}
        </div>

        {/* 次へ or クイズへ進むボタン */}
        {nextLesson ? (
          <button
            onClick={() => onNavigateLesson(nextLesson.id)}
            className="flex items-center gap-1 text-sm font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 px-4 py-2 rounded-lg transition-colors"
          >
            次の単元
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : hasQuiz && onNavigateQuiz ? (
          <button
            onClick={onNavigateQuiz}
            className="flex items-center gap-1 text-sm font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-transparent dark:border-indigo-800/60 px-4 py-2 rounded-lg transition-colors"
          >
            クイズに挑戦する
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="text-xs text-slate-400 font-medium">最終単元です</div>
        )}
      </div>
    </div>
  );
}
