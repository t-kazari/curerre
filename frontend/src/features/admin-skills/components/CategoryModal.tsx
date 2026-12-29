"use client";

import React, { useId } from "react";
import { Modal } from "@/components/ui";
import type { CategoryModalState } from "../types";

interface CategoryModalProps {
  modal: CategoryModalState;
  onChange: React.Dispatch<React.SetStateAction<CategoryModalState>>;
  onSave: () => void;
}

export function CategoryModal({ modal, onChange, onSave }: CategoryModalProps) {
  const nameId = useId();
  const sortOrderId = useId();
  const closeModal = () => onChange((prev) => ({ ...prev, isOpen: false }));

  return (
    <Modal
      open={modal.isOpen}
      onClose={closeModal}
      size="md"
      title={modal.mode === "create" ? "新規カテゴリ追加" : "カテゴリ編集"}
      footer={
        <>
          <button
            type="button"
            onClick={closeModal}
            className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
          >
            保存する
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label
            htmlFor={nameId}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            カテゴリ名 *
          </label>
          <input
            id={nameId}
            type="text"
            placeholder="例: クラウド & インフラ"
            value={modal.name}
            onChange={(e) => onChange((prev) => ({ ...prev, name: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label
            htmlFor={sortOrderId}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            表示順（並び順）
          </label>
          <input
            id={sortOrderId}
            type="number"
            value={modal.sort_order}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, sort_order: Number(e.target.value) || 0 }))
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>
    </Modal>
  );
}
