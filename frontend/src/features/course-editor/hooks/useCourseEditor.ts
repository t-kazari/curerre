"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canAuthorCourses } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchCmsCourseDetail,
  updateCmsCourse,
  toggleCmsCoursePublish,
  createCmsLesson,
  updateCmsLesson,
  deleteCmsLesson,
  reorderCmsLessons,
  upsertCmsQuiz,
  upsertCmsBadge,
  deleteCmsBadge,
  fetchSkillCategories,
  fetchCmsTracks,
  unarchiveCmsCourse,
  type CourseAdminDetail,
  type SkillCategory,
  type LearningTrack,
  type LessonDetail,
  type QuizQuestionAdmin,
} from "@/lib/api";
import type { BadgeTier, CourseEditorTab } from "../types";

export function useCourseEditor(courseId: number, initialTab: CourseEditorTab) {
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [course, setCourse] = useState<CourseAdminDetail | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<CourseEditorTab>(initialTab);

  // --- タブ1: 基本設定 & バッジ ---
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [difficulty, setDifficulty] = useState("intermediate");
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [trackId, setTrackId] = useState<number | undefined>(undefined);
  const [skillId, setSkillId] = useState<number | undefined>(undefined);
  const [linkedSkillItemId, setLinkedSkillItemId] = useState<number | undefined>(undefined);

  // バッジ設定
  const [hasBadge, setHasBadge] = useState(false);
  const [badgeName, setBadgeName] = useState("");
  const [badgeTier, setBadgeTier] = useState<BadgeTier>("bronze");
  const [badgeIcon, setBadgeIcon] = useState("code");
  const [badgeDesc, setBadgeDesc] = useState("");

  // --- タブ2: 単元 (Lessons) ---
  const [selectedLessonIndex, setSelectedLessonIndex] = useState<number>(0);
  const [editingLesson, setEditingLesson] = useState<LessonDetail | null>(null);
  const [deleteLessonTargetId, setDeleteLessonTargetId] = useState<number | null>(null);

  // --- タブ3: クイズ (Quiz) ---
  const [quizPassingPct, setQuizPassingPct] = useState(80);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionAdmin[]>([]);

  const applyFetchedData = useCallback(
    (
      courseData: CourseAdminDetail,
      catData: SkillCategory[],
      trackData: LearningTrack[]
    ) => {
      setCourse(courseData);
      setCategories(catData);
      setTracks(trackData);

      setTitle(courseData.title);
      setDescription(courseData.description || "");
      setDifficulty(courseData.difficulty_level);
      setEstimatedMinutes(courseData.estimated_minutes);
      setTrackId(courseData.track_id || undefined);
      setSkillId(courseData.skill_id || undefined);
      setLinkedSkillItemId(courseData.linked_skill_item_id || undefined);

      if (courseData.badge) {
        setHasBadge(true);
        setBadgeName(courseData.badge.name);
        setBadgeTier(courseData.badge.badge_tier as BadgeTier);
        setBadgeIcon(courseData.badge.icon_type);
        setBadgeDesc(courseData.badge.description || "");
      } else {
        setHasBadge(false);
        setBadgeName(`${courseData.title} Certified Associate`);
        setBadgeTier("bronze");
        setBadgeIcon("code");
      }

      if (courseData.lessons.length > 0) {
        setEditingLesson({ ...courseData.lessons[0] });
        setSelectedLessonIndex(0);
      } else {
        setEditingLesson(null);
      }

      if (courseData.quiz) {
        setQuizPassingPct(courseData.quiz.passing_percentage);
        setQuizQuestions(courseData.quiz.questions);
      } else {
        setQuizPassingPct(80);
        setQuizQuestions([]);
      }
    },
    []
  );

  const loadData = useCallback(async () => {
    if (!currentUser || !canAuthorCourses(currentUser)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [courseData, catData, trackData] = await Promise.all([
        fetchCmsCourseDetail(courseId, currentUser.id),
        fetchSkillCategories(),
        fetchCmsTracks(currentUser.id),
      ]);
      applyFetchedData(courseData, catData, trackData);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "コース詳細の取得に失敗しました"), "error");
      router.push("/admin/courses");
    } finally {
      setLoading(false);
    }
  }, [courseId, currentUser, applyFetchedData, router, showToast]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !canAuthorCourses(currentUser)) {
      return;
    }
    const viewerId = currentUser.id;
    Promise.all([
      fetchCmsCourseDetail(courseId, viewerId),
      fetchSkillCategories(),
      fetchCmsTracks(viewerId),
    ])
      .then(([courseData, catData, trackData]) => {
        if (!cancelled) {
          applyFetchedData(courseData, catData, trackData);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          showToast(getErrorMessage(err, "コース詳細の取得に失敗しました"), "error");
          router.push("/admin/courses");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [courseId, currentUser, applyFetchedData, router, showToast]);

  const currentSkillItems =
    categories.flatMap((c) => c.skills).find((s) => s.id === skillId)?.items || [];

  const handleSaveSettings = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      await updateCmsCourse(
        courseId,
        {
          title: title.trim(),
          description: description.trim() || undefined,
          difficulty_level: difficulty,
          estimated_minutes: Number(estimatedMinutes),
          track_id: trackId || 0,
          skill_id: skillId || undefined,
          linked_skill_item_id: linkedSkillItemId || undefined,
        },
        currentUser.id
      );

      if (hasBadge) {
        await upsertCmsBadge(
          courseId,
          {
            name: badgeName.trim() || `${title} 認定バッジ`,
            badge_tier: badgeTier,
            icon_type: badgeIcon,
            description: badgeDesc.trim() || undefined,
          },
          currentUser.id
        );
      } else if (course?.badge) {
        await deleteCmsBadge(courseId, currentUser.id);
      }

      showToast("基本設定とバッジ情報を保存しました", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddLesson = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const nextIndex = (course?.lessons.length || 0) + 1;
      const created = await createCmsLesson(
        courseId,
        {
          title: `第${nextIndex}回: 新しい単元`,
          content_type: "markdown",
          content_body: "# 新しい単元のタイトル\n\nここに解説や手順を入力してください。",
          sort_order: nextIndex,
        },
        currentUser.id
      );
      showToast("単元を追加しました", "success");
      await loadData();
      setEditingLesson(created);
      setSelectedLessonIndex(course?.lessons.length || 0);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "単元の追加に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLesson = async () => {
    if (!currentUser || !editingLesson) return;
    setSaving(true);
    try {
      await updateCmsLesson(
        editingLesson.id,
        {
          title: editingLesson.title,
          content_type: editingLesson.content_type,
          content_body: editingLesson.content_body,
          media_url: editingLesson.media_url,
          linked_skill_item_id: editingLesson.linked_skill_item_id || undefined,
        },
        currentUser.id
      );
      showToast("単元教材を保存しました", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "単元の保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLesson = (lessonId: number) => {
    if (!currentUser) return;
    setDeleteLessonTargetId(lessonId);
  };

  const confirmDeleteLesson = async () => {
    if (!currentUser || deleteLessonTargetId === null) return;
    setSaving(true);
    try {
      await deleteCmsLesson(deleteLessonTargetId, currentUser.id);
      showToast("単元を削除しました", "success");
      setDeleteLessonTargetId(null);
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "単元の削除に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleMoveLesson = async (index: number, direction: "up" | "down") => {
    if (!course || !currentUser) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= course.lessons.length) return;

    const newLessons = [...course.lessons];
    const [moved] = newLessons.splice(index, 1);
    newLessons.splice(targetIndex, 0, moved);

    try {
      await reorderCmsLessons(
        courseId,
        newLessons.map((l) => l.id),
        currentUser.id
      );
      await loadData();
      setSelectedLessonIndex(targetIndex);
      setEditingLesson(newLessons[targetIndex]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "並び替えに失敗しました"), "error");
    }
  };

  const handleAddQuizQuestion = () => {
    const nextSort = quizQuestions.length + 1;
    const newQ: QuizQuestionAdmin = {
      question_text: `新しい設問 ${nextSort}`,
      explanation: "この設問の解説文を入力...",
      sort_order: nextSort,
      choices: [
        { choice_text: "選択肢 1 (正解)", is_correct: true, sort_order: 1 },
        { choice_text: "選択肢 2", is_correct: false, sort_order: 2 },
        { choice_text: "選択肢 3", is_correct: false, sort_order: 3 },
        { choice_text: "選択肢 4", is_correct: false, sort_order: 4 },
      ],
    };
    setQuizQuestions([...quizQuestions, newQ]);
  };

  const handleSaveQuiz = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      await upsertCmsQuiz(
        courseId,
        {
          title: `${title} 修了理解度チェック`,
          passing_percentage: quizPassingPct,
          questions: quizQuestions,
        },
        currentUser.id
      );
      showToast("修了クイズを保存しました", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "クイズの保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!currentUser) return;
    try {
      const res = await toggleCmsCoursePublish(courseId, currentUser.id);
      showToast(
        res.is_published ? "コースを全体公開しました" : "コースを下書きに設定しました",
        "success"
      );
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "公開ステータスの変更に失敗しました"), "error");
    }
  };

  const handleUnarchive = async () => {
    if (!currentUser) return;
    try {
      await unarchiveCmsCourse(courseId, currentUser.id);
      showToast("コースのアーカイブを解除し、下書き状態に復元しました", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "アーカイブ解除に失敗しました"), "error");
    }
  };

  return {
    currentUser,
    course,
    categories,
    tracks,
    loading,
    saving,
    activeTab,
    setActiveTab,
    title,
    setTitle,
    description,
    setDescription,
    difficulty,
    setDifficulty,
    estimatedMinutes,
    setEstimatedMinutes,
    trackId,
    setTrackId,
    skillId,
    setSkillId,
    linkedSkillItemId,
    setLinkedSkillItemId,
    hasBadge,
    setHasBadge,
    badgeName,
    setBadgeName,
    badgeTier,
    setBadgeTier,
    badgeIcon,
    setBadgeIcon,
    badgeDesc,
    setBadgeDesc,
    currentSkillItems,
    selectedLessonIndex,
    setSelectedLessonIndex,
    editingLesson,
    setEditingLesson,
    quizPassingPct,
    setQuizPassingPct,
    quizQuestions,
    setQuizQuestions,
    handleSaveSettings,
    handleAddLesson,
    handleSaveLesson,
    handleDeleteLesson,
    deleteLessonTargetId,
    setDeleteLessonTargetId,
    confirmDeleteLesson,
    handleMoveLesson,
    handleAddQuizQuestion,
    handleSaveQuiz,
    handleTogglePublish,
    handleUnarchive,
  };
}
