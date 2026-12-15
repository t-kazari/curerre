"use client";

import React, { useState, useEffect, useCallback, useRef, use } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/context/UserContext";
import {
  CourseDetail,
  LessonDetail,
  fetchCourseDetail,
  fetchLessonDetail,
  LessonCompleteResponse,
  QuizSubmissionResponse,
  Badge,
  SkillLevelChangeReport,
} from "@/lib/api";
import LessonViewer from "@/components/lms/LessonViewer";
import QuizView from "@/components/lms/QuizView";
import BadgeEarnedModal from "@/components/lms/BadgeEarnedModal";
import {
  ChevronLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  HelpCircle,
  Award,
  Sparkles,
  Menu,
  X,
} from "lucide-react";

interface CourseDetailPageProps {
  params: Promise<{ courseId: string }>;
}

export default function CourseDetailPage({ params }: CourseDetailPageProps) {
  const resolvedParams = use(params);
  const courseId = Number(resolvedParams.courseId);

  const { currentUser } = useCurrentUser();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [currentLesson, setCurrentLesson] = useState<LessonDetail | null>(null);
  const [isQuizMode, setIsQuizMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // バッジ獲得モーダル用状態
  const [earnedBadge, setEarnedBadge] = useState<Badge | null>(null);
  const [skillUpdates, setSkillUpdates] = useState<SkillLevelChangeReport[]>([]);
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);

  // トースト通知用状態
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isQuizModeRef = useRef(isQuizMode);
  const currentLessonIdRef = useRef<number | undefined>(currentLesson?.id);

  useEffect(() => {
    isQuizModeRef.current = isQuizMode;
    currentLessonIdRef.current = currentLesson?.id;
  }, [isQuizMode, currentLesson?.id]);

  const loadCourseAndLesson = useCallback(async (targetLessonId?: number) => {
    if (!currentUser) return;
    try {
      const courseData = await fetchCourseDetail(courseId, currentUser.id);
      setCourse(courseData);

      if (!isQuizModeRef.current && courseData.lessons.length > 0) {
        let queryLessonId: number | undefined;
        if (typeof window !== "undefined") {
          const lessonParam = new URLSearchParams(window.location.search).get("lesson");
          const parsed = lessonParam ? Number(lessonParam) : NaN;
          if (!Number.isNaN(parsed) && courseData.lessons.some((l) => l.id === parsed)) {
            queryLessonId = parsed;
          }
        }
        const nextId =
          targetLessonId ||
          currentLessonIdRef.current ||
          queryLessonId ||
          courseData.lessons[0].id;
        const lessonData = await fetchLessonDetail(nextId, currentUser.id);
        setCurrentLesson(lessonData);
      }
    } catch (e) {
      console.error("Failed to load course details", e);
    } finally {
      setLoading(false);
    }
  }, [courseId, currentUser]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadCourseAndLesson();
    });
    return () => {
      active = false;
    };
  }, [loadCourseAndLesson]);

  const handleSelectLesson = async (lessonId: number) => {
    setIsQuizMode(false);
    setSidebarOpen(false);
    try {
      const lessonData = await fetchLessonDetail(lessonId, currentUser?.id);
      setCurrentLesson(lessonData);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSelectQuiz = () => {
    setIsQuizMode(true);
    setSidebarOpen(false);
  };

  const handleLessonCompleted = (res: LessonCompleteResponse) => {
    // スキル連動トースト
    if (res.skill_updates && res.skill_updates.length > 0) {
      const first = res.skill_updates[0];
      setToastMessage(`スキル【${first.skill_name}】が加点されました (+${first.new_point - first.previous_point}pt)`);
      setTimeout(() => setToastMessage(null), 4000);
    }

    // コース修了（クイズなしコース）
    if (res.course_completed && res.badge_earned) {
      setEarnedBadge(res.badge_earned);
      setSkillUpdates(res.skill_updates);
      setIsBadgeModalOpen(true);
    }

    // 楽観的更新: シラバスのチェックマークと完了数を即座に反映
    setCourse((prev) => {
      if (!prev) return prev;
      const updatedLessons = prev.lessons.map((l) =>
        l.id === res.lesson_id ? { ...l, is_completed: true } : l
      );
      const completedCount = updatedLessons.filter((l) => l.is_completed).length;
      const totalCount = updatedLessons.length;
      const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
      return {
        ...prev,
        lessons: updatedLessons,
        completed_lessons_count: completedCount,
        progress_percentage: res.course_completed ? 100 : progressPct,
        user_status: res.course_completed ? "completed" : "in_progress",
      };
    });

    setCurrentLesson((prev) => (prev && prev.id === res.lesson_id ? { ...prev, is_completed: true } : prev));

    loadCourseAndLesson(res.lesson_id);
  };

  const handleQuizPassed = (res: QuizSubmissionResponse) => {
    if (res.badge_earned) {
      setEarnedBadge(res.badge_earned);
      setSkillUpdates(res.skill_updates);
      setIsBadgeModalOpen(true);
    }
    loadCourseAndLesson();
  };

  if (loading || !course) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f17]">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">コース教材を読み込み中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-[#0b0f17] pb-16">
      {/* トースト通知 */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-2.5 border border-slate-700 animate-in slide-in-from-top-4 duration-300">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold">{toastMessage}</span>
        </div>
      )}

      {/* バッジ獲得モーダル */}
      <BadgeEarnedModal
        badge={earnedBadge}
        skillUpdates={skillUpdates}
        isOpen={isBadgeModalOpen}
        onClose={() => setIsBadgeModalOpen(false)}
        onContinue={() => {
          setIsBadgeModalOpen(false);
          setIsQuizMode(false);
        }}
      />

      {/* トップナビゲーションバー */}
      <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 sticky top-14 z-20 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/courses"
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              コース一覧へ
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-bold text-slate-900 truncate max-w-[200px] sm:max-w-md">
              {course.title}
            </span>
          </div>

          {/* モバイル用シラバス切り替えボタン */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="md:hidden p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* メインレイアウト（左固定シラバス ＋ 右教材ビューア） */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* 左サイドバー: シラバス＆進捗 */}
          <div
            className={`md:col-span-4 lg:col-span-4 space-y-4 ${
              sidebarOpen ? "block fixed inset-0 z-40 bg-white dark:bg-[#0e131f] p-6 overflow-y-auto" : "hidden md:block"
            }`}
          >
            {sidebarOpen && (
              <div className="flex justify-between items-center mb-4 md:hidden">
                <span className="font-bold text-slate-900">カリキュラム目次</span>
                <button onClick={() => setSidebarOpen(false)} className="p-1 text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* コース進捗サマリカード */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 dark:border dark:border-blue-800/60 px-2 py-0.5 rounded">
                  {course.skill_name || "スキルコース"}
                </span>
                {course.user_status === "completed" ? (
                  <span className="text-xs font-bold text-green-700 dark:text-emerald-300 bg-green-100 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> 修了
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {course.completed_lessons_count}/{course.total_lessons_count} 完了
                  </span>
                )}
              </div>

              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">{course.title}</h1>

              <div className="mt-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    course.user_status === "completed" ? "bg-green-500" : "bg-blue-600"
                  }`}
                  style={{ width: `${course.progress_percentage}%` }}
                />
              </div>
            </div>

            {/* 単元シラバスリスト */}
            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>カリキュラム（単元一覧）</span>
                <span className="text-slate-400 dark:text-slate-500 font-normal">全 {course.lessons.length} 単元</span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {course.lessons.map((lesson) => {
                  const isSelected = !isQuizMode && currentLesson?.id === lesson.id;
                  return (
                    <button
                      key={lesson.id}
                      onClick={() => handleSelectLesson(lesson.id)}
                      className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors ${
                        isSelected
                          ? "bg-blue-50/80 dark:bg-indigo-950/60 border-l-4 border-blue-600 dark:border-indigo-500 font-semibold"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60 border-l-4 border-transparent"
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {lesson.is_completed ? (
                          <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-xs truncate ${isSelected ? "text-blue-900 dark:text-indigo-300 font-bold" : "text-slate-800 dark:text-slate-200"}`}>
                          {lesson.title}
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase mt-0.5">
                          {lesson.content_type}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {/* クイズ行（ある場合） */}
                {course.has_quiz && (
                  <button
                    onClick={handleSelectQuiz}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors ${
                      isQuizMode
                        ? "bg-indigo-50/80 dark:bg-indigo-950/60 border-l-4 border-indigo-600 dark:border-indigo-500 font-semibold"
                        : "hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 border-l-4 border-transparent"
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      <HelpCircle className={`w-4 h-4 ${course.user_status === "completed" ? "text-green-600 dark:text-emerald-400" : "text-indigo-600 dark:text-indigo-400"}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs truncate ${isQuizMode ? "text-indigo-900 dark:text-indigo-300 font-bold" : "text-slate-800 dark:text-slate-200"}`}>
                        修了確認テスト（選択式クイズ）
                      </div>
                      <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5">
                        80%以上合格でバッジ獲得
                      </div>
                    </div>
                  </button>
                )}
              </div>
            </div>

            {/* 認定バッジプレビューカード */}
            {course.badge && (
              <div className="bg-gradient-to-br from-amber-50 to-orange-50/60 dark:from-amber-950/40 dark:to-orange-950/20 rounded-2xl p-4 border border-amber-200/80 dark:border-amber-800/50 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300 tracking-wider">
                      修了で授与されるバッジ
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {course.badge.name}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 右メインエリア: 教材ビューア or クイズ */}
          <div className="md:col-span-8 lg:col-span-8">
            {isQuizMode ? (
              <QuizView
                key={`quiz-${course.id}`}
                courseId={course.id}
                courseTitle={course.title}
                userId={currentUser?.id || 1}
                onQuizPassed={handleQuizPassed}
                onBackToLessons={() => setIsQuizMode(false)}
              />
            ) : currentLesson ? (
              <LessonViewer
                key={`lesson-${currentLesson.id}`}
                lesson={currentLesson}
                courseId={course.id}
                userId={currentUser?.id || 1}
                allLessons={course.lessons}
                onLessonCompleted={handleLessonCompleted}
                onNavigateLesson={handleSelectLesson}
                onNavigateQuiz={course.has_quiz ? handleSelectQuiz : undefined}
                hasQuiz={course.has_quiz}
              />
            ) : (
              <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
                <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500">単元を選択してください</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
