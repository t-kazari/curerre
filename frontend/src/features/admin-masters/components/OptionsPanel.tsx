"use client";

import React from "react";
import { Edit3, Layers, Plus, Tag, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import type { MasterOptionCategoryKey, MasterOptionItem } from "@/lib/api";

interface OptionsPanelProps {
  selectedCategory: MasterOptionCategoryKey;
  options: MasterOptionItem[];
  onSelectCategory: (category: MasterOptionCategoryKey) => void;
  onCreate: (category: MasterOptionCategoryKey) => void;
  onEdit: (option: MasterOptionItem) => void;
  onDelete: (option: MasterOptionItem) => void;
}

const OPTION_CATEGORIES: {
  key: MasterOptionCategoryKey;
  label: string;
  description: string;
}[] = [
  {
    key: "project_phase",
    label: "担当工程・現場フェーズ",
    description:
      "案件アサインや業務経歴書の「担当工程・役割フェーズ」チェック選択肢を管理します。",
  },
  {
    key: "industry",
    label: "業種",
    description:
      "顧客アカウント・案件登録・業務経歴書の「業種」入力サジェスト候補を管理します。",
  },
  {
    key: "project_role",
    label: "現場役割名",
    description:
      "案件アサイン・業務経歴書の「役割（PM/SE/営業担当等）」入力サジェスト候補を管理します。",
  },
];

export function OptionsPanel({
  selectedCategory,
  options,
  onSelectCategory,
  onCreate,
  onEdit,
  onDelete,
}: OptionsPanelProps) {
  const filteredOptions = options.filter(
    (opt) => opt.category_key === selectedCategory
  );
  const currentMeta =
    OPTION_CATEGORIES.find((c) => c.key === selectedCategory) ??
    OPTION_CATEGORIES[0];
  const isPhase = selectedCategory === "project_phase";

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            担当工程・業種・役割マスタ
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {currentMeta.description}
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => onCreate(selectedCategory)}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          選択肢を追加
        </Button>
      </div>

      {/* サブカテゴリ切替 */}
      <div className="flex flex-wrap items-center gap-2">
        {OPTION_CATEGORIES.map((cat) => {
          const count = options.filter((o) => o.category_key === cat.key).length;
          const active = cat.key === selectedCategory;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => onSelectCategory(cat.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                active
                  ? "bg-indigo-600 dark:bg-indigo-500 text-white border-indigo-600 dark:border-indigo-500 shadow-xs"
                  : "bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredOptions.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-5 h-5" />}
          title={`${currentMeta.label}の選択肢がありません`}
          description="「選択肢を追加」ボタンから新しい候補を登録してください。"
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => onCreate(selectedCategory)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              選択肢を追加
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4 w-24">表示順</th>
                  {isPhase && <th className="py-3 px-4">グループ名</th>}
                  <th className="py-3 px-4">ラベル</th>
                  <th className="py-3 px-4">状態</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                {filteredOptions.map((opt) => (
                  <tr
                    key={opt.id}
                    className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                      !opt.is_active ? "opacity-75 bg-slate-50/50 dark:bg-slate-900/30" : ""
                    }`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {opt.sort_order}
                    </td>
                    {isPhase && (
                      <td className="py-3 px-4 whitespace-nowrap">
                        {opt.group_name ? (
                          <Badge variant="info" size="sm">
                            {opt.group_name}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            未分類
                          </span>
                        )}
                      </td>
                    )}
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {opt.is_active ? (
                        <Badge variant="success" size="sm" dot>
                          有効
                        </Badge>
                      ) : (
                        <Badge variant="default" size="sm" dot>
                          無効
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onEdit(opt)}
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          編集
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDelete(opt)}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          削除
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
