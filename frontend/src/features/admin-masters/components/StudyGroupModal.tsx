"use client";

import React from "react";
import { Save } from "lucide-react";
import { Button, IconPicker, Modal } from "@/components/ui";
import type { SkillCategory } from "@/lib/api";
import type { StudyGroupModalState } from "../types";

interface StudyGroupModalProps {
  modal: StudyGroupModalState;
  skillCategories: SkillCategory[];
  saving: boolean;
  onChange: React.Dispatch<React.SetStateAction<StudyGroupModalState>>;
  onClose: () => void;
  onSave: () => void;
}

export function StudyGroupModal({
  modal,
  skillCategories,
  saving,
  onChange,
  onClose,
  onSave,
}: StudyGroupModalProps) {
  return (
    <Modal
      open={modal.open}
      onClose={onClose}
      size="lg"
      title="勉強会グループを編集"
      subtitle="グループ名称・説明・スキルカテゴリ・アイコン・有効/休止状態を変更します。"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            キャンセル
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            onClick={onSave}
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            変更を保存
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="master-group-name"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            グループ名 <span className="text-rose-500">*</span>
          </label>
          <input
            id="master-group-name"
            type="text"
            required
            value={modal.name}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="例: AWS クラウド実践勉強会"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="master-group-desc"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            説明 <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="master-group-desc"
            rows={3}
            required
            value={modal.description}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="活動目的や参加対象を入力してください。"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="master-group-category"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            スキルカテゴリ
          </label>
          <select
            id="master-group-category"
            value={modal.category_id}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, category_id: e.target.value }))
            }
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          >
            <option value="">未分類</option>
            {skillCategories.map((cat) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
            アイコン
          </span>
          <IconPicker
            value={modal.icon_name}
            onChange={(key) => onChange((prev) => ({ ...prev, icon_name: key }))}
          />
        </div>

        <div className="pt-1">
          <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={modal.is_active}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, is_active: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
            />
            <span>有効（チェックを外すと「休止中」として扱われます）</span>
          </label>
        </div>
      </form>
    </Modal>
  );
}
