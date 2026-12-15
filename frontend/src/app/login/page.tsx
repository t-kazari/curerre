"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { Layers, Lock, Mail, AlertCircle, ArrowRight, CheckCircle2, Shield, Sparkles } from "lucide-react";

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isAuthenticated } = useCurrentUser();

  const rawRedirect = searchParams.get("redirect");
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") && rawRedirect !== "/login"
      ? rawRedirect
      : "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 既にログイン済みの場合はトップへ誘導
  if (isAuthenticated) {
    return (
      <div className="max-w-md mx-auto mt-20 p-8 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">すでにログインしています</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          マイダッシュボードまたは各学習コースをご利用いただけます。
        </p>
        <button
          onClick={() => router.push("/")}
          className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          マイダッシュボードへ移動
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("メールアドレスとパスワードを入力してください");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const user = await login(email, password);
      if (user.should_show_onboarding) {
        router.push("/onboarding");
      } else {
        router.push(safeRedirect);
      }
    } catch (err: unknown) {
      console.error("Login failed:", err);
      const message = err instanceof Error ? err.message : "ログインに失敗しました。入力内容をご確認ください。";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-12 mb-20 px-4">
      {/* ロゴ ＆ ヘッダー */}
      <div className="text-center mb-8 space-y-2">
        <div className="inline-flex items-center justify-center w-14 h-14 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-2xl text-white shadow-lg mb-2">
          <Layers className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight flex items-center justify-center gap-2">
          <span>Currere</span>
          <span className="text-sm font-normal text-slate-400 dark:text-slate-500">| クレレ</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          キャリア＆ナレッジハブ
        </p>
      </div>

      {/* ログインフォームカード */}
      <div className="bg-white dark:bg-[#121824] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 space-y-6">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">アカウントへサインイン</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            登録済みの社内メールアドレスとパスワードでログインしてください。
          </p>
        </div>

        {error && (
          <div className="p-3.5 bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-800 rounded-xl flex items-start gap-2.5 text-xs text-red-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* メールアドレス入力 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              社内メールアドレス <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yamada@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50/60 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-500 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* パスワード入力 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              パスワード <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50/60 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-500 transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* ログインボタン */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>認証中...</span>
              </>
            ) : (
              <>
                <span>ログインする</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* 初期パスワード・検証用ヒント */}
        <div className="bg-slate-50 dark:bg-slate-900/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs space-y-2.5 text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
            <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>初期アカウント・パスワードのご案内</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            全アカウントの初期パスワードは{" "}
            <code className="bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 font-bold text-indigo-700 dark:text-indigo-400">
              password123
            </code>{" "}
            に設定されています。
          </p>
          <div className="pt-1 text-[11px] space-y-1.5 text-slate-500 dark:text-slate-400">
            <div className="font-semibold text-slate-700 dark:text-slate-300">登録済みメールアドレス例:</div>
            <ul className="space-y-1 pl-1">
              <li className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-indigo-700 dark:text-indigo-300 font-semibold">newcomer@example.com</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.2 rounded">
                  <Sparkles className="w-2.5 h-2.5" />
                  初回オンボーディング体験用
                </span>
              </li>
              <li>
                <span className="font-mono text-slate-800 dark:text-slate-200">sato@example.com</span>（佐藤 開発 / 一般社員）
              </li>
              <li>
                <span className="font-mono text-slate-800 dark:text-slate-200">yamada@example.com</span>（山田 課長 / 管理職）
              </li>
              <li>
                <span className="font-mono text-slate-800 dark:text-slate-200">creator@example.com</span>（小林 クリエイター / 作成者）
              </li>
              <li>
                <span className="font-mono text-sky-700 dark:text-sky-300 font-semibold">sales@example.com</span>（営業担当 / 業務経歴書閲覧・出力用）
              </li>
              <li>
                <span className="font-mono text-slate-800 dark:text-slate-200">admin@example.com</span>（高橋 管理者 / 管理者）
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto mt-24 text-center text-xs text-slate-400">
          読み込み中...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
