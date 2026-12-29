"use client";

import React from "react";
import { Calendar, Edit3, Trash2, Users } from "lucide-react";
import { Badge, Button, Card, DynamicIcon, EmptyState } from "@/components/ui";
import type { AdminStudyGroupItem } from "@/lib/api";

interface StudyGroupsPanelProps {
  studyGroups: AdminStudyGroupItem[];
  onEdit: (group: AdminStudyGroupItem) => void;
  onDelete: (group: AdminStudyGroupItem) => void;
}

export function StudyGroupsPanel({
  studyGroups,
  onEdit,
  onDelete,
}: StudyGroupsPanelProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          勉強会グループ管理一覧
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          コミュニティ勉強会グループの名称・カテゴリ・アイコン・有効/休止状態と整理（削除）を管理します。
        </p>
      </div>

      {studyGroups.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="勉強会グループがありません"
          description="イベント・勉強会ページから作成されたコミュニティグループがここに表示されます。"
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">グループ名</th>
                  <th className="py-3 px-3">カテゴリ</th>
                  <th className="py-3 px-3 text-right">メンバー数</th>
                  <th className="py-3 px-3 text-right">開催イベント数</th>
                  <th className="py-3 px-3">状態</th>
                  <th className="py-3 px-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                {studyGroups.map((group) => (
                  <tr
                    key={group.id}
                    className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                      !group.is_active ? "opacity-75 bg-slate-50/50 dark:bg-slate-900/30" : ""
                    }`}
                  >
                    <td className="py-3 px-3 max-w-[260px] xl:max-w-xs">
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                          <DynamicIcon iconKey={group.icon_name} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {group.name}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                            {group.description}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            リーダー: {group.leader_name}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {group.category_name ? (
                        <Badge variant="info" size="sm">
                          {group.category_name}
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          未分類
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        {group.member_count} 名
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        {group.event_count} 件
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {group.is_active ? (
                        <Badge variant="success" size="sm" dot>
                          有効
                        </Badge>
                      ) : (
                        <Badge variant="warning" size="sm" dot>
                          休止中
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onEdit(group)}
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          編集
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDelete(group)}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title={
                            group.event_count > 0
                              ? `開催イベントが ${group.event_count} 件あります`
                              : "勉強会グループを削除"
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
