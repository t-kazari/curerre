"use client";

import React from "react";
import {
  ChevronDown,
  ChevronRight,
  Edit2,
  FolderPlus,
  Info,
  Plus,
  Sliders,
  Trash2,
} from "lucide-react";
import type { Skill, SkillCategory } from "@/lib/api";

interface SkillCategoryTreeProps {
  categories: SkillCategory[];
  expandedCategoryIds: number[];
  newItemsInput: Record<number, { title: string; point: number }>;
  editingItemId: number | null;
  editingItemData: { title: string; point: number };
  onToggleCategory: (id: number) => void;
  onOpenCreateCategory: () => void;
  onOpenEditCategory: (cat: SkillCategory) => void;
  onDeleteCategory: (cat: SkillCategory) => void;
  onOpenCreateSkill: (categoryId: number) => void;
  onOpenEditSkill: (skill: Skill) => void;
  onDeleteSkill: (skill: Skill) => void;
  onOpenThresholdModal: (skill: Skill) => void;
  onChangeNewItemInput: (skillId: number, value: { title: string; point: number }) => void;
  onCreateItem: (skillId: number) => void;
  onStartEditItem: (itemId: number, title: string, point: number) => void;
  onCancelEditItem: () => void;
  onChangeEditingItemData: (value: { title: string; point: number }) => void;
  onUpdateItem: (itemId: number) => void;
  onDeleteItem: (itemId: number, title: string) => void;
}

export function SkillCategoryTree({
  categories,
  expandedCategoryIds,
  newItemsInput,
  editingItemId,
  editingItemData,
  onToggleCategory,
  onOpenCreateCategory,
  onOpenEditCategory,
  onDeleteCategory,
  onOpenCreateSkill,
  onOpenEditSkill,
  onDeleteSkill,
  onOpenThresholdModal,
  onChangeNewItemInput,
  onCreateItem,
  onStartEditItem,
  onCancelEditItem,
  onChangeEditingItemData,
  onUpdateItem,
  onDeleteItem,
}: SkillCategoryTreeProps) {
  return (
    <div className="space-y-6">
      {/* アクションバー */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/70 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Info className="w-4 h-4 text-indigo-500 flex-shrink-0" />
          <span>カテゴリ内にスキルを登録し、チェック項目（配点）とレベル1〜5の判定閾値を管理できます。</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCreateCategory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 shadow-sm transition"
          >
            <FolderPlus className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>カテゴリ追加</span>
          </button>
          {categories.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenCreateSkill(categories[0].id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>スキル新規作成</span>
            </button>
          )}
        </div>
      </div>

      {/* カテゴリ一覧アコーディオン */}
      {categories.length === 0 ? (
        <div className="bg-white dark:bg-[#121824] rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center">
          <FolderPlus className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <p className="text-base font-semibold text-slate-700 dark:text-slate-300">登録されているカテゴリがありません</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            「カテゴリ追加」ボタンから最初のスキルカテゴリを作成してください。
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {categories.map((cat) => {
            const isExpanded = expandedCategoryIds.includes(cat.id);
            return (
              <div
                key={cat.id}
                className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition"
              >
                {/* カテゴリヘッダー */}
                <div className="flex items-center justify-between gap-2 p-4 bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="flex-1 min-w-0">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => onToggleCategory(cat.id)}
                      className="w-full flex items-center gap-3 cursor-pointer select-none text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                    >
                      <span
                        className="text-slate-500 dark:text-slate-400 transition shrink-0"
                        aria-hidden="true"
                      >
                        {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                      </span>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold shrink-0">
                        {cat.sort_order}
                      </span>
                      <span className="text-base font-bold text-slate-800 dark:text-slate-200 truncate">
                        {cat.name}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium shrink-0">
                        {cat.skills.length} スキル
                      </span>
                    </button>
                  </h2>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenCreateSkill(cat.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>スキル追加</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEditCategory(cat)}
                      className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
                      title="カテゴリ編集"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded transition"
                      title="カテゴリ削除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* カテゴリ配下のスキル一覧 */}
                {isExpanded && (
                  <div className="p-4 space-y-4">
                    {cat.skills.length === 0 ? (
                      <div className="py-6 text-center text-sm text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                        このカテゴリにはまだスキルが登録されていません。
                      </div>
                    ) : (
                      cat.skills.map((skill) => {
                        const totalPoints = skill.items.reduce((acc, it) => acc + it.point, 0);
                        const newItem = newItemsInput[skill.id] || { title: "", point: 1 };

                        return (
                          <div
                            key={skill.id}
                            className="border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-[#121824] hover:border-slate-300 dark:hover:border-slate-700 transition"
                          >
                            {/* スキル概要ヘッダー */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                    {skill.name}
                                  </h3>
                                  <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium border border-indigo-100 dark:border-indigo-800">
                                    計 {totalPoints} 点 / {skill.items.length} 項目
                                  </span>
                                </div>
                                {skill.description && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{skill.description}</p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenThresholdModal(skill)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded transition"
                                  title="レベル判定閾値を編集"
                                >
                                  <Sliders className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>判定閾値 (Lv.1〜5)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenEditSkill(skill)}
                                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
                                  title="スキル編集"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteSkill(skill)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded transition"
                                  title="スキル削除"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* レベル判定閾値の要約バッジ */}
                            <div className="flex flex-wrap items-center gap-2 mb-3 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 rounded-md text-xs text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                現在のレベル基準:
                              </span>
                              {skill.thresholds.length === 0 ? (
                                <span className="text-slate-400">閾値未設定</span>
                              ) : (
                                [...skill.thresholds]
                                  .sort((a, b) => a.level - b.level)
                                  .map((th) => (
                                    <span
                                      key={th.id}
                                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-mono text-[11px]"
                                    >
                                      Lv.{th.level}: {th.min_point}〜{th.max_point}pt
                                    </span>
                                  ))
                              )}
                            </div>

                            {/* チェック項目一覧 */}
                            <div className="space-y-1.5">
                              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                                チェック項目（受講生チェックリスト）
                              </h4>

                              {skill.items.length === 0 ? (
                                <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
                                  チェック項目がありません。下の入力欄から追加してください。
                                </p>
                              ) : (
                                skill.items.map((it) => (
                                  <div
                                    key={it.id}
                                    className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/60 text-sm border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition"
                                  >
                                    {editingItemId === it.id ? (
                                      <div className="flex items-center gap-2 flex-1">
                                        <input
                                          type="text"
                                          value={editingItemData.title}
                                          onChange={(e) =>
                                            onChangeEditingItemData({
                                              ...editingItemData,
                                              title: e.target.value,
                                            })
                                          }
                                          className="flex-1 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded focus:ring-1 focus:ring-indigo-500"
                                        />
                                        <div className="flex items-center gap-1">
                                          <span className="text-xs text-slate-500 dark:text-slate-400">配点:</span>
                                          <input
                                            type="number"
                                            min={1}
                                            max={20}
                                            value={editingItemData.point}
                                            onChange={(e) =>
                                              onChangeEditingItemData({
                                                ...editingItemData,
                                                point: Number(e.target.value) || 1,
                                              })
                                            }
                                            className="w-14 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded text-center"
                                          />
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => onUpdateItem(it.id)}
                                          className="px-2 py-1 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded transition"
                                        >
                                          保存
                                        </button>
                                        <button
                                          type="button"
                                          onClick={onCancelEditItem}
                                          className="px-2 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition"
                                        >
                                          取消
                                        </button>
                                      </div>
                                    ) : (
                                      <>
                                        <div className="flex items-center gap-2 flex-1">
                                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                                          <span className="text-slate-700 dark:text-slate-200 text-xs">{it.title}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                            +{it.point} pt
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => onStartEditItem(it.id, it.title, it.point)}
                                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                                            title="編集"
                                          >
                                            <Edit2 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onDeleteItem(it.id, it.title)}
                                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded"
                                            title="削除"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                ))
                              )}

                              {/* チェック項目追加インラインフォーム */}
                              <div className="pt-2 flex items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="新しいチェック項目を入力（例: 基本構文をマスターしている）"
                                  value={newItem.title}
                                  onChange={(e) =>
                                    onChangeNewItemInput(skill.id, {
                                      ...newItem,
                                      title: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") onCreateItem(skill.id);
                                  }}
                                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder-slate-400 dark:placeholder-slate-500"
                                />
                                <div className="flex items-center gap-1">
                                  <span className="text-xs text-slate-500 dark:text-slate-400">配点:</span>
                                  <select
                                    value={newItem.point}
                                    onChange={(e) =>
                                      onChangeNewItemInput(skill.id, {
                                        ...newItem,
                                        point: Number(e.target.value),
                                      })
                                    }
                                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                  >
                                    {[1, 2, 3, 4, 5, 6, 8, 10].map((pt) => (
                                      <option key={pt} value={pt}>
                                        +{pt} pt
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onCreateItem(skill.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-800 dark:bg-indigo-600 hover:bg-slate-900 dark:hover:bg-indigo-700 rounded-md shadow-xs transition"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>追加</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
