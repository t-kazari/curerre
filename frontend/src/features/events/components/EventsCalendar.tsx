import React from "react";
import { Calendar as CalendarIcon, ChevronUp } from "lucide-react";
import type { StudyEvent } from "@/lib/api";
import type { CalendarDayCell } from "../hooks/useEventsPage";

export interface EventsCalendarProps {
  calendarDays: CalendarDayCell[];
  eventsByDate: Record<string, StudyEvent[]>;
  selectedDate: string | null;
  onSelectDate: (dateStr: string | null) => void;
  onCollapse?: () => void;
}

export function EventsCalendar({
  calendarDays,
  eventsByDate,
  selectedDate,
  onSelectDate,
  onCollapse,
}: EventsCalendarProps) {
  const todayStr = new Date().toISOString().split("T")[0];

  return (
    <div className="lg:col-span-5 bg-white dark:bg-[#131d31] p-5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] shadow-xs">
      <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
        <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
          <span>月間スケジュール</span>
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400 font-mono">日付クリックで絞込</span>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              title="カレンダーを折りたたむ"
              aria-label="カレンダーを折りたたむ"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-400 dark:text-slate-500 mb-2">
        <div className="text-rose-500 font-medium">日</div>
        <div>月</div>
        <div>火</div>
        <div>水</div>
        <div>木</div>
        <div>金</div>
        <div className="text-blue-500 font-medium">土</div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {calendarDays.map((d, idx) => {
          const dayEvents = eventsByDate[d.dateStr] || [];
          const isSelected = selectedDate === d.dateStr;
          const isToday = todayStr === d.dateStr;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : d.dateStr)}
              className={`min-h-[64px] p-1.5 rounded-lg border flex flex-col items-start justify-between text-left transition-all cursor-pointer relative ${
                isSelected
                  ? "bg-slate-100 dark:bg-indigo-950/60 border-slate-900 dark:border-indigo-400 shadow-2xs ring-1 ring-slate-900 dark:ring-indigo-400"
                  : isToday
                  ? "bg-amber-50/40 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/80"
                  : d.isCurrentMonth
                  ? "bg-white dark:bg-slate-800/40 border-slate-100 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-600 hover:dark:bg-slate-800/70"
                  : "bg-slate-50/40 dark:bg-slate-900/20 border-transparent text-slate-300 dark:text-slate-700 opacity-40"
              }`}
            >
              <div className="w-full flex items-center justify-between">
                <span
                  className={`text-xs font-mono font-bold ${
                    isSelected
                      ? "text-slate-900 dark:text-white"
                      : isToday
                      ? "text-amber-700 dark:text-amber-400"
                      : d.isCurrentMonth
                      ? "text-slate-700 dark:text-slate-300"
                      : "text-slate-400"
                  }`}
                >
                  {d.dayNum}
                </span>
                {isToday && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
              </div>

              <div className="w-full space-y-1 mt-1">
                {dayEvents.slice(0, 2).map((ev) => (
                  <div
                    key={ev.id}
                    className={`text-[10px] px-1 py-0.5 rounded-sm truncate font-medium ${
                      ev.is_participating
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                    }`}
                    title={ev.title}
                  >
                    {ev.title}
                  </div>
                ))}
                {dayEvents.length > 2 && (
                  <div className="text-[10px] text-slate-400 font-mono font-bold px-1">
                    +{dayEvents.length - 2}件
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
