"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  McpTokenSummary,
  createMcpTokenApi,
  fetchMcpTokensApi,
  revokeMcpTokenApi,
} from "@/lib/api";
import McpTokenManager from "@/components/mcp/McpTokenManager";
import McpConnectionGuide from "@/components/mcp/McpConnectionGuide";
import { Bot, ArrowLeft, AlertCircle, Info, ShieldCheck } from "lucide-react";

export default function McpSettingsPage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();

  const [tokens, setTokens] = useState<McpTokenSummary[]>([]);
  const [mcpEndpointUrl, setMcpEndpointUrl] = useState<string>("http://127.0.0.1:8001/mcp");
  const [maxActiveTokens, setMaxActiveTokens] = useState<number>(5);
  const [latestPlainToken, setLatestPlainToken] = useState<string | null>(null);
  const [latestTokenName, setLatestTokenName] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  const loadTokens = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMcpTokensApi(currentUser.id);
      setTokens(res.tokens || []);
      if (res.mcp_endpoint_url) {
        setMcpEndpointUrl(res.mcp_endpoint_url);
      }
      if (res.max_active_tokens) {
        setMaxActiveTokens(res.max_active_tokens);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "MCP設定情報の取得に失敗しました";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active && isAuthenticated && currentUser) {
        void loadTokens();
      }
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser, loadTokens]);

  const handleCreateToken = async (name: string, expiresInDays: number) => {
    if (!currentUser) return;
    const res = await createMcpTokenApi(name, expiresInDays, currentUser.id);
    setLatestPlainToken(res.plain_token);
    setLatestTokenName(res.token.name);
    await loadTokens();
  };

  const handleRevokeToken = async (tokenId: number) => {
    if (!currentUser) return;
    await revokeMcpTokenApi(tokenId, currentUser.id);
    await loadTokens();
  };

  if (isAuthLoading || (!isAuthenticated && !currentUser)) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-500 dark:text-slate-400">認証状態を確認しています...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* ヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>マイダッシュボードへ戻る</span>
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2.5 tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Bot className="w-5 h-5" />
            </span>
            <span>AIエージェント連携（MCP / APIトークン）</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Antigravity や Claude Code から Currere のリモート MCP サーバへ安全に接続し、ナレッジ検索や記事・コースの下書き作成を行えます。
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadTokens()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            再試行
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 dark:text-slate-400">トークン情報を読み込んでいます...</p>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 p-4 sm:p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-indigo-900/60 border border-indigo-200/70 dark:border-indigo-700/60 flex items-center justify-center text-indigo-600 dark:text-indigo-300 shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="space-y-1.5 text-xs sm:text-sm text-indigo-950 dark:text-indigo-100 leading-relaxed">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>ご利用前のご案内（通常のWeb利用では設定不要です）</span>
              </div>
              <p className="text-xs text-indigo-900/85 dark:text-indigo-200/90">
                このページは Antigravity や Claude Code などの AI ツールを Currere に連携する方のみが利用します。ブラウザ上での通常の学習・ナレッジ閲覧・記事投稿にはトークン発行は不要です。
              </p>
              <p className="text-xs text-indigo-900/85 dark:text-indigo-200/90">
                発行した PAT トークンで実行できる操作は<strong>「検索」と「下書き作成」のみ</strong>に厳格に制限されています。一般公開（パブリッシュ）は必ず Web 画面上のレビュー・承認フローからのみ行えます。
              </p>
            </div>
          </div>

          <McpTokenManager
            tokens={tokens}
            maxActiveTokens={maxActiveTokens}
            latestPlainToken={latestPlainToken}
            latestTokenName={latestTokenName}
            onCreateToken={handleCreateToken}
            onRevokeToken={handleRevokeToken}
            onClearLatestToken={() => {
              setLatestPlainToken(null);
              setLatestTokenName(null);
            }}
          />

          <McpConnectionGuide
            mcpEndpointUrl={mcpEndpointUrl}
            latestPlainToken={latestPlainToken}
            userRole={currentUser?.role || "general"}
            isMentor={Boolean(currentUser?.is_mentor)}
          />
        </>
      )}
    </div>
  );
}
