"use client";

import React from "react";
import { Building2, Edit3, Plus, Trash2, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import type { AdminDepartmentItem } from "@/lib/api";

interface DepartmentsPanelProps {
  departments: AdminDepartmentItem[];
  onCreate: () => void;
  onEdit: (dept: AdminDepartmentItem) => void;
  onDelete: (dept: AdminDepartmentItem) => void;
}

export function DepartmentsPanel({
  departments,
  onCreate,
  onEdit,
  onDelete,
}: DepartmentsPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            部署マスタ一覧
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            社員アカウント・スキルマトリクス・分析フィルタで使われる部署選択肢と表示順を管理します。
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={onCreate}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          部署を追加
        </Button>
      </div>

      {departments.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-5 h-5" />}
          title="登録済みの部署がありません"
          description="「部署を追加」ボタンから組織の部署を登録してください。"
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={onCreate}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              部署を追加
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
                  <th className="py-3 px-4">部署名</th>
                  <th className="py-3 px-4 text-right">在籍人数</th>
                  <th className="py-3 px-4">状態</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                {departments.map((dept) => (
                  <tr
                    key={dept.id}
                    className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                      !dept.is_active ? "opacity-75 bg-slate-50/50 dark:bg-slate-900/30" : ""
                    }`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {dept.sort_order}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                        <span>{dept.name}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        {dept.user_count} 名
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {dept.is_active ? (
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
                          onClick={() => onEdit(dept)}
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          編集
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDelete(dept)}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title={
                            dept.user_count > 0
                              ? `在籍中の社員が ${dept.user_count} 名います`
                              : "部署を削除"
                          }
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
