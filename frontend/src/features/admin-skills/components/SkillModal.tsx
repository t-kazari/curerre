"use client";

import React from "react";
import { X } from "lucide-react";
import type { SkillCategory } from "@/lib/api";
import type { SkillModalState } from "../types";

interface SkillModalProps {
  modal: SkillModalState;
  categories: SkillCategory[];
  onChange: React.Dispatch<React.SetStateAction<SkillModalState>>;
  onSave: () => void;
}

export function SkillModal({ modal, categories, onChange, onSave }: SkillModalProps) {
  if (!modal.isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-[#161d2d] rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
            {modal.mode === "create" ? "新規スキル作成" : "スキル情報編集"}
          </h3>
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, isOpen: false }))}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">所属カテゴリ *</label>
            <select
              value={modal.categoryId}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, categoryId: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">スキル名称 *</label>
            <input
              type="text"
              placeholder="例: Docker"
              value={modal.name}
              onChange={(e) => onChange((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">説明・概要</label>
            <textarea
              rows={3}
              placeholder="スキルの概要や実務での位置づけを入力してください"
              value={modal.description}
              onChange={(e) => onChange((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, isOpen: false }))}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
          >
            保存する
          </button>
        </div>
      </div>
    </div>
  );
}
