"use client";

import React, { useState } from "react";
import { McpTokenSummary } from "@/lib/api";
import {
  KeyRound,
  Plus,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Clock,
  Lock,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/context/ToastContext";

interface McpTokenManagerProps {
  tokens: McpTokenSummary[];
  maxActiveTokens: number;
  latestPlainToken: string | null;
  latestTokenName: string | null;
  onCreateToken: (name: string, expiresInDays: number) => Promise<void>;
  onRevokeToken: (tokenId: number, tokenName: string) => Promise<void>;
  onClearLatestToken: () => void;
}

const EXPIRY_OPTIONS = [
  { days: 30, label: "30日間" },
  { days: 90, label: "90日間（推奨）" },
  { days: 180, label: "180日間" },
  { days: 365, label: "365日間（最大）" },
] as const;

export default function McpTokenManager({
  tokens,
  maxActiveTokens,
  latestPlainToken,
  latestTokenName,
  onCreateToken,
  onRevokeToken,
  onClearLatestToken,
}: McpTokenManagerProps) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<number>(90);
  const [isCreating, setIsCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<number | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<McpTokenSummary | null>(null);
  const [copiedPlain, setCopiedPlain] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeCount = tokens.filter((t) => t.is_active).length;
  const isAtLimit = activeCount >= maxActiveTokens;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError("トークン名を入力してください（例: Antigravity用 MacBook）");
      return;
    }
    setFormError(null);
    setIsCreating(true);
    try {
      await onCreateToken(trimmed, expiresInDays);
      setName("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "トークンの発行に失敗しました";
      setFormError(msg);
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopyPlain = async () => {
    if (!latestPlainToken) return;
    try {
      await navigator.clipboard.writeText(latestPlainToken);
      setCopiedPlain(true);
      setTimeout(() => setCopiedPlain(false), 2500);
    } catch (e) {
      console.error("Failed to copy token:", e);
    }
  };

  const handleRevoke = (token: McpTokenSummary) => {
    setRevokeTarget(token);
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    const target = revokeTarget;
    setRevokingId(target.id);
    try {
      await onRevokeToken(target.id, target.name);
      setRevokeTarget(null);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "APIトークンの失効に失敗しました",
        "error"
      );
    } finally {
      setRevokingId(null);
    }
  };

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return "-";
    try {
      return new Date(iso).toLocaleString("ja-JP", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const renderStatusBadge = (token: McpTokenSummary) => {
    if (token.revoked_at) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
          <XCircle className="w-3 h-3" />
          失効済
        </span>
      );
    }
    if (!token.is_active) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <Clock className="w-3 h-3" />
          期限切れ
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
        <CheckCircle2 className="w-3 h-3" />
        有効
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 公開安全ガード安心バナー */}
      <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/90 dark:border-indigo-800/80 rounded-2xl p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
              <span>公開安全ガード：MCP からの本公開は一切できません</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 px-2 py-0.5 rounded-full">
                <Lock className="w-2.5 h-2.5" />
                下書き強制
              </span>
            </h2>
            <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc list-inside leading-relaxed">
              <li>
                AIエージェント（Antigravity / Claude Code 等）から作成された技術記事・スニペット・学習コース案は、<strong>必ず下書き（非公開）</strong>として保存されます。
              </li>
              <li>
                公開済みコンテンツや他メンバーの下書きを MCP から上書き・削除することはできません（本人が作成した未公開下書きのみ更新可能）。
              </li>
              <li>
                <strong>業務経歴書・個人情報・他者の非公開データ・スキル素点</strong>は MCP 検索対象から完全に除外されています。
              </li>
            </ul>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            AI 経由でナレッジやコードスニペットを下書き作成する際は、<strong>社外秘情報・顧客の固有名詞・APIキーやパスワード等の機密認証情報を含めない</strong>ようご注意ください。
          </span>
        </div>
      </div>

      {/* 発行直後のワンタイム生トークン表示カード */}
      {latestPlainToken && (
        <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border-2 border-emerald-400 dark:border-emerald-700 rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-sm font-bold">
                APIトークン「{latestTokenName || "新規トークン"}」を発行しました
              </span>
            </div>
            <button
              type="button"
              onClick={onClearLatestToken}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline self-start sm:self-center cursor-pointer"
            >
              表示を閉じる
            </button>
          </div>

          <p className="text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
            ※ セキュリティ保護のため、平文トークンはこの画面を離れると二度と表示されません。今すぐコピーするか、下の「接続設定スニペット」をそのままコピーしてください。
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <code className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 font-mono text-xs text-slate-900 dark:text-emerald-300 break-all select-all">
              {latestPlainToken}
            </code>
            <button
              type="button"
              onClick={handleCopyPlain}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              {copiedPlain ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedPlain ? "コピーしました" : "トークンをコピー"}</span>
            </button>
          </div>
        </div>
      )}

      {/* PAT 発行フォーム ＆ 一覧カード */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>個人 API トークン（PAT）管理</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              端末やツールごとにトークンを発行しておくと、不要になった際に個別で即時失効できます。
            </p>
          </div>
          <span
            className={`text-xs font-mono font-bold px-3 py-1 rounded-full border self-start sm:self-center ${
              isAtLimit
                ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
            }`}
          >
            有効トークン：{activeCount} / {maxActiveTokens} 本
          </span>
        </div>

        {/* 新規発行フォーム */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                トークン名（用途・端末名など） <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isAtLimit || isCreating}
                placeholder="例: Antigravity (社用PC) / Claude Code"
                maxLength={100}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-50"
              />
            </div>

            <div className="sm:col-span-3 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                有効期限
              </label>
              <select
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(Number(e.target.value))}
                disabled={isAtLimit || isCreating}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-50"
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.days} value={opt.days}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={isAtLimit || isCreating || !name.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isCreating ? "発行中..." : "トークンを発行"}</span>
              </button>
            </div>
          </div>

          {isAtLimit && (
            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
              有効トークンが上限（{maxActiveTokens}本）に達しています。新しく発行するには、下のリストから不要なトークンを失効させてください。
            </p>
          )}
        </form>

        {/* トークン一覧テーブル */}
        {tokens.length === 0 ? (
          <div className="text-center py-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
            <KeyRound className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              発行済みの API トークンはまだありません。上のフォームから発行してください。
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3">トークン名</th>
                  <th className="py-2.5 px-3">プレフィックス</th>
                  <th className="py-2.5 px-3">ステータス</th>
                  <th className="py-2.5 px-3">最終利用日時</th>
                  <th className="py-2.5 px-3">有効期限</th>
                  <th className="py-2.5 px-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {tokens.map((t) => (
                  <tr
                    key={t.id}
                    className={!t.is_active ? "opacity-60" : ""}
                  >
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                      {t.name}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {t.token_prefix}...
                    </td>
                    <td className="py-3 px-3">{renderStatusBadge(t)}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDateTime(t.last_used_at)}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDateTime(t.expires_at)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {!t.revoked_at ? (
                        <button
                          type="button"
                          onClick={() => handleRevoke(t)}
                          disabled={revokingId === t.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950 text-rose-700 dark:text-rose-300 text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{revokingId === t.id ? "処理中..." : "失効"}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">失効済</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={revokeTarget !== null}
        onClose={() => {
          if (revokingId === null) setRevokeTarget(null);
        }}
        onConfirm={confirmRevoke}
        title="APIトークンを失効しますか？"
        description={
          revokeTarget ? (
            <>
              APIトークン「<strong>{revokeTarget.name}</strong>」（
              <span className="font-mono">{revokeTarget.token_prefix}...</span>
              ）を即時失効しますか？
              <br />
              このトークンを使用している AI ツールは直ちに接続できなくなります。
            </>
          ) : undefined
        }
        confirmLabel="失効する"
        variant="danger"
        loading={revokeTarget !== null && revokingId === revokeTarget.id}
      />
    </div>
  );
}
