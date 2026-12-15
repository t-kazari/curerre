"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import Navbar from "@/components/Navbar";
import { Moon, Sun } from "lucide-react";

/**
 * 全ルート共通の認証ガード兼レイアウトシェル。
 * - /login 表示時: ヘッダ(Navbar)を非表示にし、右上にライト/ダーク切替ボタンのみ配置する
 * - その他ルート: 認証確認完了前は中身を描画せず、未認証時は即座に /login へリダイレクトする
 */
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useCurrentUser();
  const [isDark, setIsDark] = useState(false);

  const isLoginPage = pathname === "/login";

  useEffect(() => {
    const savedTheme = typeof window !== "undefined" ? localStorage.getItem("currere_theme") : null;
    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
      setIsDark(true);
    } else {
      document.documentElement.classList.remove("dark");
      setIsDark(false);
    }
  }, [pathname]);

  const toggleTheme = () => {
    if (isDark) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("currere_theme", "light");
      setIsDark(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("currere_theme", "dark");
      setIsDark(true);
    }
  };

  useEffect(() => {
    if (!isLoginPage && !isLoading && !isAuthenticated) {
      const target =
        pathname && pathname !== "/" && pathname.startsWith("/") && !pathname.startsWith("//")
          ? `/login?redirect=${encodeURIComponent(pathname)}`
          : "/login";
      router.replace(target);
    }
  }, [isLoginPage, isLoading, isAuthenticated, pathname, router]);

  if (isLoginPage) {
    return (
      <>
        <button
          type="button"
          onClick={toggleTheme}
          className="fixed top-4 right-4 z-50 p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white shadow-xs transition-colors cursor-pointer"
          title={isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
          aria-label="テーマ切り替え"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.5} />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" strokeWidth={1.5} />
          )}
        </button>
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </>
    );
  }

  if (isLoading || !isAuthenticated) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center min-h-screen px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium">
            {isLoading ? "認証状態を確認しています..." : "ログイン画面へ移動しています..."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <>
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </>
  );
}
