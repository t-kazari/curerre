"use client";

import React from "react";
import { Plus, Save } from "lucide-react";
import { Button, IconPicker, Modal } from "@/components/ui";
import type { JobType } from "@/lib/api";
import type { TrackModalState } from "../types";

interface TrackModalProps {
  modal: TrackModalState;
  jobTypes: JobType[];
  saving: boolean;
  onChange: React.Dispatch<React.SetStateAction<TrackModalState>>;
  onClose: () => void;
  onSave: () => void;
}

export function TrackModal({
  modal,
  jobTypes,
  saving,
  onChange,
  onClose,
  onSave,
}: TrackModalProps) {
  const isCreate = modal.mode === "create";

  return (
    <Modal
      open={modal.open}
      onClose={onClose}
      size="lg"
      title={isCreate ? "新規ラーニングトラック作成" : "ラーニングトラック編集"}
      subtitle="トラックのタイトル・対象職種・アイコン・公開設定を編集します。"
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
            {isCreate ? "作成する" : "変更を保存"}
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
            htmlFor="master-track-title"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            トラック名 <span className="text-rose-500">*</span>
          </label>
          <input
            id="master-track-title"
            type="text"
            required
            value={modal.title}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, title: e.target.value }))
            }
            placeholder="例: クラウドエンジニア基礎ロードマップ"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="master-track-desc"
            className="block text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            説明
          </label>
          <textarea
            id="master-track-desc"
            rows={3}
            value={modal.description}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="トラックの到達目標や推奨受講対象を入力してください。"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="master-track-job-type"
              className="block text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              対象職種
            </label>
            <select
              id="master-track-job-type"
              value={modal.target_job_type_id}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  target_job_type_id: e.target.value,
                }))
              }
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            >
              <option value="">全職種共通（指定なし）</option>
              {jobTypes.map((jt) => (
                <option key={jt.id} value={String(jt.id)}>
                  {jt.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="master-track-order"
              className="block text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              表示順
            </label>
            <input
              id="master-track-order"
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
              checked={modal.is_published}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, is_published: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
            />
            <span>公開する（学習コース画面にトラックを表示）</span>
          </label>
        </div>
      </form>
    </Modal>
  );
}
