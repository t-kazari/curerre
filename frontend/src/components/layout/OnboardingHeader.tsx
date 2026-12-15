"use client";

import React from "react";
import { Layers, LogOut, Sun, Moon, SkipForward } from "lucide-react";
import { AuthUser } from "@/lib/api";

interface OnboardingHeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
  isAuthenticated: boolean;
  currentUser: AuthUser | null;
  isSkippingOnboarding: boolean;
  onReturnDashboard: () => void;
  onSkipOnboarding: () => void;
  onLogout: () => void;
}

export default function OnboardingHeader({
  isDark,
  onToggleTheme,
  isAuthenticated,
  currentUser,
  isSkippingOnboarding,
  onReturnDashboard,
  onSkipOnboarding,
  onLogout,
}: OnboardingHeaderProps) {
  return (
    <header className="bg-white/85 dark:bg-[#0b0f17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.08] sticky top-0 z-50 transition-colors">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center gap-3 tracking-tight">
            <div className="w-8 h-8 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg flex items-center justify-center shadow-xs">
              <Layers className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Currere
              </span>
              <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                初期設定ウィザード
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
              aria-label="テーマ切り替え"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.5} />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" strokeWidth={1.5} />
              )}
            </button>

            {isAuthenticated && (
              <>
                {currentUser?.onboarding_status === "completed" ? (
                  <button
                    type="button"
                    onClick={onReturnDashboard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
                  >
                    <span>ダッシュボードへ戻る</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSkipOnboarding}
                    disabled={isSkippingOnboarding}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>{isSkippingOnboarding ? "スキップ中..." : "後から設定する"}</span>
                  </button>
                )}

                <button
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  title="ログアウト"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ログアウト</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
