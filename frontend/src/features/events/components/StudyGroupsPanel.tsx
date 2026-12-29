import React from "react";
import { Users, Plus, MessageSquare } from "lucide-react";
import type { StudyGroupSummary } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { DynamicIcon } from "@/components/ui/DynamicIcon";

export interface StudyGroupsPanelProps {
  groups: StudyGroupSummary[];
  loading: boolean;
  actionLoading: string | null;
  onOpenGroupModal: () => void;
  onToggleMembership: (groupId: number, isMember: boolean) => void;
}

export function StudyGroupsPanel({
  groups,
  loading,
  actionLoading,
  onOpenGroupModal,
  onToggleMembership,
}: StudyGroupsPanelProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
            社内コミュニティ・分科会一覧
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            興味のある技術テーマや資格対策の勉強会チームに参加して、仲間と一緒にスキルアップしましょう。
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGroupModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新しいチームを作る</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center text-slate-400">
          <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-300 border-t-slate-900 mb-2" />
          <p className="text-xs font-medium">チームを読み込み中...</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center">
          <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5" />
          </div>
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            立ち上がっているチームはまだありません
          </h4>
          <p className="text-xs text-slate-500 mt-1">
            あなたが最初のリーダーになって、興味のある分科会を立ち上げてみませんか？
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {groups.map((g) => (
            <div
              key={g.id}
              className="bg-white dark:bg-[#131d31] rounded-xl border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18] p-5 shadow-xs transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-2xs shrink-0">
                      <DynamicIcon iconKey={g.icon} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {g.name}
                      </h4>
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        リーダー: {g.leader_name}
                      </span>
                    </div>
                  </div>

                  {g.is_member && (
                    <Badge variant="success" size="sm" className="whitespace-nowrap shrink-0">
                      参加中
                    </Badge>
                  )}
                </div>

                <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {g.description}
                </p>

                {g.activity_summary && (
                  <div className="mt-3 p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-100 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-bold text-slate-700 dark:text-slate-300">主な活動: </span>
                    <span>{g.activity_summary}</span>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    <strong className="text-slate-700 dark:text-slate-200 font-mono">
                      {g.member_count}
                    </strong>{" "}
                    名
                  </span>
                  {g.chat_channel_url && (
                    <a
                      href={g.chat_channel_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 font-semibold"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> Teams
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onToggleMembership(g.id, g.is_member)}
                  disabled={actionLoading === `group-${g.id}` || g.is_leader}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    g.is_leader
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                      : g.is_member
                      ? "bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50"
                      : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {actionLoading === `group-${g.id}`
                    ? "処理中..."
                    : g.is_leader
                    ? "リーダー"
                    : g.is_member
                    ? "脱退"
                    : "参加する"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
