import React from "react";
import { Trophy, Award } from "lucide-react";
import type { StudyEventCompleteResult } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";

export interface EventCompletionModalProps {
  result: StudyEventCompleteResult | null;
  onClose: () => void;
}

export function EventCompletionModal({
  result,
  onClose,
}: EventCompletionModalProps) {
  return (
    <Modal open={Boolean(result)} onClose={onClose} size="md">
      {result && (
        <div className="text-center">
          <div className="w-14 h-14 mx-auto mb-4 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center shadow-inner">
            <Trophy className="w-7 h-7 text-amber-500 animate-bounce" />
          </div>

          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            勉強会の開催が完了しました！
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            登壇者および参加者へのスキルポイント加算・バッジ付与が正常に確定しました。
          </p>

          <div className="mt-5 space-y-2.5 bg-slate-50 dark:bg-[#0b0f17] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 text-left">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">
                登壇者 ({result.organizer_name})
              </span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                +{result.organizer_points_added} pt 加算
              </span>
            </div>

            {result.badge_awarded_to_organizer && (
              <div className="p-2 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
                <Award className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  バッジ「<strong>{result.badge_awarded_to_organizer}</strong>」を獲得しました！
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200/60 dark:border-slate-800">
              <span className="font-semibold text-slate-600 dark:text-slate-400">
                参加者（{result.participants_updated_count}名）
              </span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                各自 +{result.participant_points_added} pt 加算
              </span>
            </div>
          </div>

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-100 transition cursor-pointer shadow-xs"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
