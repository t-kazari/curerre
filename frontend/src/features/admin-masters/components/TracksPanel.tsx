"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  ListOrdered,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, DynamicIcon, EmptyState } from "@/components/ui";
import type { AdminLearningTrackItem } from "@/lib/api";

export interface TracksPanelProps {
  tracks: AdminLearningTrackItem[];
  onCreate: () => void;
  onEdit: (track: AdminLearningTrackItem) => void;
  onEditCourses: (track: AdminLearningTrackItem) => void;
  onDelete: (track: AdminLearningTrackItem) => void;
  onTogglePublish?: (track: AdminLearningTrackItem) => void;
  togglingTrackId?: number | null;
  hideCreateButton?: boolean;
  showCourseAdminLink?: boolean;
}

export function TracksPanel({
  tracks,
  onCreate,
  onEdit,
  onEditCourses,
  onDelete,
  onTogglePublish,
  togglingTrackId = null,
  hideCreateButton = false,
  showCourseAdminLink = false,
}: TracksPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            ラーニングトラック一覧
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            職種別・テーマ別の学習ロードマップと配下コースの学習順序を編成します。
          </p>
          {showCourseAdminLink && (
            <Link
              href="/admin/courses?tab=tracks"
              className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors"
            >
              コース編集・管理のトラックタブへ →
            </Link>
          )}
        </div>
        {!hideCreateButton && (
          <Button
            variant="primary"
            size="sm"
            onClick={onCreate}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            トラックを作成
          </Button>
        )}
      </div>

      {tracks.length === 0 ? (
        <EmptyState
          icon={<Compass className="w-5 h-5" />}
          title="ラーニングトラックがありません"
          description="「トラックを作成」ボタンから育成ロードマップを新規作成してください。"
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={onCreate}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              トラックを作成
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {tracks.map((track) => {
            const orderedCourses = [...track.courses].sort(
              (a, b) => a.sort_order - b.sort_order
            );
            return (
              <Card key={track.id} className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <DynamicIcon iconKey={track.icon_name} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          #{track.sort_order}
                        </span>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          {track.title}
                        </h3>
                        {track.is_published ? (
                          <Badge variant="success" size="sm" dot>
                            公開中
                          </Badge>
                        ) : (
                          <Badge variant="warning" size="sm" dot>
                            非公開
                          </Badge>
                        )}
                        <Badge variant="info" size="sm">
                          <Briefcase className="w-3 h-3" />
                          {track.target_job_type_name || "全職種共通"}
                        </Badge>
                        <Badge variant="default" size="sm">
                          <BookOpen className="w-3 h-3" />
                          {orderedCourses.length} コース
                        </Badge>
                      </div>
                      {track.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {track.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onTogglePublish && (
                      <button
                        type="button"
                        onClick={() => onTogglePublish(track)}
                        disabled={togglingTrackId === track.id}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs ${
                          track.is_published
                            ? "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70"
                            : "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70"
                        }`}
                      >
                        {togglingTrackId === track.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : track.is_published ? (
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{track.is_published ? "非公開にする" : "公開する"}</span>
                      </button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onEditCourses(track)}
                      leftIcon={<ListOrdered className="w-3.5 h-3.5" />}
                    >
                      コース編成
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onEdit(track)}
                      leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                    >
                      編集
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(track)}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                      className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      削除
                    </Button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2">
                    コース順序プレビュー
                  </div>
                  {orderedCourses.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                      紐づけられたコースはまだありません（「コース編成」から追加できます）。
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {orderedCourses.map((course, idx) => (
                        <React.Fragment key={course.course_id}>
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {idx + 1}.
                            </span>
                            <span className="font-medium">{course.title}</span>
                            {!course.is_published && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                下書き
                              </span>
                            )}
                          </div>
                          {idx < orderedCourses.length - 1 && (
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
