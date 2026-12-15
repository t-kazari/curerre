import React from "react";
import { Users } from "lucide-react";
import type { StudyGroupCreateInput } from "@/lib/api";
import { IconPicker } from "@/components/ui/IconPicker";
import { Modal } from "@/components/ui/Modal";

export interface GroupCreateModalProps {
  open: boolean;
  onClose: () => void;
  groupForm: StudyGroupCreateInput;
  onChangeForm: React.Dispatch<React.SetStateAction<StudyGroupCreateInput>>;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function GroupCreateModal({
  open,
  onClose,
  groupForm,
  onChangeForm,
  submitting,
  onSubmit,
}: GroupCreateModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          <span>新しい勉強会チーム・分科会を立ち上げる</span>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            チームのシンボルアイコンを選択
          </label>
          <IconPicker
            value={groupForm.icon || "code"}
            onChange={(key) => onChangeForm({ ...groupForm, icon: key })}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            チーム・分科会名 <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="例: フロントエンド最新技術研究会"
            value={groupForm.name}
            onChange={(e) => onChangeForm({ ...groupForm, name: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            主な活動内容・頻度
          </label>
          <input
            type="text"
            placeholder="例: 月1回のLT大会ともくもく会を定期開催"
            value={groupForm.activity_summary || ""}
            onChange={(e) =>
              onChangeForm({ ...groupForm, activity_summary: e.target.value })
            }
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            Teams / Slack リンク (任意)
          </label>
          <input
            type="url"
            placeholder="https://teams.microsoft.com/..."
            value={groupForm.chat_channel_url || ""}
            onChange={(e) =>
              onChangeForm({ ...groupForm, chat_channel_url: e.target.value })
            }
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            チームの目的・紹介文 <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={4}
            placeholder="どんなメンバーを募集しているか、何を目指すグループかを記載してください"
            value={groupForm.description}
            onChange={(e) =>
              onChangeForm({ ...groupForm, description: e.target.value })
            }
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden leading-relaxed"
          />
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs rounded-lg transition-all cursor-pointer"
          >
            {submitting ? "立ち上げ中..." : "チームを立ち上げる"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
