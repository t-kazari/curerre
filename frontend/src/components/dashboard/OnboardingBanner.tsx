"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, CheckCircle2, Circle, ArrowRight, X } from "lucide-react";

interface OnboardingBannerProps {
  hasTargetJobType: boolean;
  checkedSkillsCount: number;
  userId?: number;
}

export default function OnboardingBanner({
  hasTargetJobType,
  checkedSkillsCount,
  userId,
}: OnboardingBannerProps) {
  const storageKey = `currere_onboarding_banner_dismissed_${userId ?? "anon"}`;
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let storedDismissed = false;
    try {
      storedDismissed = window.localStorage.getItem(storageKey) === "1";
    } catch {
      storedDismissed = false;
    }
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setHydratedKey(storageKey);
      if (storedDismissed) {
        setDismissedKey(storageKey);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const handleDismiss = () => {
    setDismissedKey(storageKey);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, "1");
      } catch {
        // localStorage unavailable (private browsing / quota)
      }
    }
  };

  if (hydratedKey !== storageKey || dismissedKey === storageKey) return null;

  const hasSkills = checkedSkillsCount > 0;

  return (
    <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/90 dark:border-indigo-800/80 rounded-2xl p-4 sm:p-5 shadow-2xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Compass className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                初期設定を完了して、あなた専用のおすすめ学習を表示しましょう
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                目標職種と現在のスキルを設定すると、適合率の可視化やスキルギャップに合わせた学習コースが提案されます（2〜3分で完了）。
              </p>
            </div>

            {/* 進捗チップ */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  hasTargetJobType
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {hasTargetJobType ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>目標職種：{hasTargetJobType ? "設定済み" : "未設定"}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  hasSkills
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {hasSkills ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>初期スキル：{hasSkills ? `${checkedSkillsCount}スキル登録済` : "未設定"}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <span>初期設定を続ける</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            title="このバナーを閉じる（ユーザーメニューからも開けます）"
            aria-label="バナーを閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
