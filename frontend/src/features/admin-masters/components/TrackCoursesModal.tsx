"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Search, X } from "lucide-react";
import { Badge, Button, Modal } from "@/components/ui";
import type { CourseAdminSummary } from "@/lib/api";
import type { TrackCoursesModalState } from "../types";

interface TrackCoursesModalProps {
  modal: TrackCoursesModalState;
  allCourses: CourseAdminSummary[];
  saving: boolean;
  onChange: React.Dispatch<React.SetStateAction<TrackCoursesModalState>>;
  onClose: () => void;
  onSave: () => void;
}

export function TrackCoursesModal({
  modal,
  allCourses,
  saving,
  onChange,
  onClose,
  onSave,
}: TrackCoursesModalProps) {
  const [keyword, setKeyword] = useState("");
  const [publishedOnly, setPublishedOnly] = useState(false);

  const courseMap = useMemo(() => {
    const map = new Map<
      number,
      { id: number; title: string; is_published: boolean; skill_name?: string | null }
    >();
    for (const c of allCourses) {
      map.set(c.id, {
        id: c.id,
        title: c.title,
        is_published: c.is_published,
        skill_name: c.skill_name,
      });
    }
    if (modal.track) {
      for (const tc of modal.track.courses) {
        if (!map.has(tc.course_id)) {
          map.set(tc.course_id, {
            id: tc.course_id,
            title: tc.title,
            is_published: tc.is_published,
          });
        }
      }
    }
    return map;
  }, [allCourses, modal.track]);

  const availableCourses = useMemo(() => {
    const selectedSet = new Set(modal.selectedCourseIds);
    const q = keyword.trim().toLowerCase();
    return allCourses.filter((c) => {
      if (c.is_archived) return false;
      if (selectedSet.has(c.id)) return false;
      if (publishedOnly && !c.is_published) return false;
      if (
        q &&
        !c.title.toLowerCase().includes(q) &&
        !(c.skill_name || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allCourses, modal.selectedCourseIds, keyword, publishedOnly]);

  const moveCourse = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= modal.selectedCourseIds.length) return;
    onChange((prev) => {
      const next = [...prev.selectedCourseIds];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item);
      return { ...prev, selectedCourseIds: next };
    });
  };

  const removeCourse = (courseId: number) => {
    onChange((prev) => ({
      ...prev,
      selectedCourseIds: prev.selectedCourseIds.filter((id) => id !== courseId),
    }));
  };

  const addCourse = (courseId: number) => {
    onChange((prev) => {
      if (prev.selectedCourseIds.includes(courseId)) return prev;
      return {
        ...prev,
        selectedCourseIds: [...prev.selectedCourseIds, courseId],
      };
    });
  };

  return (
    <Modal
      open={modal.open}
      onClose={onClose}
      size="2xl"
      title={`配下コース編成: ${modal.track?.title ?? ""}`}
      subtitle="公開・既存コースから追加・除外し、上下ボタンで学習順序を設定します。"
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
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            コース編成を保存 ({modal.selectedCourseIds.length}件)
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 左ペイン: 現在の編成順序 */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              トラック内のコース順序 ({modal.selectedCourseIds.length}件)
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              上から順に受講推奨
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-2.5 space-y-2 max-h-80 overflow-y-auto">
            {modal.selectedCourseIds.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                コースが選択されていません。右の一覧から追加してください。
              </div>
            ) : (
              modal.selectedCourseIds.map((courseId, idx) => {
                const info = courseMap.get(courseId);
                return (
                  <div
                    key={courseId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {info?.title ?? `コース #${courseId}`}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {info?.is_published ? (
                            <Badge variant="success" size="sm">
                              公開
                            </Badge>
                          ) : (
                            <Badge variant="warning" size="sm">
                              下書き
                            </Badge>
                          )}
                          {info?.skill_name && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {info.skill_name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveCourse(idx, -1)}
                        disabled={idx === 0}
                        aria-label="上へ移動"
                        title="上へ移動"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveCourse(idx, 1)}
                        disabled={idx === modal.selectedCourseIds.length - 1}
                        aria-label="下へ移動"
                        title="下へ移動"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCourse(courseId)}
                        aria-label="除外する"
                        title="トラックから除外"
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 右ペイン: 追加可能なコース一覧 */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              追加可能なコース ({availableCourses.length}件)
            </h4>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={publishedOnly}
                onChange={(e) => setPublishedOnly(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
              />
              <span>公開済みのみ</span>
            </label>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="コース名・関連スキルで絞り込み..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-2.5 space-y-2 max-h-72 overflow-y-auto">
            {availableCourses.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                追加可能なコースがありません。
              </div>
            ) : (
              availableCourses.map((course) => (
                <div
                  key={course.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {course.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      {course.is_published ? (
                        <Badge variant="success" size="sm">
                          公開
                        </Badge>
                      ) : (
                        <Badge variant="warning" size="sm">
                          下書き
                        </Badge>
                      )}
                      {course.track_title && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          現在: {course.track_title}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => addCourse(course.id)}
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                  >
                    追加
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
