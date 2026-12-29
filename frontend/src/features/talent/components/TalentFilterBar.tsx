"use client";

import React from "react";
import { Search, Filter, Sparkles } from "lucide-react";
import type { Certification, Skill } from "@/lib/api";

interface TalentFilterBarProps {
  keyword: string;
  onChangeKeyword: (value: string) => void;
  selectedDepartment: string;
  onChangeDepartment: (value: string) => void;
  departments: string[];
  selectedCertId: number | "";
  onChangeCertId: (value: number | "") => void;
  certifications: Certification[];
  selectedSkillId: number | "";
  onChangeSkillId: (value: number | "") => void;
  allSkills: Skill[];
  selectedMinLevel: number | "";
  onChangeMinLevel: (value: number | "") => void;
  isMentorOnly: boolean;
  onChangeMentorOnly: (value: boolean) => void;
  isManagerRole: boolean;
  selectedAvailability: string;
  onChangeAvailability: (value: string) => void;
  resultCount: number;
}

export function TalentFilterBar({
  keyword,
  onChangeKeyword,
  selectedDepartment,
  onChangeDepartment,
  departments,
  selectedCertId,
  onChangeCertId,
  certifications,
  selectedSkillId,
  onChangeSkillId,
  allSkills,
  selectedMinLevel,
  onChangeMinLevel,
  isMentorOnly,
  onChangeMentorOnly,
  isManagerRole,
  selectedAvailability,
  onChangeAvailability,
  resultCount,
}: TalentFilterBarProps) {
  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        {/* キーワード（デバウンス検索） */}
        <div className="sm:col-span-2 lg:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => onChangeKeyword(e.target.value)}
            placeholder="氏名・ヨミガナ・部署・キャリア志向で検索..."
            className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-900"
          />
        </div>

        {/* 部署 */}
        <div className="lg:col-span-3">
          <select
            value={selectedDepartment}
            onChange={(e) => onChangeDepartment(e.target.value)}
            className="w-full py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-900"
          >
            <option value="">すべての部署</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        {/* 資格フィルター */}
        <div className="lg:col-span-4">
          <select
            value={selectedCertId}
            onChange={(e) =>
              onChangeCertId(e.target.value ? Number(e.target.value) : "")
            }
            className="w-full py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-900"
          >
            <option value="">保有資格で絞り込み（全て）</option>
            {certifications.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* スキルレベル & メンター絞り込み */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> スキル条件:
          </span>
          <select
            value={selectedSkillId}
            onChange={(e) =>
              onChangeSkillId(e.target.value ? Number(e.target.value) : "")
            }
            className="py-1.5 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 focus:bg-white dark:focus:bg-slate-900"
          >
            <option value="">スキルを選択</option>
            {allSkills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {selectedSkillId && (
            <select
              value={selectedMinLevel}
              onChange={(e) =>
                onChangeMinLevel(e.target.value ? Number(e.target.value) : "")
              }
              className="py-1.5 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 focus:bg-white dark:focus:bg-slate-900 font-medium"
            >
              <option value="">レベル指定なし</option>
              <option value="2">Lv.2 以上</option>
              <option value="3">Lv.3 以上</option>
              <option value="4">Lv.4 以上</option>
              <option value="5">Lv.5 (最高水準)</option>
            </select>
          )}

          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors">
            <input
              type="checkbox"
              checked={isMentorOnly}
              onChange={(e) => onChangeMentorOnly(e.target.checked)}
              className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
            />
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>メンター受付中のみ表示</span>
          </label>

          {isManagerRole && (
            <select
              value={selectedAvailability}
              onChange={(e) => onChangeAvailability(e.target.value)}
              className="py-1.5 px-2.5 rounded-md border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200 bg-indigo-50/70 dark:bg-indigo-950/50"
            >
              <option value="">稼働状況: すべて</option>
              <option value="available">アサイン可能（待機＋空き）</option>
              <option value="bench">待機中 (0%)</option>
              <option value="partial">空きあり (1〜99%)</option>
              <option value="releasing_soon">60日以内リリース予定</option>
              <option value="full">満稼働 (100%)</option>
              <option value="overloaded">過負荷 (&gt;100%)</option>
            </select>
          )}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          該当件数:{" "}
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {resultCount}
          </span>{" "}
          名
        </div>
      </div>
    </div>
  );
}
