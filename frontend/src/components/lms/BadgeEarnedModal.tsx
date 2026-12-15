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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 relative overflow-hidden text-center transform transition-all scale-100">
        {/* 背景装飾 */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-32 bg-gradient-to-b from-blue-100/60 to-transparent rounded-full blur-2xl pointer-events-none" />

        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition-colors"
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

        <div className="text-lg font-bold text-blue-700 mb-3">
          {badge.name}
        </div>

        <p className="text-sm text-slate-600 mb-6 px-2 leading-relaxed">
          {badge.description || "コースの全課程を修了し、実務水準の知識を身につけました。自律成長の轍（Currere）に新たな実績が刻まれました！"}
        </p>

        {/* スキル自動連動レポート */}
        {skillUpdates && skillUpdates.length > 0 && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 mb-6 text-left shadow-inner">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-900 uppercase tracking-wider mb-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              スキルチェック自動連動レポート
            </div>
            <div className="space-y-2">
              {skillUpdates.map((su) => (
                <div key={su.skill_id} className="text-xs bg-white dark:bg-slate-900/60 p-2.5 rounded-xl border border-blue-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{su.skill_name}</div>
                    {su.unlocked_item_title && (
                      <div className="text-[11px] text-slate-500 truncate max-w-[200px] flex items-center gap-1">
                        <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{su.unlocked_item_title}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-mono inline-flex items-center gap-1">
                      <span>{su.previous_point}pt</span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <strong className="text-blue-600">{su.new_point}pt</strong>
                    </span>
                    {su.new_level > su.previous_level ? (
                      <span className="bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1">
                        <span>Lv.{su.previous_level}</span>
                        <ArrowRight className="w-3 h-3 text-green-700" />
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
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            閉じる
          </button>
          {onContinue && (
            <button
              onClick={onContinue}
              className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-indigo-700 shadow-md transition-all flex items-center justify-center gap-2"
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
