"use client";

import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button, ConfirmDialog, LoadingState } from "@/components/ui";
import {
  TracksPanel,
  TrackModal,
  TrackCoursesModal,
} from "@/features/admin-masters";
import type { CourseAdminSummary } from "@/lib/api";
import type { CourseTracksViewModel } from "../hooks/useCourseTracks";

export interface CourseTracksTabProps {
  vm: CourseTracksViewModel;
  allCourses: CourseAdminSummary[];
}

export function CourseTracksTab({ vm, allCourses }: CourseTracksTabProps) {
  return (
    <div className="space-y-4">
      {vm.unpublishedCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              非公開のラーニングトラックが{" "}
              <span className="font-bold">{vm.unpublishedCount} 件</span>{" "}
              あります。内容を確認し、問題なければ各カードの「公開する」ボタンから受講生に公開できます。
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void vm.loadTracks()}
            disabled={vm.loading}
            leftIcon={
              <RefreshCw
                className={`w-3.5 h-3.5 ${vm.loading ? "animate-spin" : ""}`}
              />
            }
          >
            再読み込み
          </Button>
        </div>
      )}

      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4 sm:p-6">
        {vm.loading ? (
          <LoadingState message="ラーニングトラックを読み込んでいます..." />
        ) : (
          <TracksPanel
            tracks={vm.tracks}
            onCreate={vm.openCreateTrack}
            onEdit={vm.openEditTrack}
            onEditCourses={vm.openTrackCoursesModal}
            onDelete={vm.requestDeleteTrack}
            onTogglePublish={(track) => void vm.handleTogglePublish(track)}
            togglingTrackId={vm.togglingTrackId}
            hideCreateButton
          />
        )}
      </div>

      <TrackModal
        modal={vm.trackModal}
        jobTypes={vm.jobTypes}
        saving={vm.saving}
        onChange={vm.setTrackModal}
        onClose={vm.closeTrackModal}
        onSave={() => void vm.handleSaveTrack()}
      />

      <TrackCoursesModal
        modal={vm.trackCoursesModal}
        allCourses={allCourses}
        saving={vm.saving}
        onChange={vm.setTrackCoursesModal}
        onClose={vm.closeTrackCoursesModal}
        onSave={() => void vm.handleSaveTrackCourses()}
      />

      <ConfirmDialog
        open={vm.deleteTarget !== null}
        onClose={vm.cancelDeleteTrack}
        onConfirm={vm.confirmDeleteTrack}
        title="ラーニングトラックの削除"
        description={
          vm.deleteTarget
            ? vm.deleteTarget.courses.length > 0
              ? `トラック「${vm.deleteTarget.title}」には ${vm.deleteTarget.courses.length} 件のコースが紐づいています。削除を実行しますか？（紐づきがある場合はサーバー側の整合性チェックにより拒否されることがあります）`
              : `ラーニングトラック「${vm.deleteTarget.title}」を削除しますか？`
            : undefined
        }
        confirmLabel="削除する"
        variant="danger"
        loading={vm.deleting}
      />
    </div>
  );
}
