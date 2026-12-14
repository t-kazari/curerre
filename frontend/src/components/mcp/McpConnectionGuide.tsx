"use client";

import React, { useState } from "react";
import {
  Terminal,
  Copy,
  Check,
  Eye,
  EyeOff,
  Sparkles,
  Search,
  Edit3,
  Lock,
  Globe,
  CheckCircle2,
} from "lucide-react";

interface McpConnectionGuideProps {
  mcpEndpointUrl: string;
  latestPlainToken: string | null;
  userRole: string;
  isMentor: boolean;
}

type ClientTab = "antigravity" | "claude_code" | "other";

const READ_TOOLS = [
  { name: "list_skills", desc: "社内のスキルカテゴリ・スキル一覧を取得" },
  { name: "search_articles", desc: "公開中の社内技術記事をキーワード・スキル・タグで検索" },
  { name: "get_article", desc: "技術記事の詳細本文を取得（公開記事・自分の下書き）" },
  { name: "search_snippets", desc: "公開中のコードスニペットを言語・キーワードで検索" },
  { name: "get_snippet", desc: "コードスニペットのコード全文を取得" },
  { name: "search_courses", desc: "公開中の学習トラック・コース一覧を検索" },
  { name: "get_course_detail", desc: "コースの単元一覧・構成詳細を取得" },
  { name: "list_my_drafts", desc: "自分が作成した下書き（記事・スニペット・コース）一覧を取得" },
] as const;

const WRITE_TOOLS = [
  { name: "create_article_draft", desc: "技術記事を「下書き（非公開）」として新規作成", cmsOnly: false },
  { name: "update_article_draft", desc: "自分が作成した未公開下書き記事のみ更新", cmsOnly: false },
  { name: "create_snippet_draft", desc: "コードスニペットを「非公開」として新規作成", cmsOnly: false },
  { name: "update_snippet_draft", desc: "自分が作成した非公開スニペットのみ更新", cmsOnly: false },
  { name: "create_course_draft", desc: "学習コース案を「下書き（非公開）」として作成", cmsOnly: true },
  { name: "add_lesson_to_course_draft", desc: "自分の下書きコースに単元（Markdown）を追加", cmsOnly: true },
  { name: "upsert_quiz_for_course_draft", desc: "自分の下書きコースに修了クイズを作成・更新", cmsOnly: true },
] as const;

const PROMPT_EXAMPLES = [
  {
    label: "社内ナレッジを検索",
    prompt: "Currere MCP を使って、社内ナレッジから Cloud Run のデプロイ手順に関する記事やスニペットを検索して要約して。",
  },
  {
    label: "技術記事の下書きを作成",
    prompt: "今の作業で解決したエラーの対処法を、Currere MCP の create_article_draft で社内技術記事の下書きとして保存して（社外秘や顧客名は含めないで）。",
  },
  {
    label: "コードスニペットを下書き保存",
    prompt: "この汎用ユーティリティ関数を Currere MCP の create_snippet_draft で非公開スニペットとして登録して。",
  },
  {
    label: "学習コース案を作成（CMS権限者）",
    prompt: "新メンバー向けの FastAPI 入門コース案（コース＋単元2本＋修了クイズ3問）を Currere MCP で下書き作成して。",
  },
] as const;

export default function McpConnectionGuide({
  mcpEndpointUrl,
  latestPlainToken,
  userRole,
  isMentor,
}: McpConnectionGuideProps) {
  const [clientTab, setClientTab] = useState<ClientTab>("antigravity");
  const [embedPlainToken, setEmbedPlainToken] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const hasCmsPermission =
    userRole === "admin" ||
    userRole === "manager" ||
    userRole === "creator" ||
    isMentor;

  const effectiveToken =
    latestPlainToken && embedPlainToken ? latestPlainToken : "<YOUR_CURRERE_PAT>";

  const antigravityJson = JSON.stringify(
    {
      mcpServers: {
        currere: {
          serverUrl: mcpEndpointUrl,
          headers: {
            Authorization: `Bearer ${effectiveToken}`,
          },
        },
      },
    },
    null,
    2
  );

  const claudeCodeCli = `claude mcp add --transport http currere "${mcpEndpointUrl}" --header "Authorization: Bearer ${effectiveToken}"`;

  const claudeCodeMcpJson = JSON.stringify(
    {
      mcpServers: {
        currere: {
          type: "http",
          url: mcpEndpointUrl,
          headers: {
            Authorization: `Bearer ${effectiveToken}`,
          },
        },
      },
    },
    null,
    2
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch (e) {
      console.error("Failed to copy snippet:", e);
    }
  };

  return (
    <div className="space-y-6">
      {/* クライアント別 接続設定スニペット */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>AIツール接続設定（コピペで 30秒セットアップ）</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              リモート MCP サーバ（Streamable HTTP）へ直接接続します。
            </p>
          </div>

          {latestPlainToken && (
            <button
              type="button"
              onClick={() => setEmbedPlainToken((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors self-start md:self-center cursor-pointer ${
                embedPlainToken
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
              }`}
            >
              {embedPlainToken ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>
                {embedPlainToken ? "発行直後のトークンを自動埋込中" : "トークンをマスク表示中"}
              </span>
            </button>
          )}
        </div>

        {/* リモート MCP エンドポイント URL */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="font-bold text-slate-600 dark:text-slate-400 shrink-0">MCP URL:</span>
            <code className="font-mono text-indigo-700 dark:text-indigo-300 truncate">
              {mcpEndpointUrl}
            </code>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy("url", mcpEndpointUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:border-indigo-400 self-end sm:self-center shrink-0 cursor-pointer"
          >
            {copiedKey === "url" ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>{copiedKey === "url" ? "コピー済" : "URLコピー"}</span>
          </button>
        </div>

        {/* クライアントタブ */}
        <div className="flex items-center gap-1.5 border-b border-slate-200/80 dark:border-slate-800">
          {(
            [
              { key: "antigravity", label: "Antigravity" },
              { key: "claude_code", label: "Claude Code" },
              { key: "other", label: "その他 MCP クライアント" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setClientTab(tab.key)}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                clientTab === tab.key
                  ? "border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Antigravity 設定 */}
        {clientTab === "antigravity" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Antigravity の MCP 設定ファイル（<code className="font-mono text-indigo-600 dark:text-indigo-400">mcp_config.json</code>）に以下を追記してください。
              </p>
              <button
                type="button"
                onClick={() => void handleCopy("agy", antigravityJson)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer"
              >
                {copiedKey === "agy" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === "agy" ? "コピーしました" : "JSONをコピー"}</span>
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-[#0d1117] text-slate-100 text-xs font-mono overflow-x-auto border border-slate-800 leading-relaxed">
              <code>{antigravityJson}</code>
            </pre>
          </div>
        )}

        {/* Claude Code 設定 */}
        {clientTab === "claude_code" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  方法1：CLI コマンドで一発登録（推奨）
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy("claude-cli", claudeCodeCli)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer"
                >
                  {copiedKey === "claude-cli" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === "claude-cli" ? "コピーしました" : "コマンドをコピー"}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-[#0d1117] text-emerald-300 text-xs font-mono overflow-x-auto border border-slate-800">
                <code>{claudeCodeCli}</code>
              </pre>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  方法2：プロジェクト設定ファイル（<code className="font-mono">.mcp.json</code>）
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy("claude-json", claudeCodeMcpJson)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold shrink-0 cursor-pointer"
                >
                  {copiedKey === "claude-json" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === "claude-json" ? "コピーしました" : "JSONをコピー"}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-[#0d1117] text-slate-100 text-xs font-mono overflow-x-auto border border-slate-800 leading-relaxed">
                <code>{claudeCodeMcpJson}</code>
              </pre>
            </div>
          </div>
        )}

        {/* その他 MCP クライアント */}
        {clientTab === "other" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold text-slate-500 dark:text-slate-400">トランスポート方式</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">Streamable HTTP</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold text-slate-500 dark:text-slate-400">エンドポイント URL</div>
              <div className="font-mono text-indigo-700 dark:text-indigo-300 break-all">{mcpEndpointUrl}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold text-slate-500 dark:text-slate-400">認証ヘッダー</div>
              <div className="font-mono text-slate-900 dark:text-slate-100 break-all">
                Authorization: Bearer {effectiveToken}
              </div>
            </div>
          </div>
        )}

        {/* AIへの指示例チップ */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>AI への指示例（クリックでプロンプトをコピー）</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {PROMPT_EXAMPLES.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void handleCopy(`prompt-${idx}`, ex.prompt)}
                className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:border-indigo-300 dark:hover:border-indigo-700 text-left transition-all cursor-pointer space-y-1 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    {ex.label}
                  </span>
                  <span className="text-[11px] text-slate-400 group-hover:text-indigo-500 inline-flex items-center gap-1">
                    {copiedKey === `prompt-${idx}` ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-600 font-bold">コピー済</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>コピー</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  「{ex.prompt}」
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 利用可能な MCP ツール一覧（全15ツール） */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            利用可能な MCP ツール一覧（全 15 ツール）
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            あなたのアカウント権限に応じて利用できるツールが自動制御されます（公開・削除ツールは安全のため提供していません）。
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 検索・参照系（8ツール） */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-3 py-1.5 rounded-lg">
              <Search className="w-3.5 h-3.5" />
              <span>検索・参照系（8ツール）— 読み取り専用・全社員OK</span>
            </div>
            <div className="space-y-2">
              {READ_TOOLS.map((tool) => (
                <div
                  key={tool.name}
                  className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex items-start justify-between gap-2"
                >
                  <div>
                    <code className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                      {tool.name}
                    </code>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tool.desc}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full shrink-0 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    利用可
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 作成・下書き更新系（7ツール） */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 rounded-lg">
              <Edit3 className="w-3.5 h-3.5" />
              <span>作成・下書き更新系（7ツール）— 下書きのみ・公開不可</span>
            </div>
            <div className="space-y-2">
              {WRITE_TOOLS.map((tool) => {
                const canUse = !tool.cmsOnly || hasCmsPermission;
                return (
                  <div
                    key={tool.name}
                    className={`p-3 rounded-xl border flex items-start justify-between gap-2 ${
                      canUse
                        ? "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"
                        : "border-slate-200/60 dark:border-slate-800/60 bg-slate-100/50 dark:bg-slate-900/20 opacity-70"
                    }`}
                  >
                    <div>
                      <code className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                        {tool.name}
                      </code>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {tool.desc}
                      </p>
                    </div>
                    {canUse ? (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full shrink-0 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        利用可
                      </span>
                    ) : (
                      <span
                        className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-200/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-0.5 rounded-full shrink-0 inline-flex items-center gap-1"
                        title="作成者・メンター・管理職・管理者のみ利用可能です"
                      >
                        <Lock className="w-2.5 h-2.5" />
                        CMS権限限定
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
