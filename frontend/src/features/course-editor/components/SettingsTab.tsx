"use client";

import React from "react";
import { Award, Clock, Eye, Save } from "lucide-react";
import type {
  CourseAdminDetail,
  LearningTrack,
  SkillCategory,
  SkillItem,
} from "@/lib/api";
import type { BadgeTier } from "../types";

interface SettingsTabProps {
  course: CourseAdminDetail;
  categories: SkillCategory[];
  tracks: LearningTrack[];
  currentSkillItems: SkillItem[];
  saving: boolean;
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  difficulty: string;
  setDifficulty: (v: string) => void;
  estimatedMinutes: number;
  setEstimatedMinutes: (v: number) => void;
  trackId: number | undefined;
  setTrackId: (v: number | undefined) => void;
  skillId: number | undefined;
  setSkillId: (v: number | undefined) => void;
  linkedSkillItemId: number | undefined;
  setLinkedSkillItemId: (v: number | undefined) => void;
  hasBadge: boolean;
  setHasBadge: (v: boolean) => void;
  badgeName: string;
  setBadgeName: (v: string) => void;
  badgeTier: BadgeTier;
  setBadgeTier: (v: BadgeTier) => void;
  badgeIcon: string;
  setBadgeIcon: (v: string) => void;
  badgeDesc: string;
  setBadgeDesc: (v: string) => void;
  onSave: () => void;
}

export function SettingsTab({
  course,
  categories,
  tracks,
  currentSkillItems,
  saving,
  title,
  setTitle,
  description,
  setDescription,
  difficulty,
  setDifficulty,
  estimatedMinutes,
  setEstimatedMinutes,
  trackId,
  setTrackId,
  skillId,
  setSkillId,
  linkedSkillItemId,
  setLinkedSkillItemId,
  hasBadge,
  setHasBadge,
  badgeName,
  setBadgeName,
  badgeTier,
  setBadgeTier,
  badgeIcon,
  setBadgeIcon,
  badgeDesc,
  setBadgeDesc,
  onSave,
}: SettingsTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* 左ペイン: 入力フォーム (7/12) */}
      <div className="lg:col-span-7 bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">コース基本設定</h3>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "保存中..." : "保存する"}</span>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">コースタイトル</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">学習目標・概要</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">所属ラーニングトラック</label>
              <select
                value={trackId || ""}
                onChange={(e) => setTrackId(e.target.value ? Number(e.target.value) : undefined)}
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">トラック所属なし（単体スキルコースとして公開）</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">関連スキル (Skill)</label>
              <select
                value={skillId || ""}
                onChange={(e) => {
                  const newSId = e.target.value ? Number(e.target.value) : undefined;
                  setSkillId(newSId);
                  setLinkedSkillItemId(undefined);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">未選択</option>
                {categories.map((cat) => (
                  <optgroup key={cat.id} label={cat.name}>
                    {cat.skills.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">難易度</label>
              <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {(["beginner", "intermediate", "advanced"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                      difficulty === lvl
                        ? lvl === "beginner"
                          ? "bg-green-600 text-white shadow-xs"
                          : lvl === "intermediate"
                          ? "bg-blue-600 text-white shadow-xs"
                          : "bg-red-600 text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    {lvl === "beginner" ? "初級" : lvl === "intermediate" ? "中級" : "上級"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">想定所要時間 (分)</label>
              <input
                type="number"
                min={5}
                max={300}
                step={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* コース修了時スキル連動 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              修了時自動チェック項目 (Linked Skill Item)
            </label>
            <select
              value={linkedSkillItemId || ""}
              onChange={(e) => setLinkedSkillItemId(e.target.value ? Number(e.target.value) : undefined)}
              disabled={!skillId || currentSkillItems.length === 0}
              className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800"
            >
              <option value="">連動なし (クイズ合格時のスキル加点なし)</option>
              {currentSkillItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} (+{item.point}pt)
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              受講生がクイズに合格してコースを修了した際、このスキル項目が自動でチェックされレベル昇格判定が実行されます。
            </p>
          </div>
        </div>

        {/* 認定バッジ設定カード */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">社内認定バッジの設定</span>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hasBadge}
                onChange={(e) => setHasBadge(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-900 text-indigo-600 focus:ring-indigo-500"
              />
              <span>修了時にバッジを授与する</span>
            </label>
          </div>

          {hasBadge && (
            <div className="bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/70 rounded-2xl p-4 space-y-3 animate-in fade-in">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">バッジ名</label>
                <input
                  type="text"
                  value={badgeName}
                  onChange={(e) => setBadgeName(e.target.value)}
                  placeholder="例: Next.js 16 Certified Pro"
                  className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">バッジTier (格付け)</label>
                  <select
                    value={badgeTier}
                    onChange={(e) => setBadgeTier(e.target.value as BadgeTier)}
                    className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="bronze">Bronze (基礎認定・銅)</option>
                    <option value="silver">Silver (実践認定・銀)</option>
                    <option value="gold">Gold (上級認定・金)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">アイコン種別</label>
                  <select
                    value={badgeIcon}
                    onChange={(e) => setBadgeIcon(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="code">Code (開発・プログラミング)</option>
                    <option value="server">Server (サーバー・バックエンド)</option>
                    <option value="cloud">Cloud (クラウド・インフラ)</option>
                    <option value="zap">Zap (高速化・実践)</option>
                    <option value="award">Award (表彰・リーダーシップ)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">認定基準・説明文</label>
                <textarea
                  rows={2}
                  value={badgeDesc}
                  onChange={(e) => setBadgeDesc(e.target.value)}
                  placeholder="このバッジが証明する能力について記載..."
                  className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 右ペイン: リアルタイム受講カードプレビュー (5/12) */}
      <div className="lg:col-span-5 sticky top-32 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 px-1">
          <span className="flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            受講生画面カード・リアルタイムプレビュー
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">（/courses での表示）</span>
        </div>

        {/* 受講カードモック */}
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-md p-6 space-y-4 hover:shadow-lg transition">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                difficulty === "beginner"
                  ? "bg-green-50 dark:bg-green-950/60 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800"
                  : difficulty === "intermediate"
                  ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                  : "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
              }`}
            >
              {difficulty === "beginner" ? "初級" : difficulty === "intermediate" ? "中級" : "上級"}
            </span>

            <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 text-xs">
              <Clock className="w-3.5 h-3.5" />
              <span>約 {estimatedMinutes} 分</span>
            </div>
          </div>

          <div>
            <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">{title || "コースタイトル"}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1.5 leading-relaxed">
              {description || "コース概要がここに入ります。"}
            </p>
          </div>

          {hasBadge && (
            <div
              className={`rounded-xl p-3 border flex items-center gap-3 ${
                badgeTier === "gold"
                  ? "bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/50 dark:to-yellow-950/40 border-amber-200 dark:border-amber-800"
                  : badgeTier === "silver"
                  ? "bg-gradient-to-r from-slate-50 to-gray-100 dark:from-slate-800 dark:to-slate-900 border-slate-200 dark:border-slate-700"
                  : "bg-gradient-to-r from-amber-50/50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 border-amber-200 dark:border-amber-800"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs text-white ${
                  badgeTier === "gold"
                    ? "bg-gradient-to-br from-yellow-400 to-amber-600"
                    : badgeTier === "silver"
                    ? "bg-gradient-to-br from-slate-400 to-slate-600"
                    : "bg-gradient-to-br from-amber-600 to-orange-700"
                }`}
              >
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-extrabold tracking-wider text-amber-800 dark:text-amber-300">
                  {badgeTier} Certified
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {badgeName || "認定バッジ"}
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
            <span>単元: {course.lessons.length} 件</span>
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">受講を開始する →</span>
          </div>
        </div>
      </div>
    </div>
  );
}
