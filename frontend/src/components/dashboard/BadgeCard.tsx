"use client";

import React from "react";
import Link from "next/link";
import { Award, ArrowRight, ExternalLink } from "lucide-react";
import { UserBadge } from "@/lib/api";

interface BadgeCardProps {
  earnedBadges?: UserBadge[];
}

export default function BadgeCard({ earnedBadges = [] }: BadgeCardProps) {
  const getTierStyle = (tier: string) => {
    switch (tier) {
      case "gold":
        return {
          bg: "from-amber-400 to-yellow-500",
          text: "text-amber-900",
          border: "border-amber-300",
          badgeBg: "bg-amber-100 text-amber-900 border-amber-300",
          label: "Gold",
        };
      case "silver":
        return {
          bg: "from-slate-200 to-slate-400",
          text: "text-slate-800",
          border: "border-slate-300",
          badgeBg: "bg-slate-200 text-slate-800 border-slate-300",
          label: "Silver",
        };
      default:
        return {
          bg: "from-amber-600 to-orange-600",
          text: "text-white",
          border: "border-orange-400",
          badgeBg: "bg-orange-100 text-orange-900 border-orange-200",
          label: "Bronze",
        };
    }
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>社内認定バッジ (Currere LMS)</span>
        </h2>
        <span className="text-xs font-mono font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 rounded-full">
          {earnedBadges.length} 個獲得
        </span>
      </div>

      {earnedBadges.length === 0 ? (
        <div className="text-center py-6 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
          <Award className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">まだ獲得した認定バッジはありません</p>
          <p className="text-xs text-slate-400 mt-0.5">
            学習コースを受講してクイズに合格するとバッジを獲得できます。
          </p>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1 mt-3 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <span>コース一覧へ行く</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {earnedBadges.map((b) => {
            const tierStyle = getTierStyle(b.badge?.badge_tier || "bronze");
            return (
              <div
                key={b.id || b.badge_id}
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100/60 dark:hover:bg-slate-900/70 transition-all"
              >
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${tierStyle.bg} flex items-center justify-center shadow-xs border ${tierStyle.border} shrink-0`}
                >
                  <Award className={`w-5 h-5 ${tierStyle.text}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {b.badge?.name || "認定バッジ"}
                    </span>
                    <span
                      className={`text-xs font-bold px-1.5 py-0.2 rounded border ${tierStyle.badgeBg}`}
                    >
                      {tierStyle.label}
                    </span>
                  </div>
                  {b.badge?.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {b.badge.description}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-0.5">
                    {b.earned_at ? new Date(b.earned_at).toLocaleDateString() : "獲得済"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
