import React from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { StudyGroupSummary } from "@/lib/api";

export interface EventsFilterBarProps {
  year: number;
  month: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  selectedType: string;
  onChangeType: (value: string) => void;
  selectedGroupId: number | null;
  onChangeGroupId: (value: number | null) => void;
  groups: StudyGroupSummary[];
  myEventsOnly: boolean;
  onChangeMyEventsOnly: (checked: boolean) => void;
  selectedDate: string | null;
  onClearSelectedDate: () => void;
}

export function EventsFilterBar({
  year,
  month,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  selectedType,
  onChangeType,
  selectedGroupId,
  onChangeGroupId,
  groups,
  myEventsOnly,
  onChangeMyEventsOnly,
  selectedDate,
  onClearSelectedDate,
}: EventsFilterBarProps) {
  return (
    <div className="bg-white dark:bg-[#131d31] p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] shadow-2xs flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-2.5">
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onPrevMonth}
            className="p-1.5 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition-all cursor-pointer"
            title="前月"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-3 text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
            {year}年 {month}月
          </span>
          <button
            type="button"
            onClick={onNextMonth}
            className="p-1.5 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition-all cursor-pointer"
            title="翌月"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={onCurrentMonth}
          className="px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-lg transition-all cursor-pointer"
        >
          今月
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={selectedType}
          onChange={(e) => onChangeType(e.target.value)}
          className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10"
        >
          <option value="all">すべての種別</option>
          <option value="study">技術勉強会</option>
          <option value="handson">実践ハンズオン</option>
          <option value="lt">LT・成果発表</option>
          <option value="mokumoku">もくもく自習会</option>
          <option value="cert_prep">資格対策セッション</option>
          <option value="other">交流会・その他</option>
        </select>

        <select
          value={selectedGroupId || ""}
          onChange={(e) =>
            onChangeGroupId(e.target.value ? Number(e.target.value) : null)
          }
          className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 max-w-[180px] truncate"
        >
          <option value="">すべてのチーム</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300 select-none">
          <input
            type="checkbox"
            checked={myEventsOnly}
            onChange={(e) => onChangeMyEventsOnly(e.target.checked)}
            className="w-3.5 h-3.5 rounded-xs text-slate-900 focus:ring-slate-900"
          />
          <span>参加予定のみ</span>
        </label>

        {selectedDate && (
          <button
            type="button"
            onClick={onClearSelectedDate}
            className="px-2.5 py-1 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>{selectedDate.replace(/-/g, "/")} 絞り込み中</span>
            <X className="w-3 h-3 text-slate-400 hover:text-slate-700" />
          </button>
        )}
      </div>
    </div>
  );
}
