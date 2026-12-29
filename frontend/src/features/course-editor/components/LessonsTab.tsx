"use client";

import React from "react";
import {
  ClipboardCheck,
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
import { LoadingState } from "@/components/ui";
import type { CourseAdminDetail, LessonDetail, SkillItem } from "@/lib/api";
import type { LessonEditorSubTab, QuizEditorState } from "../types";
import { QuizEditorForm } from "./QuizEditorForm";

interface LessonsTabProps {
  course: CourseAdminDetail;
  currentSkillItems: SkillItem[];
  viewerId?: number;
  saving: boolean;
  selectedLessonIndex: number;
  editingLesson: LessonDetail | null;
  lessonSubTab: LessonEditorSubTab;
  hasUnsavedLessonContent: boolean;
  hasUnsavedLessonQuiz: boolean;
  lessonQuizDraft: QuizEditorState;
  hasSavedLessonQuiz: boolean;
  lessonQuizLoading: boolean;
  deletingLessonQuiz: boolean;
  onChangeLessonSubTab: (tab: LessonEditorSubTab) => void;
  onSelectLesson: (index: number, lesson: LessonDetail) => void;
  onChangeEditingLesson: React.Dispatch<React.SetStateAction<LessonDetail | null>>;
  onChangeLessonQuizDraft: (next: QuizEditorState) => void;
  onAddLesson: () => void;
  onSaveLesson: () => void;
  onSaveLessonQuiz: () => void;
  onDeleteLessonQuiz: () => void;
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
  lessonSubTab,
  hasUnsavedLessonContent,
  hasUnsavedLessonQuiz,
  lessonQuizDraft,
  hasSavedLessonQuiz,
  lessonQuizLoading,
  deletingLessonQuiz,
  onChangeLessonSubTab,
  onSelectLesson,
  onChangeEditingLesson,
  onChangeLessonQuizDraft,
  onAddLesson,
  onSaveLesson,
  onSaveLessonQuiz,
  onDeleteLessonQuiz,
  onDeleteLesson,
  onMoveLesson,
}: LessonsTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* 左側: 単元リスト (4/12) */}
      <div className="lg:col-span-4 bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            単元シラバス ({course.lessons.length})
          </span>
          <button
            type="button"
            onClick={onAddLesson}
            disabled={saving}
            className="bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>追加</span>
          </button>
        </div>

        <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
          {course.lessons.map((lesson, idx) => {
            const isSelected = selectedLessonIndex === idx;
            const hasQuiz = Boolean(lesson.has_quiz);
            const isRequiredQuiz = Boolean(lesson.quiz_is_required);
            const questionCount = lesson.quiz_question_count ?? 0;
            const showUnsavedDot =
              isSelected && (hasUnsavedLessonContent || hasUnsavedLessonQuiz);

            return (
              <div
                key={lesson.id}
                className={`p-3 rounded-xl border text-xs transition select-none flex items-start justify-between gap-2 ${
                  isSelected
                    ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 ring-2 ring-indigo-500/20 shadow-xs"
                    : "bg-white dark:bg-[#161d2d] border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectLesson(idx, lesson)}
                  className="flex flex-col items-start gap-1.5 min-w-0 flex-1 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                >
                  <span className="flex items-center gap-2 min-w-0 w-full">
                    {lesson.content_type === "video" ? (
                      <Video className="w-4 h-4 text-rose-500 shrink-0" />
                    ) : lesson.content_type === "slide" ? (
                      <Presentation className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                    )}
                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {idx + 1}. {lesson.title}
                    </span>
                    {showUnsavedDot && (
                      <span
                        title="未保存の変更あり"
                        className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                      />
                    )}
                  </span>

                  {hasQuiz && (
                    <span className="pl-6 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isRequiredQuiz
                            ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70"
                            : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70"
                        }`}
                      >
                        <ClipboardCheck className="w-3 h-3" />
                        <span>
                          {isRequiredQuiz ? "必須Q" : "任意Q"} {questionCount}問
                        </span>
                      </span>
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMoveLesson(idx, "up")}
                    disabled={idx === 0}
                    aria-label={`単元 ${idx + 1} を上へ移動`}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <MoveUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLesson(idx, "down")}
                    disabled={idx === course.lessons.length - 1}
                    aria-label={`単元 ${idx + 1} を下へ移動`}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <MoveDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLesson(lesson.id)}
                    aria-label={`単元 ${idx + 1} を削除`}
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 右側: 単元サブ切替 [教材本文] [確認テスト] (8/12) */}
      {editingLesson ? (
        <div className="lg:col-span-8 space-y-4">
          {/* 右ペインヘッダ + サブ切替バー */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl px-5 py-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Edit3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                第 {selectedLessonIndex + 1} 回: {editingLesson.title}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="単元編集モード"
              className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={lessonSubTab === "content"}
                onClick={() => onChangeLessonSubTab("content")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  lessonSubTab === "content"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>教材本文</span>
                {hasUnsavedLessonContent && (
                  <span
                    title="未保存の変更あり"
                    className="w-2 h-2 rounded-full bg-amber-500"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={lessonSubTab === "quiz"}
                onClick={() => onChangeLessonSubTab("quiz")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  lessonSubTab === "quiz"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>確認テスト</span>
                {editingLesson.has_quiz && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      editingLesson.quiz_is_required
                        ? "bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300"
                        : "bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300"
                    }`}
                  >
                    {editingLesson.quiz_question_count ?? 0}問
                  </span>
                )}
                {hasUnsavedLessonQuiz && (
                  <span
                    title="未保存の変更あり"
                    className="w-2 h-2 rounded-full bg-amber-500"
                  />
                )}
              </button>
            </div>
          </div>

          {lessonSubTab === "content" ? (
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    単元教材の執筆
                  </span>
                  {hasUnsavedLessonContent && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                      未保存の変更あり
                    </span>
                  )}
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
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    単元タイトル
                  </label>
                  <input
                    type="text"
                    value={editingLesson.title}
                    onChange={(e) =>
                      onChangeEditingLesson({
                        ...editingLesson,
                        title: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      教材形式
                    </label>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      {(["markdown", "video", "slide"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            onChangeEditingLesson({
                              ...editingLesson,
                              content_type: t,
                            })
                          }
                          className={`py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                            editingLesson.content_type === t
                              ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                          }`}
                        >
                          {t === "markdown"
                            ? "Markdown"
                            : t === "video"
                              ? "動画"
                              : "スライド"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      単元読了時スキル連動 (Skill Item)
                    </label>
                    <select
                      value={editingLesson.linked_skill_item_id || ""}
                      onChange={(e) =>
                        onChangeEditingLesson({
                          ...editingLesson,
                          linked_skill_item_id: e.target.value
                            ? Number(e.target.value)
                            : undefined,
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
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      外部動画/スライドURL (YouTube, Vimeo, SpeakerDeck等)
                    </label>
                    <input
                      type="text"
                      value={editingLesson.media_url || ""}
                      onChange={(e) =>
                        onChangeEditingLesson({
                          ...editingLesson,
                          media_url: e.target.value,
                        })
                      }
                      placeholder="https://www.youtube.com/embed/..."
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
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
          ) : lessonQuizLoading ? (
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-10 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <LoadingState message="単元確認テストを読み込み中..." />
            </div>
          ) : (
            <QuizEditorForm
              key={`lesson-quiz-${editingLesson.id}`}
              mode="lesson"
              value={lessonQuizDraft}
              onChange={onChangeLessonQuizDraft}
              onSave={onSaveLessonQuiz}
              onDelete={onDeleteLessonQuiz}
              canDelete={hasSavedLessonQuiz}
              saving={saving}
              deleting={deletingLessonQuiz}
              hasUnsavedChanges={hasUnsavedLessonQuiz}
              defaultTitlePlaceholder={`${editingLesson.title} 確認テスト`}
            />
          )}
        </div>
      ) : (
        <div className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
          単元を選択するか、「追加」ボタンから新しい単元を作成してください。
        </div>
      )}
    </div>
  );
}
