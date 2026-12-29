"use client";

import React from "react";
import { Award, Edit3, Plus, Trash2, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import type { AdminCertificationItem } from "@/lib/api";

interface CertificationsPanelProps {
  certifications: AdminCertificationItem[];
  onCreate: () => void;
  onEdit: (cert: AdminCertificationItem) => void;
  onDelete: (cert: AdminCertificationItem) => void;
}

export function CertificationsPanel({
  certifications,
  onCreate,
  onEdit,
  onDelete,
}: CertificationsPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            保有資格マスタ一覧
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            社員のプロフィール・オンボーディング・タレント検索で利用する推奨資格マスタを管理します。
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={onCreate}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          資格を追加
        </Button>
      </div>

      {certifications.length === 0 ? (
        <EmptyState
          icon={<Award className="w-5 h-5" />}
          title="登録済みの資格がありません"
          description="「資格を追加」ボタンから推奨資格やベンダー資格を登録してください。"
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={onCreate}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              資格を追加
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">資格名</th>
                  <th className="py-3 px-4">発行機関</th>
                  <th className="py-3 px-4 text-right">保有者数</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                {certifications.map((cert) => (
                  <tr
                    key={cert.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-center gap-2">
                        <Award className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                        <span>{cert.name}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {cert.issuer ? (
                        <Badge variant="outline" size="sm">
                          {cert.issuer}
                        </Badge>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">未設定</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        {cert.holder_count} 名
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onEdit(cert)}
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          編集
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDelete(cert)}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title={
                            cert.holder_count > 0
                              ? `保有者が ${cert.holder_count} 名います`
                              : "資格を削除"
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
