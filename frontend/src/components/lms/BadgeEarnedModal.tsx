"use client";

import React, { useEffect } from "react";
import confetti from "canvas-confetti";
import { Award, ArrowRight, Sparkles, X, Check } from "lucide-react";
import { Badge, SkillLevelChangeReport } from "@/lib/api";

interface BadgeEarnedModalProps {
  badge: Badge | null;
  skillUpdates: SkillLevelChangeReport[];
  isOpen: boolean;
  onClose: () => void;
  onContinue?: () => void;
}

export default function BadgeEarnedModal({
  badge,
  skillUpdates,
  isOpen,
  onClose,
  onContinue,
}: BadgeEarnedModalProps) {
  useEffect(() => {
    if (isOpen) {
      // 紙吹雪エフェクト (左右からのダブルバースト)
      const count = 200;
      const defaults = { origin: { y: 0.7 } };

      function fire(particleRatio: number, opts: confetti.Options) {
        confetti({
          ...defaults,
          ...opts,
          particleCount: Math.floor(count * particleRatio),
        });
      }

      fire(0.25, { spread: 26, startVelocity: 55 });
      fire(0.2, { spread: 60 });
      fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
      fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
      fire(0.1, { spread: 120, startVelocity: 45 });
    }
  }, [isOpen]);

  if (!isOpen || !badge) return null;

  const getTierStyle = (tier: string) => {
    switch (tier) {
      case "gold":
        return {
          bg: "from-amber-400 via-yellow-300 to-amber-500",
          border: "border-amber-300",
          text: "text-amber-900",
          glow: "shadow-amber-400/50",
          label: "Gold 認定",
        };
      case "silver":
        return {
          bg: "from-slate-200 via-gray-100 to-slate-300",
          border: "border-slate-300",
          text: "text-slate-800",
          glow: "shadow-slate-400/50",
          label: "Silver 認定",
        };
      default:
        return {
          bg: "from-amber-600 via-orange-500 to-amber-700",
          border: "border-amber-600",
          text: "text-white",
          glow: "shadow-orange-500/50",
          label: "Bronze 認定",
        };
    }
  };

  const tierStyle = getTierStyle(badge.badge_tier);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="コース修了・バッジ獲得"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 relative overflow-hidden text-center transform transition-all scale-100">
        {/* 背景装飾 */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-32 bg-gradient-to-b from-blue-100/60 dark:from-blue-900/30 to-transparent rounded-full blur-2xl pointer-events-none" />

        <button
          type="button"
          onClick={onClose}
          aria-label="モーダルを閉じる"
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* 祝賀バッジグラフィック */}
        <div className="relative mx-auto mb-5 w-24 h-24 flex items-center justify-center">
          <div className={`absolute inset-0 rounded-full bg-gradient-to-br ${tierStyle.bg} opacity-30 animate-ping`} />
          <div className={`relative w-24 h-24 rounded-full bg-gradient-to-br ${tierStyle.bg} border-4 ${tierStyle.border} shadow-xl flex items-center justify-center ${tierStyle.glow}`}>
            <Award className={`w-12 h-12 ${tierStyle.text} drop-shadow`} />
          </div>
          <div className="absolute -bottom-1 -right-1 bg-blue-600 text-white p-1.5 rounded-full shadow-md">
            <Sparkles className="w-4 h-4 text-amber-300 animate-spin" />
          </div>
        </div>

        <span className={`inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-2 bg-gradient-to-r ${tierStyle.bg} ${tierStyle.text} shadow-sm`}>
          {tierStyle.label}
        </span>

        <h3 className="text-2xl font-black text-slate-900 dark:text-slate-100 mb-2 tracking-tight">
          コース修了 ＆ バッジ獲得！
        </h3>

        <div className="text-lg font-bold text-blue-700 dark:text-blue-400 mb-3">
          {badge.name}
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 px-2 leading-relaxed">
          {badge.description || "コースの全課程を修了し、実務水準の知識を身につけました。自律成長の轍（Currere）に新たな実績が刻まれました！"}
        </p>

        {/* スキル自動連動レポート */}
        {skillUpdates && skillUpdates.length > 0 && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border border-blue-200 dark:border-blue-800/60 rounded-xl p-4 mb-6 text-left shadow-inner">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200 uppercase tracking-wider mb-2">
              <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              スキルチェック自動連動レポート
            </div>
            <div className="space-y-2">
              {skillUpdates.map((su) => (
                <div key={su.skill_id} className="text-xs bg-white dark:bg-slate-900/60 p-2.5 rounded-xl border border-blue-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{su.skill_name}</div>
                    {su.unlocked_item_title && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px] flex items-center gap-1">
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{su.unlocked_item_title}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-500 dark:text-slate-400 font-mono inline-flex items-center gap-1">
                      <span>{su.previous_point}pt</span>
                      <ArrowRight className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                      <strong className="text-blue-600 dark:text-blue-400">{su.new_point}pt</strong>
                    </span>
                    {su.new_level > su.previous_level ? (
                      <span className="bg-green-100 dark:bg-emerald-950/70 text-green-800 dark:text-emerald-300 border border-transparent dark:border-emerald-800/60 font-bold px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1">
                        <span>Lv.{su.previous_level}</span>
                        <ArrowRight className="w-3 h-3 text-green-700 dark:text-emerald-400" />
                        <span>Lv.{su.new_level} UP!</span>
                      </span>
                    ) : (
                      <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium px-2 py-0.5 rounded text-[11px]">
                        Lv.{su.new_level}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* アクションボタン */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            閉じる
          </button>
          {onContinue && (
            <button
              type="button"
              onClick={onContinue}
              className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-indigo-700 shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>次の学習へ</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
