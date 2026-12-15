import React from "react";
import {
  Code,
  Plus,
  Search,
  Copy,
  Check,
  Trash2,
  User as UserIcon,
  Bookmark,
} from "lucide-react";
import type { CodeSnippet } from "@/lib/api";
import CodeBlock from "@/components/CodeBlock";

const SNIPPET_LANGUAGES = [
  "all",
  "markdown",
  "text",
  "typescript",
  "javascript",
  "python",
  "sql",
  "yaml",
  "bash",
  "dockerfile",
  "html",
  "json",
] as const;

export interface SnippetsTabProps {
  snippets: CodeSnippet[];
  snippetLangFilter: string;
  onChangeLangFilter: (lang: string) => void;
  snippetQuery: string;
  onChangeQuery: (query: string) => void;
  onSearchSubmit: () => void;
  loadingSnippets: boolean;
  copiedSnippetId: number | null;
  canManageSnippet: (snippet: CodeSnippet) => boolean;
  onOpenSnippetModal: () => void;
  onToggleBookmark: (
    targetType: "article" | "snippet",
    targetId: number
  ) => void;
  onCopyCode: (snippetId: number, code: string) => void;
  onRequestDelete: (snippetId: number) => void;
}

export function SnippetsTab({
  snippets,
  snippetLangFilter,
  onChangeLangFilter,
  snippetQuery,
  onChangeQuery,
  onSearchSubmit,
  loadingSnippets,
  copiedSnippetId,
  canManageSnippet,
  onOpenSnippetModal,
  onToggleBookmark,
  onCopyCode,
  onRequestDelete,
}: SnippetsTabProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
          {SNIPPET_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onChangeLangFilter(lang)}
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="relative flex-1 max-w-md"
        >
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="テンプレート名や内容・本文を検索..."
            value={snippetQuery}
            onChange={(e) => onChangeQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50 dark:bg-slate-900/60 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900"
          />
        </form>
      </div>

      {loadingSnippets ? (
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
          スニペット・定型テンプレートを読み込み中...
        </div>
      ) : snippets.length === 0 ? (
        <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
          <Code className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
            スニペット・テンプレートが見つかりませんでした
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            チームで共有したい定型文・チェックリスト・コード・設定ファイルを登録してみましょう。
          </p>
          <button
            type="button"
            onClick={onOpenSnippetModal}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" /> スニペット・テンプレートを追加
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {snippets.map((snippet) => {
            const canManage = canManageSnippet(snippet);
            const isCopied = copiedSnippetId === snippet.id;

            return (
              <div
                key={snippet.id}
                className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition hover:shadow-md"
              >
                <div className="bg-slate-50/80 dark:bg-[#161d2d]/80 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {snippet.title}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md">
                          {snippet.filename}
                        </span>
                        <span className="text-xs font-mono font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-md border border-indigo-200/50 dark:border-indigo-800/50">
                          {snippet.language}
                        </span>
                      </div>
                      {snippet.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {snippet.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleBookmark("snippet", snippet.id)}
                      title={
                        snippet.has_bookmarked
                          ? "ブックマークを解除"
                          : "ブックマークに保存"
                      }
                      className={`px-2.5 py-1.5 text-xs font-bold rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                        snippet.has_bookmarked
                          ? "bg-amber-50 text-amber-600 border-amber-300 shadow-xs"
                          : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-amber-600 shadow-xs"
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          snippet.has_bookmarked ? "fill-amber-500 text-amber-500" : ""
                        }`}
                      />
                      <span className="hidden sm:inline">
                        {snippet.has_bookmarked ? "保存済み" : "保存"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onCopyCode(snippet.id, snippet.code_content)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                        isCopied
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                          : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs"
                      }`}
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{isCopied ? "コピー完了!" : "内容をコピー"}</span>
                    </button>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => onRequestDelete(snippet.id)}
                        title="削除"
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <CodeBlock
                  code={snippet.code_content}
                  language={snippet.language}
                  filename={snippet.filename}
                  className="my-0 rounded-none border-x-0 border-y-0 shadow-none"
                />

                <div className="bg-slate-50/50 dark:bg-[#161d2d]/50 px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <UserIcon className="w-3 h-3 text-slate-400" />
                    <span>
                      共有者:{" "}
                      <strong className="text-slate-700 dark:text-slate-300">
                        {snippet.author_name}
                      </strong>
                    </span>
                  </div>
                  <span>
                    {new Date(snippet.created_at).toLocaleDateString("ja-JP")} 登録
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
