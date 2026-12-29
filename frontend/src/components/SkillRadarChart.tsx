"use client";

import React, { useState, useSyncExternalStore } from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";
import { UserSkillSummary, JobType, SkillCategory } from "@/lib/api";
import { calculateJobReadiness } from "@/lib/skillCalc";
import { BarChart3, PieChart, TrendingUp, AlertCircle, ArrowRight, Check } from "lucide-react";

const emptySubscribe = () => () => {};

function subscribeDarkClass(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getIsDarkSnapshot() {
  return document.documentElement.classList.contains("dark");
}

interface SkillRadarChartProps {
  userSkills: UserSkillSummary[];
  categories: SkillCategory[];
  targetJobType?: JobType | null;
  targetJobTypeName?: string | null;
}

export default function SkillRadarChart({
  userSkills,
  categories,
  targetJobType,
  targetJobTypeName,
}: SkillRadarChartProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDarkTheme = useSyncExternalStore(
    subscribeDarkClass,
    getIsDarkSnapshot,
    () => false
  );
  const [viewMode, setViewMode] = useState<"radar" | "bars">("radar");
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<number | "all">("all");

  if (!isMounted) {
    return <div className="h-64 flex items-center justify-center text-xs text-slate-400">チャート読み込み中...</div>;
  }

  // 1. 目標職種スキルのマップ作成
  const benchmarkMap = new Map<number, number>();
  if (targetJobType && targetJobType.benchmarks) {
    targetJobType.benchmarks.forEach((b) => {
      benchmarkMap.set(b.skill_id, b.target_level);
    });
  }

  // カテゴリ別フィルタリング
  const filteredSkills = selectedCategoryTab === "all"
    ? userSkills
    : userSkills.filter((s) => s.category_id === selectedCategoryTab);

  const radarChartData = filteredSkills.map((sk) => {
    const targetLevel = benchmarkMap.get(sk.skill_id) || 0;
    return {
      skill: sk.skill_name,
      currentLevel: sk.level,
      targetLevel: targetLevel,
      fullMark: 5,
    };
  });

  // 2. 目標適合率（Readiness）とギャップTOP3の計算
  const userSkillMap = new Map<number, UserSkillSummary>();
  userSkills.forEach((sk) => {
    userSkillMap.set(sk.skill_id, sk);
  });
  const masterSkillNameMap = new Map<number, string>();
  categories.forEach((cat) => {
    cat.skills.forEach((s) => {
      masterSkillNameMap.set(s.id, s.name);
    });
  });

  const gaps: { skillName: string; current: number; target: number; gap: number }[] = [];
  if (targetJobType && targetJobType.benchmarks) {
    targetJobType.benchmarks.forEach((b) => {
      if (b.target_level > 0) {
        const userSk = userSkillMap.get(b.skill_id);
        const currentLvl = userSk?.level ?? 1;
        if (b.target_level > currentLvl) {
          gaps.push({
            skillName:
              userSk?.skill_name ||
              b.skill_name ||
              masterSkillNameMap.get(b.skill_id) ||
              `スキル#${b.skill_id}`,
            current: currentLvl,
            target: b.target_level,
            gap: b.target_level - currentLvl,
          });
        }
      }
    });
  }

  const readinessPct = calculateJobReadiness(userSkills, targetJobType);
  gaps.sort((a, b) => b.gap - a.gap);
  const topGaps = gaps.slice(0, 3);

  return (
    <div className="space-y-4">
      {/* コントロールヘッダー: 目標適合率 ＆ 表示切り替えトグル */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        {/* 目標職種サマリ */}
        <div className="flex items-center gap-3">
          {readinessPct !== null ? (
            <div className="flex items-center gap-2 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 px-3 py-1.5 rounded-xl">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                {targetJobTypeName || "目標職種"} 要件適合率:
              </span>
              <span className="text-sm font-bold text-indigo-700 dark:text-indigo-300">{readinessPct}%</span>
            </div>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">目標職種を選択すると適合度が表示されます</span>
          )}
        </div>

        {/* チャート ⇄ リスト切り替えスイッチ */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700">
          <button
            onClick={() => setViewMode("radar")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              viewMode === "radar"
                ? "bg-white dark:bg-slate-700 text-indigo-700 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>レーダー</span>
          </button>
          <button
            onClick={() => setViewMode("bars")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              viewMode === "bars"
                ? "bg-white dark:bg-slate-700 text-indigo-700 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>リスト/バー</span>
          </button>
        </div>
      </div>

      {/* 重点ギャップ TOP3 サマリ */}
      {topGaps.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 p-3 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center gap-2">
          <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1 shrink-0">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            重点ギャップ:
          </span>
          <div className="flex flex-wrap gap-2">
            {topGaps.map((g) => (
              <span
                key={g.skillName}
                className="bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-900/80 font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 text-xs shadow-xs"
              >
                <span>{g.skillName}: Lv.{g.current}</span>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span className="text-rose-600 dark:text-rose-400 font-bold">目標Lv.{g.target}</span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">(-{g.gap})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* モード1: レーダーチャート表示（カテゴリ別タブ付き） */}
      {viewMode === "radar" ? (
        <div className="space-y-3">
          {/* カテゴリ別タブ（軸数制限用） */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              onClick={() => setSelectedCategoryTab("all")}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                selectedCategoryTab === "all"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              総合サマリ
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategoryTab(cat.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  selectedCategoryTab === cat.id
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* レーダーチャート描画エリア */}
          <div className="w-full h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart
                cx="50%"
                cy="50%"
                outerRadius="65%"
                margin={{ top: 12, right: 28, bottom: 16, left: 28 }}
                data={radarChartData}
              >
                <PolarGrid stroke={isDarkTheme ? "#334155" : "#e2e8f0"} />
                <PolarAngleAxis
                  dataKey="skill"
                  tickFormatter={(v: string) => (v.length > 9 ? `${v.slice(0, 8)}…` : v)}
                  tick={{
                    fill: isDarkTheme ? "#e2e8f0" : "#475569",
                    fontSize: 11,
                    fontWeight: 500,
                  }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 5]}
                  ticks={[1, 2, 3, 4, 5]}
                  stroke={isDarkTheme ? "#475569" : "#cbd5e1"}
                  tick={{ fontSize: 10, fill: isDarkTheme ? "#94a3b8" : "#64748b" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDarkTheme ? "#1e293b" : "#ffffff",
                    borderRadius: "12px",
                    border: isDarkTheme ? "1px solid #334155" : "1px solid #e2e8f0",
                    color: isDarkTheme ? "#f8fafc" : "#0f172a",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                  }}
                  formatter={(value, name) => [
                    `Lv.${value ?? ""}`,
                    name === "currentLevel" ? "現在のレベル" : `${targetJobTypeName || "目標職種"}基準`,
                  ]}
                />
                <Legend
                  verticalAlign="bottom"
                  height={28}
                  wrapperStyle={{ paddingTop: 12, fontSize: 11 }}
                  formatter={(value) =>
                    value === "currentLevel" ? "現在のスキルレベル (1~5)" : `${targetJobTypeName || "目標職種"}要求水準`
                  }
                />
                <Radar
                  name="currentLevel"
                  dataKey="currentLevel"
                  stroke="#4f46e5"
                  fill="#6366f1"
                  fillOpacity={0.35}
                />
                {targetJobType && (
                  <Radar
                    name="targetLevel"
                    dataKey="targetLevel"
                    stroke="#dc2626"
                    strokeDasharray="4 4"
                    fill="#ef4444"
                    fillOpacity={0.15}
                  />
                )}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        /* モード2: リスト/横バー形式 */
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {userSkills.map((sk) => {
            const targetLvl = benchmarkMap.get(sk.skill_id) || 0;
            const currentPct = (sk.level / 5) * 100;
            const targetPct = (targetLvl / 5) * 100;
            const isTargetMet = targetLvl > 0 && sk.level >= targetLvl;

            return (
              <div
                key={sk.skill_id}
                className="p-3 bg-slate-50/80 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{sk.skill_name}</span>
                    <span className="text-xs text-slate-400">({sk.category_name})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">現在: Lv.{sk.level}</span>
                    {targetLvl > 0 && (
                      <span className={`font-semibold inline-flex items-center gap-1 ${isTargetMet ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                        <span>/ 目標: Lv.{targetLvl}</span>
                        {isTargetMet ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-bold">
                            <Check className="w-3 h-3" /> 達成
                          </span>
                        ) : (
                          <span>(あと{targetLvl - sk.level})</span>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {/* ゲージバー */}
                <div className="relative w-full h-2.5 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                  {/* 現在値バー */}
                  <div
                    className="absolute top-0 left-0 h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                    style={{ width: `${currentPct}%` }}
                  />
                  {/* 目標マーカー */}
                  {targetLvl > 0 && (
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-rose-500 z-10"
                      style={{ left: `${targetPct}%` }}
                      title={`目標基準: Lv.${targetLvl}`}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
