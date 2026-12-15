"use client";

import React, { use } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, FileText, HelpCircle, Sliders } from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ConfirmDialog, LoadingState } from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import { CourseEditorHeader } from "@/features/course-editor/components/CourseEditorHeader";
import { LessonsTab } from "@/features/course-editor/components/LessonsTab";
import { PublishTab } from "@/features/course-editor/components/PublishTab";
import { QuizTab } from "@/features/course-editor/components/QuizTab";
import { SettingsTab } from "@/features/course-editor/components/SettingsTab";
import { useCourseEditor } from "@/features/course-editor/hooks/useCourseEditor";
import { parseCourseEditorTab } from "@/features/course-editor/types";

function CourseEditorContent({ courseId }: { courseId: number }) {
  const searchParams = useSearchParams();
  const initialTab = parseCourseEditorTab(searchParams.get("tab"));
  const vm = useCourseEditor(courseId, initialTab);

  if (vm.loading || !vm.course) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0b0f17] flex items-center justify-center p-4">
        <LoadingState message="コースデータを読み込み中..." fullHeight />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-[#0b0f17] pb-16">
      <CourseEditorHeader
        course={vm.course}
        onTogglePublish={vm.handleTogglePublish}
        onUnarchive={vm.handleUnarchive}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => vm.setActiveTab("settings")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              vm.activeTab === "settings"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>1. 基本設定 ＆ 認定バッジ</span>
          </button>
          <button
            type="button"
            onClick={() => vm.setActiveTab("lessons")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              vm.activeTab === "lessons"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>2. カリキュラム単元 ({vm.course.lessons.length})</span>
          </button>
          <button
            type="button"
            onClick={() => vm.setActiveTab("quiz")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              vm.activeTab === "quiz"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>3. 修了クイズ ({vm.quizQuestions.length}問)</span>
          </button>
          <button
            type="button"
            onClick={() => vm.setActiveTab("publish")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              vm.activeTab === "publish"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>4. 公開前チェック ＆ 発行</span>
          </button>
        </div>

        {vm.activeTab === "settings" && (
          <SettingsTab
            course={vm.course}
            categories={vm.categories}
            tracks={vm.tracks}
            currentSkillItems={vm.currentSkillItems}
            saving={vm.saving}
            title={vm.title}
            setTitle={vm.setTitle}
            description={vm.description}
            setDescription={vm.setDescription}
            difficulty={vm.difficulty}
            setDifficulty={vm.setDifficulty}
            estimatedMinutes={vm.estimatedMinutes}
            setEstimatedMinutes={vm.setEstimatedMinutes}
            trackId={vm.trackId}
            setTrackId={vm.setTrackId}
            skillId={vm.skillId}
            setSkillId={vm.setSkillId}
            linkedSkillItemId={vm.linkedSkillItemId}
            setLinkedSkillItemId={vm.setLinkedSkillItemId}
            hasBadge={vm.hasBadge}
            setHasBadge={vm.setHasBadge}
            badgeName={vm.badgeName}
            setBadgeName={vm.setBadgeName}
            badgeTier={vm.badgeTier}
            setBadgeTier={vm.setBadgeTier}
            badgeIcon={vm.badgeIcon}
            setBadgeIcon={vm.setBadgeIcon}
            badgeDesc={vm.badgeDesc}
            setBadgeDesc={vm.setBadgeDesc}
            onSave={vm.handleSaveSettings}
          />
        )}

        {vm.activeTab === "lessons" && (
          <LessonsTab
            course={vm.course}
            currentSkillItems={vm.currentSkillItems}
            viewerId={vm.currentUser?.id}
            saving={vm.saving}
            selectedLessonIndex={vm.selectedLessonIndex}
            editingLesson={vm.editingLesson}
            onSelectLesson={(idx, lesson) => {
              vm.setSelectedLessonIndex(idx);
              vm.setEditingLesson({ ...lesson });
            }}
            onChangeEditingLesson={vm.setEditingLesson}
            onAddLesson={vm.handleAddLesson}
            onSaveLesson={vm.handleSaveLesson}
            onDeleteLesson={vm.handleDeleteLesson}
            onMoveLesson={vm.handleMoveLesson}
          />
        )}

        {vm.activeTab === "quiz" && (
          <QuizTab
            saving={vm.saving}
            quizPassingPct={vm.quizPassingPct}
            setQuizPassingPct={vm.setQuizPassingPct}
            quizQuestions={vm.quizQuestions}
            setQuizQuestions={vm.setQuizQuestions}
            onAddQuestion={vm.handleAddQuizQuestion}
            onSaveQuiz={vm.handleSaveQuiz}
          />
        )}

        {vm.activeTab === "publish" && (
          <PublishTab
            course={vm.course}
            quizCount={vm.quizQuestions.length}
            hasBadge={vm.hasBadge}
            badgeName={vm.badgeName}
            badgeTier={vm.badgeTier}
            onTogglePublish={vm.handleTogglePublish}
            onUnarchive={vm.handleUnarchive}
          />
        )}
      </div>

      <ConfirmDialog
        open={vm.deleteLessonTargetId !== null}
        onClose={() => vm.setDeleteLessonTargetId(null)}
        onConfirm={vm.confirmDeleteLesson}
        title="単元の削除"
        description="この単元を削除してもよろしいですか？"
        confirmLabel="削除する"
        variant="danger"
        loading={vm.saving}
      />
    </div>
  );
}

export default function AdminCourseEditPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const resolvedParams = use(params);
  const courseId = Number(resolvedParams.courseId);

  return (
    <RoleGuard
      allow={ROLE_GROUPS.COURSE_AUTHORS}
      allowMentor
      description="コース編集 (CMS) は、管理者・管理職・クリエイター・メンターのみが利用可能です。"
    >
      <CourseEditorContent courseId={courseId} />
    </RoleGuard>
  );
}
