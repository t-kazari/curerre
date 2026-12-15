"use client";

import React from "react";
import { Plus, Save } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import type { DepartmentModalState } from "../types";

interface DepartmentModalProps {
  modal: DepartmentModalState;
  saving: boolean;
  onChange: React.Dispatch<React.SetStateAction<DepartmentModalState>>;
  onClose: () => void;
  onSave: () => void;
}

export function DepartmentModal({
  modal,
  saving,
  onChange,
  onClose,
  onSave,
}: DepartmentModalProps) {
  const isCreate = modal.mode === "create";
  const isRenamed =
    !isCreate &&
    modal.name.trim().length > 0 &&
    modal.name.trim() !== modal.originalName;

  return (
    <Modal
      open={modal.open}
      onClose={onClose}
      size="md"
      title={isCreate ? "新規部署を追加" : "部署マスタを編集"}
      subtitle={
        isCreate
          ? "組織の新しい部署を登録します。"
          : "部署名・表示順・有効状態を更新します。"
      }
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
        <div className="space-y-1.5">
          <label
            htmlFor="master-dept-name"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            部署名 <span className="text-rose-500">*</span>
          </label>
          <input
            id="master-dept-name"
            type="text"
            required
            value={modal.name}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="例: クラウド推進部"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="master-dept-order"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            表示順
          </label>
          <input
            id="master-dept-order"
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

        <div className="space-y-2.5 pt-1">
          <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={modal.is_active}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, is_active: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
            />
            <span>有効な部署として選択肢に表示する</span>
          </label>

          {!isCreate && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <label className="inline-flex items-start gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={modal.sync_users}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      sync_users: e.target.checked,
                    }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  部署名を変更した際、旧部署名（「{modal.originalName}」）に所属する社員（
                  {modal.userCount}名）の部署も一括で新名称へ更新する
                </span>
              </label>
              {isRenamed && modal.sync_users && (
                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 pl-6">
                  保存時に「{modal.originalName}」→「{modal.name.trim()}」へ一括反映されます。
                </p>
              )}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
