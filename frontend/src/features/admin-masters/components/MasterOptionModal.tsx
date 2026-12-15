"use client";

import React from "react";
import { Plus, Save } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import type { MasterOptionCategoryKey } from "@/lib/api";
import type { MasterOptionModalState } from "../types";

interface MasterOptionModalProps {
  modal: MasterOptionModalState;
  existingGroups: string[];
  saving: boolean;
  onChange: React.Dispatch<React.SetStateAction<MasterOptionModalState>>;
  onClose: () => void;
  onSave: () => void;
}

const CATEGORY_LABELS: Record<MasterOptionCategoryKey, string> = {
  project_phase: "担当工程・現場フェーズ",
  industry: "業種",
  project_role: "現場役割名",
};

export function MasterOptionModal({
  modal,
  existingGroups,
  saving,
  onChange,
  onClose,
  onSave,
}: MasterOptionModalProps) {
  const isCreate = modal.mode === "create";
  const isPhase = modal.category_key === "project_phase";
  const categoryLabel =
    CATEGORY_LABELS[modal.category_key] ?? modal.category_key;

  const groupSuggestions = Array.from(
    new Set([
      "IT・開発工程",
      "営業・企画・バックオフィス",
      ...existingGroups.filter(Boolean),
    ])
  );

  return (
    <Modal
      open={modal.open}
      onClose={onClose}
      size="md"
      title={
        isCreate
          ? `${categoryLabel}の選択肢を追加`
          : `${categoryLabel}の選択肢を編集`
      }
      subtitle="フォームのサジェスト候補やチェック項目として表示される内容を編集します。"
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
            leftIcon={
              isCreate ? (
                <Plus className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )
            }
          >
            {isCreate ? "追加する" : "変更を保存"}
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
        {isPhase && (
          <div className="space-y-1.5">
            <label
              htmlFor="master-option-group"
              className="block text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              グループ名
            </label>
            <input
              id="master-option-group"
              type="text"
              list="master-option-group-suggestions"
              value={modal.group_name}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, group_name: e.target.value }))
              }
              placeholder="例: IT・開発工程 / 営業・企画・バックオフィス"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
            <datalist id="master-option-group-suggestions">
              {groupSuggestions.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="master-option-label"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            表示ラベル <span className="text-rose-500">*</span>
          </label>
          <input
            id="master-option-label"
            type="text"
            required
            value={modal.label}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, label: e.target.value }))
            }
            placeholder={
              isPhase
                ? "例: 要件定義"
                : modal.category_key === "industry"
                ? "例: FinTech / 金融"
                : "例: テックリード"
            }
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="master-option-order"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            表示順
          </label>
          <input
            id="master-option-order"
            type="number"
            value={modal.sort_order}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                sort_order: Number(e.target.value) || 0,
              }))
            }
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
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
            <span>有効な選択肢としてフォームに表示する</span>
          </label>
        </div>
      </form>
    </Modal>
  );
}
