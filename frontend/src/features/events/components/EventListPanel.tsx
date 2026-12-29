import React from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  Users,
  Sparkles,
  Tag,
  Trophy,
} from "lucide-react";
import type { StudyEvent } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import {
  getEventTypeBadge,
  getLocationBadge,
  formatEventTime,
} from "../utils/eventDisplay";

export interface EventListPanelProps {
  events: StudyEvent[];
  loading: boolean;
  selectedDate: string | null;
  onClearSelectedDate: () => void;
  actionLoading: string | null;
  completingEventId: number | null;
  canCompleteEvent: (ev: StudyEvent) => boolean;
  onRequestCompleteEvent: (eventId: number, eventTitle: string) => void;
  onToggleParticipation: (eventId: number) => void;
}

export function EventListPanel({
  events,
  loading,
  selectedDate,
  onClearSelectedDate,
  actionLoading,
  completingEventId,
  canCompleteEvent,
  onRequestCompleteEvent,
  onToggleParticipation,
}: EventListPanelProps) {
  return (
    <div className="lg:col-span-7 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            {selectedDate
              ? `${selectedDate.replace(/-/g, "/")} のイベント (${events.length}件)`
              : `直近の勉強会・イベント (${events.length}件)`}
          </span>
        </h3>
        {selectedDate && (
          <button
            type="button"
            onClick={onClearSelectedDate}
            className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            すべて表示
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center text-slate-400">
          <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-300 border-t-slate-900 mb-2" />
          <p className="text-xs font-medium">読み込み中...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center">
          <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg flex items-center justify-center mx-auto mb-3">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            該当するイベントがありません
          </h4>
          <p className="text-xs text-slate-500 mt-1">
            条件を変更するか、右上の「＋ イベントを企画・募集」から新しいイベントを開催してみましょう。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => {
            const isFull = ev.is_full && !ev.is_participating;
            const isCompleted = ev.status === "completed";
            const canComplete = canCompleteEvent(ev);

            return (
              <div
                key={ev.id}
                className={`bg-white dark:bg-[#131d31] rounded-xl border transition-all p-5 shadow-xs ${
                  isCompleted
                    ? "border-slate-200/80 dark:border-white/[0.08] opacity-95"
                    : ev.is_participating
                    ? "border-emerald-300 dark:border-emerald-800/80 ring-1 ring-emerald-400/20"
                    : "border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18]"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isCompleted ? (
                        <Badge variant="success" size="sm" className="whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>開催完了・実績確定</span>
                        </Badge>
                      ) : (
                        <Badge variant="info" size="sm" className="whitespace-nowrap shrink-0">
                          <Clock className="w-3 h-3 text-sky-600 shrink-0" />
                          <span>参加募集中</span>
                        </Badge>
                      )}
                      <span className="inline-flex whitespace-nowrap shrink-0">
                        {getEventTypeBadge(ev.event_type)}
                      </span>
                      <span className="inline-flex whitespace-nowrap shrink-0">
                        {getLocationBadge(ev.location_type)}
                      </span>
                      {ev.group_name && (
                        <Badge variant="default" size="sm" className="whitespace-nowrap shrink-0">
                          <Users className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>{ev.group_name}</span>
                        </Badge>
                      )}
                      {ev.skill_name && (
                        <Badge variant="purple" size="sm" className="whitespace-nowrap shrink-0">
                          <Sparkles className="w-3 h-3 text-purple-600 shrink-0" />
                          <span>登壇+2pt / 参加+1pt 対象</span>
                        </Badge>
                      )}
                    </div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {ev.title}
                    </h4>
                  </div>

                  {!isCompleted && ev.is_participating && (
                    <Badge variant="success" size="sm" className="whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>参加登録済</span>
                    </Badge>
                  )}
                </div>

                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                  {ev.description}
                </p>

                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatEventTime(ev.start_time, ev.end_time)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>主催: {ev.organizer_name}</span>
                      {ev.skill_name && (
                        <span className="inline-flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded font-medium border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0">
                          <Tag className="w-2.5 h-2.5 shrink-0" /> {ev.skill_name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right whitespace-nowrap shrink-0">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 font-mono">
                        {ev.participant_count}
                        {ev.capacity ? ` / ${ev.capacity}名` : "名"}
                      </div>
                      {!isCompleted && ev.capacity && (
                        <div className="text-[11px] text-slate-400 font-mono">
                          {ev.capacity - ev.participant_count > 0
                            ? `残り ${ev.capacity - ev.participant_count} 枠`
                            : "満席"}
                        </div>
                      )}
                    </div>

                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>実績確定済</span>
                      </span>
                    ) : canComplete ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRequestCompleteEvent(ev.id, ev.title)}
                          disabled={completingEventId === ev.id}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg shadow-2xs bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          <span>
                            {completingEventId === ev.id ? "加点処理中..." : "開催完了＆加点確定"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleParticipation(ev.id)}
                        disabled={
                          actionLoading === `event-${ev.id}` ||
                          (isFull && !ev.is_participating) ||
                          ev.is_organizer
                        }
                        className={`px-4 py-2 text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          ev.is_organizer
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                            : ev.is_participating
                            ? "bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50"
                            : isFull
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                        }`}
                      >
                        {actionLoading === `event-${ev.id}`
                          ? "処理中..."
                          : ev.is_organizer
                          ? "主催者"
                          : ev.is_participating
                          ? "参加をキャンセル"
                          : isFull
                          ? "満席"
                          : "参加登録する"}
                      </button>
                    )}
                  </div>
                </div>

                {ev.participants && ev.participants.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-50 dark:border-white/[0.04] flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400 font-medium whitespace-nowrap shrink-0">
                      {isCompleted ? "参加実績（加点者）:" : "参加予定者:"}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ev.participants.slice(0, 6).map((p) => (
                        <span
                          key={p.id}
                          className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md font-medium border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0"
                        >
                          {p.user_name}
                        </span>
                      ))}
                      {ev.participants.length > 6 && (
                        <span className="text-xs text-slate-400 font-mono whitespace-nowrap shrink-0">
                          他 {ev.participants.length - 6}名
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
