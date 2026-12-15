import React from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import type {
  StudyEventCreateInput,
  StudyGroupSummary,
  SkillCategory,
} from "@/lib/api";
import { Modal } from "@/components/ui/Modal";

export interface EventCreateModalProps {
  open: boolean;
  onClose: () => void;
  eventForm: StudyEventCreateInput;
  onChangeForm: React.Dispatch<React.SetStateAction<StudyEventCreateInput>>;
  groups: StudyGroupSummary[];
  categories: SkillCategory[];
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function EventCreateModal({
  open,
  onClose,
  eventForm,
  onChangeForm,
  groups,
  categories,
  submitting,
  onSubmit,
}: EventCreateModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="inline-flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          <span>新しい勉強会・イベントを企画</span>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            イベントタイトル <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="例: Next.js 16 App Router ハンズオン勉強会"
            value={eventForm.title}
            onChange={(e) => onChangeForm({ ...eventForm, title: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              イベント種別
            </label>
            <select
              value={eventForm.event_type}
              onChange={(e) =>
                onChangeForm({ ...eventForm, event_type: e.target.value })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            >
              <option value="study">技術勉強会</option>
              <option value="handson">実践ハンズオン</option>
              <option value="lt">LT・成果発表</option>
              <option value="mokumoku">もくもく自習会</option>
              <option value="cert_prep">資格対策セッション</option>
              <option value="other">交流会・その他</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              開催形式
            </label>
            <select
              value={eventForm.location_type}
              onChange={(e) =>
                onChangeForm({ ...eventForm, location_type: e.target.value })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            >
              <option value="online">オンライン (Teams)</option>
              <option value="offline">対面（会議室）</option>
              <option value="hybrid">ハイブリッド</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              開始日時 <span className="text-rose-500">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={eventForm.start_time}
              onChange={(e) =>
                onChangeForm({ ...eventForm, start_time: e.target.value })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              終了日時 <span className="text-rose-500">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={eventForm.end_time}
              onChange={(e) =>
                onChangeForm({ ...eventForm, end_time: e.target.value })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              会議URL / 会議室
            </label>
            <input
              type="text"
              placeholder="TeamsのURLや会議室名"
              value={eventForm.location_url || ""}
              onChange={(e) =>
                onChangeForm({ ...eventForm, location_url: e.target.value })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              定員（名）
            </label>
            <input
              type="number"
              min="1"
              placeholder="無制限の場合は空欄"
              value={eventForm.capacity || ""}
              onChange={(e) =>
                onChangeForm({
                  ...eventForm,
                  capacity: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              主催チーム (任意)
            </label>
            <select
              value={eventForm.group_id || ""}
              onChange={(e) =>
                onChangeForm({
                  ...eventForm,
                  group_id: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            >
              <option value="">個人主催（指定なし）</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              関連スキル (任意)
            </label>
            <select
              value={eventForm.skill_id || ""}
              onChange={(e) =>
                onChangeForm({
                  ...eventForm,
                  skill_id: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
            >
              <option value="">指定なし</option>
              {categories.flatMap((c) =>
                c.skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({c.name})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            イベント内容・アジェンダ <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={4}
            placeholder="勉強会の目的、事前準備、タイムテーブルなどを記載してください"
            value={eventForm.description}
            onChange={(e) =>
              onChangeForm({ ...eventForm, description: e.target.value })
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
            {submitting ? "企画中..." : "イベントを募集開始"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
