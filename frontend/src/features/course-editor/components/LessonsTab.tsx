"use client";

import React from "react";
import {
  Edit3,
  FileText,
  MoveDown,
  MoveUp,
  Plus,
  Presentation,
  Save,
  Trash2,
  Video,
} from "lucide-react";
import { MarkdownEditor } from "@/components/shared/MarkdownEditor";
import type { CourseAdminDetail, LessonDetail, SkillItem } from "@/lib/api";

interface LessonsTabProps {
  course: CourseAdminDetail;
  currentSkillItems: SkillItem[];
  viewerId?: number;
  saving: boolean;
  selectedLessonIndex: number;
  editingLesson: LessonDetail | null;
  onSelectLesson: (index: number, lesson: LessonDetail) => void;
  onChangeEditingLesson: React.Dispatch<React.SetStateAction<LessonDetail | null>>;
  onAddLesson: () => void;
  onSaveLesson: () => void;
  onDeleteLesson: (lessonId: number) => void;
  onMoveLesson: (index: number, direction: "up" | "down") => void;
}

export function LessonsTab({
  course,
  currentSkillItems,
  viewerId,
  saving,
  selectedLessonIndex,
  editingLesson,
  onSelectLesson,
  onChangeEditingLesson,
  onAddLesson,
  onSaveLesson,
  onDeleteLesson,
  onMoveLesson,
}: LessonsTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* 左側: 単元リスト (4/12) */}
      <div className="lg:col-span-4 bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            単元シラバス ({course.lessons.length})
          </span>
          <button
            type="button"
            onClick={onAddLesson}
            disabled={saving}
            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>追加</span>
          </button>
        </div>

        <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
          {course.lessons.map((lesson, idx) => {
            const isSelected = selectedLessonIndex === idx;

            return (
              <div
                key={lesson.id}
                onClick={() => onSelectLesson(idx, lesson)}
                className={`p-3 rounded-xl border text-xs cursor-pointer transition select-none ${
                  isSelected
                    ? "bg-indigo-50/70 border-indigo-300 ring-2 ring-indigo-500/20 shadow-xs"
                    : "bg-white dark:bg-[#161d2d] border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {lesson.content_type === "video" ? (
                      <Video className="w-4 h-4 text-rose-500 shrink-0" />
                    ) : lesson.content_type === "slide" ? (
                      <Presentation className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                    )}
                    <span className="font-bold text-slate-800 truncate">
                      {idx + 1}. {lesson.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onMoveLesson(idx, "up")}
                      disabled={idx === 0}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                    >
                      <MoveUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveLesson(idx, "down")}
                      disabled={idx === course.lessons.length - 1}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                    >
                      <MoveDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLesson(lesson.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 右側: 単元本文Markdownエディタ ＆ ライブプレビュー (8/12) */}
      {editingLesson ? (
        <div className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-bold text-slate-800">
                第 {selectedLessonIndex + 1} 回 単元教材の執筆
              </span>
            </div>
            <button
              type="button"
              onClick={onSaveLesson}
              disabled={saving}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "保存中..." : "単元を保存"}</span>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">単元タイトル</label>
              <input
                type="text"
                value={editingLesson.title}
                onChange={(e) => onChangeEditingLesson({ ...editingLesson, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">教材形式</label>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(["markdown", "video", "slide"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onChangeEditingLesson({ ...editingLesson, content_type: t })}
                      className={`py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                        editingLesson.content_type === t
                          ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t === "markdown" ? "Markdown" : t === "video" ? "動画" : "スライド"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  単元読了時スキル連動 (Skill Item)
                </label>
                <select
                  value={editingLesson.linked_skill_item_id || ""}
                  onChange={(e) =>
                    onChangeEditingLesson({
                      ...editingLesson,
                      linked_skill_item_id: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">連動なし</option>
                  {currentSkillItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} (+{item.point}pt)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {editingLesson.content_type !== "markdown" && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  外部動画/スライドURL (YouTube, Vimeo, SpeakerDeck等)
                </label>
                <input
                  type="text"
                  value={editingLesson.media_url || ""}
                  onChange={(e) => onChangeEditingLesson({ ...editingLesson, media_url: e.target.value })}
                  placeholder="https://www.youtube.com/embed/..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
                />
              </div>
            )}

            <MarkdownEditor
              value={editingLesson.content_body || ""}
              onChange={(nextBody) =>
                onChangeEditingLesson((prev) =>
                  prev ? { ...prev, content_body: nextBody } : prev
                )
              }
              viewerId={viewerId}
              variant="compact"
            />
          </div>
        </div>
      ) : (
        <div className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
          単元を選択するか、「追加」ボタンから新しい単元を作成してください。
        </div>
      )}
    </div>
  );
}
