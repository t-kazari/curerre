"use client";

import React, { useState } from "react";
import { SkillCategory, UserSkillSummary } from "@/lib/api";
import { CheckCircle2, ChevronDown, ChevronUp, Sparkles, TrendingUp, Check } from "lucide-react";

interface SkillChecklistProps {
  categories: SkillCategory[];
  userSkills: UserSkillSummary[];
  onToggleCheck: (skillId: number, itemId: number) => Promise<{ oldLevel: number; newLevel: number } | void>;
}

export default function SkillChecklist({
  categories,
  userSkills,
  onToggleCheck,
}: SkillChecklistProps) {
  const [expandedSkills, setExpandedSkills] = useState<Record<number, boolean>>({});
  const [levelUpSkillId, setLevelUpSkillId] = useState<number | null>(null);
  const [levelUpMessage, setLevelUpMessage] = useState<string | null>(null);

  const toggleAccordion = (skillId: number) => {
    setExpandedSkills((prev) => ({
      ...prev,
      [skillId]: !prev[skillId],
    }));
  };

  const handleCheck = async (skillId: number, itemId: number, skillName: string) => {
    const result = await onToggleCheck(skillId, itemId);
    if (result && result.newLevel > result.oldLevel) {
      // レベル昇格通知
      setLevelUpSkillId(skillId);
      setLevelUpMessage(`${skillName} のスキルレベルが Lv.${result.newLevel} に昇格しました`);

      // 4秒後に発光とメッセージを消去
      setTimeout(() => {
        setLevelUpSkillId(null);
        setLevelUpMessage(null);
      }, 4000);
    }
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-6">
      {/* レベルアップ通知バナー */}
      {levelUpMessage && (
        <div className="bg-indigo-600 dark:bg-indigo-950/90 text-white p-4 rounded-xl shadow-md border border-indigo-400/30 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4 text-indigo-300" />
            </div>
            <div>
              <p className="text-xs font-semibold text-indigo-300 uppercase tracking-wider">Level Promotion</p>
              <p className="font-bold text-sm sm:text-base text-white">{levelUpMessage}</p>
            </div>
          </div>
          <span className="text-xs font-mono text-indigo-200 bg-indigo-900/60 px-2.5 py-1 rounded-md border border-indigo-700/50">
            CONFIRMED
          </span>
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <span>スキル詳細チェックリスト</span>
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          各項目をチェックすると、配点に応じて合計スコアとスキルレベル (1〜5) が即時計算・反映されます。
        </p>
      </div>

      <div className="space-y-6">
        {categories.map((category) => (
          <div key={category.id} className="space-y-3">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-lg flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400"></span>
              <span>{category.name}</span>
            </h3>

            <div className="space-y-2.5">
              {category.skills.map((skill) => {
                const userSkill = userSkills.find((s) => s.skill_id === skill.id);
                const isExpanded = !!expandedSkills[skill.id];
                const currentLevel = userSkill?.level || 1;
                const totalPoint = userSkill?.total_point ?? 0;
                const checkedIds = userSkill?.checked_item_ids || [];
                const isGlow = levelUpSkillId === skill.id;

                // 次のレベルまでの必要ポイント計算
                const nextThreshold = skill.thresholds.find((th) => th.level === currentLevel + 1);
                const currentThreshold = skill.thresholds.find((th) => th.level === currentLevel);
                const pointsToNext = nextThreshold ? Math.max(0, nextThreshold.min_point - totalPoint) : null;

                // レベル内プログレス率
                let progressPct = 100;
                if (nextThreshold && currentThreshold) {
                  const range = nextThreshold.min_point - currentThreshold.min_point;
                  const currentInRange = totalPoint - currentThreshold.min_point;
                  progressPct = Math.min(100, Math.max(0, Math.round((currentInRange / range) * 100)));
                }

                return (
                  <div
                    key={skill.id}
                    className={`border rounded-xl overflow-hidden transition-all duration-300 ${
                      isGlow
                        ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-md bg-indigo-50/10"
                        : "border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    {/* アコーディオンヘッダー */}
                    <button
                      onClick={() => toggleAccordion(skill.id)}
                      className="w-full px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-[#161d2d]/60 hover:bg-slate-100/70 dark:hover:bg-[#1a2336] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{skill.name}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 hidden md:inline">{skill.description}</span>
                      </div>

                      {/* レベル・素点・あと○ptプログレス */}
                      <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                        {/* プログレスバー */}
                        {pointsToNext !== null ? (
                          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                            <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                              次Lvまで <span className="font-bold text-indigo-600 dark:text-indigo-400">あと {pointsToNext}pt</span>
                            </span>
                            <div className="w-16 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700">
                              <div
                                className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-bold px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                            MAX LEVEL
                          </span>
                        )}

                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-600 text-white shadow-xs">
                          Lv.{currentLevel}
                        </span>
                        <span className="text-xs text-slate-700 dark:text-slate-300 font-mono font-semibold bg-white dark:bg-slate-800 px-2 py-1 rounded border border-slate-200 dark:border-slate-700">
                          {totalPoint} pt
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {/* アコーディオン本体 */}
                    {isExpanded && (
                      <div className="p-4 sm:p-5 bg-white dark:bg-[#121824] border-t border-slate-100 dark:border-slate-800 space-y-4">
                        {/* 閾値基準 */}
                        <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-700 dark:text-slate-300">レベル判定基準:</span>
                          {skill.thresholds.map((th) => (
                            <span
                              key={th.id}
                              className={`px-2 py-0.5 rounded text-xs ${
                                th.level === currentLevel
                                  ? "bg-indigo-600 text-white font-bold"
                                  : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                              }`}
                            >
                              Lv.{th.level}: {th.min_point}~{th.max_point === 999 ? "∞" : th.max_point}pt
                            </span>
                          ))}
                        </div>

                        {/* チェック項目グリッド */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {skill.items.map((item) => {
                            const isChecked = checkedIds.includes(item.id);
                            return (
                              <label
                                key={item.id}
                                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                                  isChecked
                                    ? "bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/80 text-slate-900 dark:text-slate-100 shadow-xs"
                                    : "bg-white dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleCheck(skill.id, item.id, skill.name)}
                                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                />
                                <div className="flex-1 text-xs leading-relaxed font-medium">
                                  <span>{item.title}</span>
                                </div>
                                <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
                                  +{item.point}pt
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
