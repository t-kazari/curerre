import React from "react";
import { Code } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export interface SnippetCreateModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  onChangeTitle: (value: string) => void;
  filename: string;
  onChangeFilename: (value: string) => void;
  language: string;
  onChangeLanguage: (value: string) => void;
  description: string;
  onChangeDescription: (value: string) => void;
  code: string;
  onChangeCode: (value: string) => void;
  creating: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function SnippetCreateModal({
  open,
  onClose,
  title,
  onChangeTitle,
  filename,
  onChangeFilename,
  language,
  onChangeLanguage,
  description,
  onChangeDescription,
  code,
  onChangeCode,
  creating,
  onSubmit,
}: SnippetCreateModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Code className="w-5 h-5 text-indigo-600" />
          <span>新規スニペット・定型テンプレート登録</span>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            タイトル <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="例: 商談お礼メール定型文 / FastAPI 共通DBセッション取得"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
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
              placeholder="例: sales_follow_up.md, get_db.py"
              value={filename}
              onChange={(e) => onChangeFilename(e.target.value)}
              className="w-full px-3.5 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              形式・言語
            </label>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="markdown">Markdown（定型文・チェックリスト）</option>
              <option value="text">プレーンテキスト</option>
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
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            概要・用途の説明
          </label>
          <input
            type="text"
            placeholder="どんな場面で使えるテンプレート・コードかの簡単な説明..."
            value={description}
            onChange={(e) => onChangeDescription(e.target.value)}
            className="w-full px-3.5 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            本文・コード <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={10}
            required
            placeholder="定型テンプレートやコードを貼り付けてください..."
            value={code}
            onChange={(e) => onChangeCode(e.target.value)}
            style={{ color: "#f8fafc", backgroundColor: "#0f172a" }}
            className="w-full p-3.5 text-xs font-mono border border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 bg-slate-900 text-slate-100 placeholder-slate-500 caret-white selection:bg-indigo-600 selection:text-white leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="submit"
            disabled={creating}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-xs hover:shadow-md transition cursor-pointer disabled:opacity-50"
          >
            {creating ? "登録中..." : "テンプレート・スニペットを登録"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
