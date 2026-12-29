"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canAuthorCourses } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import { useBeforeUnloadGuard } from "@/hooks/useBeforeUnloadGuard";
import {
  fetchCmsCourseDetail,
  updateCmsCourse,
  toggleCmsCoursePublish,
  createCmsLesson,
  updateCmsLesson,
  deleteCmsLesson,
  reorderCmsLessons,
  upsertCmsQuiz,
  deleteCmsQuiz,
  fetchCmsLessonQuiz,
  upsertCmsLessonQuiz,
  deleteCmsLessonQuiz,
  upsertCmsBadge,
  deleteCmsBadge,
  fetchSkillCategories,
  fetchCmsTracks,
  unarchiveCmsCourse,
  type CourseAdminDetail,
  type SkillCategory,
  type LearningTrack,
  type LessonDetail,
  type QuizAdminUpsertInput,
  type LessonQuizAdminUpsertInput,
  type QuizQuestionAdmin,
} from "@/lib/api";
import {
  createClientKey,
  createEmptyQuizEditorState,
  serializeQuizEditorState,
  validateQuizEditorState,
  type BadgeTier,
  type CourseEditorTab,
  type LessonEditorSubTab,
  type QuizEditorState,
  type QuizQuestionDraft,
} from "../types";

type PendingLessonNavigation =
  | { type: "select"; index: number; lesson: LessonDetail }
  | { type: "jumpQuiz"; lessonId: number }
  | { type: "addLesson" };

function quizQuestionsToDrafts(questions: QuizQuestionAdmin[]): QuizQuestionDraft[] {
  return questions.map((q, qIdx) => ({
    client_key: q.id != null ? `q-id-${q.id}` : createClientKey("q"),
    id: q.id ?? undefined,
    question_text: q.question_text,
    question_type: q.question_type === "multiple" ? "multiple" : "single",
    explanation: q.explanation || "",
    sort_order: q.sort_order ?? qIdx + 1,
    choices: q.choices.map((ch, chIdx) => ({
      client_key: ch.id != null ? `ch-id-${ch.id}` : createClientKey("ch"),
      id: ch.id ?? undefined,
      choice_text: ch.choice_text,
      is_correct: Boolean(ch.is_correct),
      sort_order: ch.sort_order ?? chIdx + 1,
    })),
  }));
}

function editorStateToQuestionsPayload(state: QuizEditorState): QuizQuestionAdmin[] {
  return state.questions.map((q, qIdx) => ({
    id: q.id ?? undefined,
    question_text: q.question_text.trim(),
    question_type: q.question_type,
    explanation: q.explanation.trim() || undefined,
    sort_order: qIdx + 1,
    choices: q.choices.map((ch, chIdx) => ({
      id: ch.id ?? undefined,
      choice_text: ch.choice_text.trim(),
      is_correct: ch.is_correct,
      sort_order: chIdx + 1,
    })),
  }));
}

function courseQuizAdminToEditorState(
  quiz: QuizAdminUpsertInput | null | undefined,
  defaultCourseTitle: string
): QuizEditorState {
  if (!quiz) {
    return createEmptyQuizEditorState(`${defaultCourseTitle} 修了理解度チェック`, true);
  }
  return {
    title: quiz.title || `${defaultCourseTitle} 修了理解度チェック`,
    passing_percentage: quiz.passing_percentage ?? 80,
    is_required: true,
    questions: quizQuestionsToDrafts(quiz.questions ?? []),
  };
}

function lessonQuizAdminToEditorState(
  quiz: LessonQuizAdminUpsertInput
): QuizEditorState {
  return {
    title: quiz.title,
    passing_percentage: quiz.passing_percentage ?? 80,
    is_required: quiz.is_required ?? true,
    questions: quizQuestionsToDrafts(quiz.questions ?? []),
  };
}

function serializeLessonContent(lesson: LessonDetail | null): string {
  if (!lesson) return "";
  return JSON.stringify({
    id: lesson.id,
    title: lesson.title,
    content_type: lesson.content_type,
    content_body: lesson.content_body || "",
    media_url: lesson.media_url || "",
    linked_skill_item_id: lesson.linked_skill_item_id || null,
  });
}

function serializeCourseSettings(settings: {
  title: string;
  description: string;
  difficulty: string;
  estimatedMinutes: number;
  trackId: number | undefined;
  skillId: number | undefined;
  linkedSkillItemId: number | undefined;
  hasBadge: boolean;
  badgeName: string;
  badgeTier: BadgeTier;
  badgeIcon: string;
  badgeDesc: string;
}): string {
  return JSON.stringify({
    ...settings,
    trackId: settings.trackId ?? null,
    skillId: settings.skillId ?? null,
    linkedSkillItemId: settings.linkedSkillItemId ?? null,
  });
}

export function useCourseEditor(courseId: number, initialTab: CourseEditorTab) {
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [course, setCourse] = useState<CourseAdminDetail | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingQuiz, setDeletingQuiz] = useState(false);
  const [activeTab, setActiveTab] = useState<CourseEditorTab>(initialTab);

  // --- タブ1: 基本設定 & バッジ ---
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [difficulty, setDifficulty] = useState("intermediate");
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [trackId, setTrackId] = useState<number | undefined>(undefined);
  const [skillId, setSkillId] = useState<number | undefined>(undefined);
  const [linkedSkillItemId, setLinkedSkillItemId] = useState<number | undefined>(
    undefined
  );

  // バッジ設定
  const [hasBadge, setHasBadge] = useState(false);
  const [badgeName, setBadgeName] = useState("");
  const [badgeTier, setBadgeTier] = useState<BadgeTier>("bronze");
  const [badgeIcon, setBadgeIcon] = useState("code");
  const [badgeDesc, setBadgeDesc] = useState("");
  const [savedSettingsSnapshot, setSavedSettingsSnapshot] = useState("");

  // --- タブ2: 単元 (Lessons) ---
  const [selectedLessonIndex, setSelectedLessonIndex] = useState<number>(0);
  const [editingLesson, setEditingLesson] = useState<LessonDetail | null>(null);
  const [savedLessonContentSnapshot, setSavedLessonContentSnapshot] = useState("");
  const [lessonSubTab, setLessonSubTab] = useState<LessonEditorSubTab>("content");
  const [deleteLessonTargetId, setDeleteLessonTargetId] = useState<number | null>(
    null
  );
  const [pendingLessonNav, setPendingLessonNav] =
    useState<PendingLessonNavigation | null>(null);

  // 単元確認テスト状態
  const [lessonQuizDraft, setLessonQuizDraft] = useState<QuizEditorState>(() =>
    createEmptyQuizEditorState("", true)
  );
  const [savedLessonQuizSnapshot, setSavedLessonQuizSnapshot] = useState<string>(() =>
    serializeQuizEditorState(createEmptyQuizEditorState("", true))
  );
  const [hasSavedLessonQuiz, setHasSavedLessonQuiz] = useState(false);
  const [loadedLessonQuizForId, setLoadedLessonQuizForId] = useState<number | null>(
    null
  );
  const [lessonQuizLoading, setLessonQuizLoading] = useState(false);
  const [deletingLessonQuiz, setDeletingLessonQuiz] = useState(false);

  // --- タブ3: 修了テスト (Course Quiz) ---
  const [courseQuizDraft, setCourseQuizDraft] = useState<QuizEditorState>(() =>
    createEmptyQuizEditorState("", true)
  );
  const [savedCourseQuizSnapshot, setSavedCourseQuizSnapshot] = useState<string>(() =>
    serializeQuizEditorState(createEmptyQuizEditorState("", true))
  );
  const [hasSavedCourseQuiz, setHasSavedCourseQuiz] = useState(false);

  const selectedLessonIdRef = useRef<number | null>(null);
  const lessonQuizRequestIdRef = useRef(0);

  useEffect(() => {
    selectedLessonIdRef.current = editingLesson?.id ?? null;
  }, [editingLesson?.id]);

  const hasUnsavedLessonContent = useMemo(() => {
    if (!editingLesson) return false;
    return serializeLessonContent(editingLesson) !== savedLessonContentSnapshot;
  }, [editingLesson, savedLessonContentSnapshot]);

  const hasUnsavedLessonQuiz = useMemo(() => {
    if (!editingLesson || loadedLessonQuizForId !== editingLesson.id) return false;
    return serializeQuizEditorState(lessonQuizDraft) !== savedLessonQuizSnapshot;
  }, [editingLesson, loadedLessonQuizForId, lessonQuizDraft, savedLessonQuizSnapshot]);

  const hasUnsavedSettings = useMemo(() => {
    if (!course || !savedSettingsSnapshot) return false;
    return (
      serializeCourseSettings({
        title,
        description,
        difficulty,
        estimatedMinutes,
        trackId,
        skillId,
        linkedSkillItemId,
        hasBadge,
        badgeName,
        badgeTier,
        badgeIcon,
        badgeDesc,
      }) !== savedSettingsSnapshot
    );
  }, [
    course,
    savedSettingsSnapshot,
    title,
    description,
    difficulty,
    estimatedMinutes,
    trackId,
    skillId,
    linkedSkillItemId,
    hasBadge,
    badgeName,
    badgeTier,
    badgeIcon,
    badgeDesc,
  ]);

  const hasUnsavedCourseQuiz = useMemo(() => {
    return serializeQuizEditorState(courseQuizDraft) !== savedCourseQuizSnapshot;
  }, [courseQuizDraft, savedCourseQuizSnapshot]);

  const hasAnyUnsavedChanges =
    hasUnsavedSettings ||
    hasUnsavedLessonContent ||
    hasUnsavedLessonQuiz ||
    hasUnsavedCourseQuiz;

  useBeforeUnloadGuard(hasAnyUnsavedChanges);

  const applyLessonSelection = useCallback((idx: number, lesson: LessonDetail) => {
    const nextLesson = { ...lesson };
    setSelectedLessonIndex(idx);
    setEditingLesson(nextLesson);
    setSavedLessonContentSnapshot(serializeLessonContent(nextLesson));
    selectedLessonIdRef.current = nextLesson.id;
  }, []);

  const loadLessonQuiz = useCallback(
    async (lesson: LessonDetail) => {
      const requestId = ++lessonQuizRequestIdRef.current;
      setLessonQuizLoading(true);
      try {
        const serverQuiz = await fetchCmsLessonQuiz(lesson.id);
        if (lessonQuizRequestIdRef.current !== requestId) return;
        if (serverQuiz) {
          const draft = lessonQuizAdminToEditorState(serverQuiz);
          setLessonQuizDraft(draft);
          setSavedLessonQuizSnapshot(serializeQuizEditorState(draft));
          setHasSavedLessonQuiz(true);
        } else {
          const draft = createEmptyQuizEditorState(
            `${lesson.title} 確認テスト`,
            true
          );
          setLessonQuizDraft(draft);
          setSavedLessonQuizSnapshot(serializeQuizEditorState(draft));
          setHasSavedLessonQuiz(false);
        }
        setLoadedLessonQuizForId(lesson.id);
      } catch (err: unknown) {
        if (lessonQuizRequestIdRef.current !== requestId) return;
        showToast(
          getErrorMessage(err, "単元確認テストの取得に失敗しました"),
          "error"
        );
      } finally {
        if (lessonQuizRequestIdRef.current === requestId) {
          setLessonQuizLoading(false);
        }
      }
    },
    [showToast]
  );

  const applyFetchedData = useCallback(
    (
      courseData: CourseAdminDetail,
      catData: SkillCategory[],
      trackData: LearningTrack[],
      options?: {
        preserveLessonId?: number | null;
        preserveLessonContent?: boolean;
        refreshCourseQuiz?: boolean;
      }
    ) => {
      setCourse(courseData);
      setCategories(catData);
      setTracks(trackData);

      const nextTitle = courseData.title;
      const nextDescription = courseData.description || "";
      const nextDifficulty = courseData.difficulty_level;
      const nextEstimatedMinutes = courseData.estimated_minutes;
      const nextTrackId = courseData.track_id || undefined;
      const nextSkillId = courseData.skill_id || undefined;
      const nextLinkedSkillItemId = courseData.linked_skill_item_id || undefined;

      setTitle(nextTitle);
      setDescription(nextDescription);
      setDifficulty(nextDifficulty);
      setEstimatedMinutes(nextEstimatedMinutes);
      setTrackId(nextTrackId);
      setSkillId(nextSkillId);
      setLinkedSkillItemId(nextLinkedSkillItemId);

      const nextHasBadge = Boolean(courseData.badge);
      const nextBadgeName = courseData.badge
        ? courseData.badge.name
        : `${courseData.title} Certified Associate`;
      const nextBadgeTier: BadgeTier = courseData.badge
        ? (courseData.badge.badge_tier as BadgeTier)
        : "bronze";
      const nextBadgeIcon = courseData.badge ? courseData.badge.icon_type : "code";
      const nextBadgeDesc = courseData.badge
        ? courseData.badge.description || ""
        : "";

      setHasBadge(nextHasBadge);
      setBadgeName(nextBadgeName);
      setBadgeTier(nextBadgeTier);
      setBadgeIcon(nextBadgeIcon);
      setBadgeDesc(nextBadgeDesc);

      setSavedSettingsSnapshot(
        serializeCourseSettings({
          title: nextTitle,
          description: nextDescription,
          difficulty: nextDifficulty,
          estimatedMinutes: nextEstimatedMinutes,
          trackId: nextTrackId,
          skillId: nextSkillId,
          linkedSkillItemId: nextLinkedSkillItemId,
          hasBadge: nextHasBadge,
          badgeName: nextBadgeName,
          badgeTier: nextBadgeTier,
          badgeIcon: nextBadgeIcon,
          badgeDesc: nextBadgeDesc,
        })
      );

      if (courseData.lessons.length > 0) {
        const targetId =
          options?.preserveLessonId !== undefined
            ? options.preserveLessonId
            : selectedLessonIdRef.current;
        const foundIdx =
          targetId !== null
            ? courseData.lessons.findIndex((l) => l.id === targetId)
            : -1;
        const nextIdx = foundIdx >= 0 ? foundIdx : 0;
        const nextLesson = courseData.lessons[nextIdx];

        if (options?.preserveLessonContent && foundIdx >= 0) {
          setSelectedLessonIndex(nextIdx);
          setEditingLesson((prev) =>
            prev
              ? {
                  ...prev,
                  has_quiz: nextLesson.has_quiz,
                  quiz_is_required: nextLesson.quiz_is_required,
                  quiz_question_count: nextLesson.quiz_question_count,
                  quiz_passing_percentage: nextLesson.quiz_passing_percentage,
                  quiz_title: nextLesson.quiz_title,
                }
              : { ...nextLesson }
          );
        } else {
          applyLessonSelection(nextIdx, nextLesson);
        }
      } else {
        setEditingLesson(null);
        setSavedLessonContentSnapshot("");
        setSelectedLessonIndex(0);
        selectedLessonIdRef.current = null;
      }

      if (options?.refreshCourseQuiz !== false) {
        const nextQuizState = courseQuizAdminToEditorState(
          courseData.quiz,
          courseData.title
        );
        setCourseQuizDraft(nextQuizState);
        setSavedCourseQuizSnapshot(serializeQuizEditorState(nextQuizState));
        setHasSavedCourseQuiz(Boolean(courseData.quiz));
      }
    },
    [applyLessonSelection]
  );

  const loadData = useCallback(
    async (options?: {
      preserveLessonId?: number | null;
      preserveLessonContent?: boolean;
      refreshCourseQuiz?: boolean;
    }) => {
      if (!currentUser || !canAuthorCourses(currentUser)) {
        setLoading(false);
        return null;
      }
      try {
        const [courseData, catData, trackData] = await Promise.all([
          fetchCmsCourseDetail(courseId, currentUser.id),
          fetchSkillCategories(),
          fetchCmsTracks(currentUser.id),
        ]);
        applyFetchedData(courseData, catData, trackData, options);
        return courseData;
      } catch (err: unknown) {
        showToast(getErrorMessage(err, "コース詳細の取得に失敗しました"), "error");
        router.push("/admin/courses");
        return null;
      } finally {
        setLoading(false);
      }
    },
    [courseId, currentUser, applyFetchedData, router, showToast]
  );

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
          applyFetchedData(courseData, catData, trackData, {
            preserveLessonId: null,
            refreshCourseQuiz: true,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          showToast(
            getErrorMessage(err, "コース詳細の取得に失敗しました"),
            "error"
          );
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
      await loadData({
        preserveLessonId: editingLesson?.id ?? null,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: !hasUnsavedCourseQuiz,
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const performAddLesson = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const nextIndex = (course?.lessons.length || 0) + 1;
      const created = await createCmsLesson(
        courseId,
        {
          title: `第${nextIndex}回: 新しい単元`,
          content_type: "markdown",
          content_body:
            "# 新しい単元のタイトル\n\nここに解説や手順を入力してください。",
          sort_order: nextIndex,
        },
        currentUser.id
      );
      showToast("単元を追加しました", "success");
      setLessonSubTab("content");
      setLoadedLessonQuizForId(null);
      await loadData({
        preserveLessonId: created.id,
        refreshCourseQuiz: false,
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "単元の追加に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddLesson = () => {
    if (hasUnsavedLessonContent || hasUnsavedLessonQuiz) {
      setPendingLessonNav({ type: "addLesson" });
      return;
    }
    void performAddLesson();
  };

  const handleSelectLesson = (idx: number, lesson: LessonDetail) => {
    if (editingLesson?.id === lesson.id) return;
    if (hasUnsavedLessonContent || hasUnsavedLessonQuiz) {
      setPendingLessonNav({ type: "select", index: idx, lesson });
      return;
    }
    applyLessonSelection(idx, lesson);
    setLoadedLessonQuizForId(null);
    if (lessonSubTab === "quiz") {
      void loadLessonQuiz(lesson);
    }
  };

  const handleChangeLessonSubTab = (nextSubTab: LessonEditorSubTab) => {
    setLessonSubTab(nextSubTab);
    if (
      nextSubTab === "quiz" &&
      editingLesson &&
      loadedLessonQuizForId !== editingLesson.id
    ) {
      void loadLessonQuiz(editingLesson);
    }
  };

  const handleJumpToLessonQuiz = (lessonId: number) => {
    if (!course) return;
    const idx = course.lessons.findIndex((l) => l.id === lessonId);
    if (idx < 0) return;
    const targetLesson = course.lessons[idx];

    if (
      editingLesson &&
      editingLesson.id !== targetLesson.id &&
      (hasUnsavedLessonContent || hasUnsavedLessonQuiz)
    ) {
      setActiveTab("lessons");
      setPendingLessonNav({ type: "jumpQuiz", lessonId });
      return;
    }

    setActiveTab("lessons");
    applyLessonSelection(idx, targetLesson);
    setLessonSubTab("quiz");
    if (loadedLessonQuizForId !== targetLesson.id) {
      void loadLessonQuiz(targetLesson);
    }
  };

  const confirmPendingLessonNavigation = () => {
    const nav = pendingLessonNav;
    setPendingLessonNav(null);
    if (!nav) return;

    if (nav.type === "addLesson") {
      void performAddLesson();
      return;
    }

    if (nav.type === "select") {
      applyLessonSelection(nav.index, nav.lesson);
      setLoadedLessonQuizForId(null);
      if (lessonSubTab === "quiz") {
        void loadLessonQuiz(nav.lesson);
      }
      return;
    }

    if (nav.type === "jumpQuiz" && course) {
      const idx = course.lessons.findIndex((l) => l.id === nav.lessonId);
      if (idx >= 0) {
        const targetLesson = course.lessons[idx];
        applyLessonSelection(idx, targetLesson);
        setLessonSubTab("quiz");
        setLoadedLessonQuizForId(null);
        void loadLessonQuiz(targetLesson);
      }
    }
  };

  const handleSaveLesson = async () => {
    if (!currentUser || !editingLesson) return;
    setSaving(true);
    try {
      const targetId = editingLesson.id;
      await updateCmsLesson(
        targetId,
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
      await loadData({
        preserveLessonId: targetId,
        refreshCourseQuiz: false,
      });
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
    const deletingCurrent = editingLesson?.id === deleteLessonTargetId;
    setSaving(true);
    try {
      await deleteCmsLesson(deleteLessonTargetId, currentUser.id);
      showToast("単元を削除しました", "success");
      setDeleteLessonTargetId(null);
      if (deletingCurrent) {
        setLoadedLessonQuizForId(null);
      }
      await loadData({
        preserveLessonId: deletingCurrent ? null : editingLesson?.id ?? null,
        preserveLessonContent: !deletingCurrent && hasUnsavedLessonContent,
        refreshCourseQuiz: false,
      });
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
      await loadData({
        preserveLessonId: editingLesson?.id ?? newLessons[targetIndex].id,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: false,
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "並び替えに失敗しました"), "error");
    }
  };

  const handleSaveLessonQuiz = async () => {
    if (!currentUser || !editingLesson) return;
    const errors = validateQuizEditorState(lessonQuizDraft);
    if (errors.length > 0) {
      showToast(errors[0], "error");
      return;
    }

    setSaving(true);
    try {
      const targetLessonId = editingLesson.id;
      const saved = await upsertCmsLessonQuiz(targetLessonId, {
        title: lessonQuizDraft.title.trim(),
        passing_percentage: lessonQuizDraft.passing_percentage,
        is_required: lessonQuizDraft.is_required,
        questions: editorStateToQuestionsPayload(lessonQuizDraft),
      });
      const nextDraft = lessonQuizAdminToEditorState(saved);
      setLessonQuizDraft(nextDraft);
      setSavedLessonQuizSnapshot(serializeQuizEditorState(nextDraft));
      setHasSavedLessonQuiz(true);
      setLoadedLessonQuizForId(targetLessonId);
      showToast("単元確認テストを保存しました", "success");
      await loadData({
        preserveLessonId: targetLessonId,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: false,
      });
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "単元確認テストの保存に失敗しました"),
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLessonQuiz = async () => {
    if (!currentUser || !editingLesson) return;
    setDeletingLessonQuiz(true);
    try {
      const targetLesson = editingLesson;
      await deleteCmsLessonQuiz(targetLesson.id);
      const resetDraft = createEmptyQuizEditorState(
        `${targetLesson.title} 確認テスト`,
        true
      );
      setLessonQuizDraft(resetDraft);
      setSavedLessonQuizSnapshot(serializeQuizEditorState(resetDraft));
      setHasSavedLessonQuiz(false);
      setLoadedLessonQuizForId(targetLesson.id);
      showToast("単元確認テストを削除しました", "success");
      await loadData({
        preserveLessonId: targetLesson.id,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: false,
      });
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "単元確認テストの削除に失敗しました"),
        "error"
      );
    } finally {
      setDeletingLessonQuiz(false);
    }
  };

  const handleSaveCourseQuiz = async () => {
    if (!currentUser) return;
    const errors = validateQuizEditorState(courseQuizDraft);
    if (errors.length > 0) {
      showToast(errors[0], "error");
      return;
    }

    setSaving(true);
    try {
      const saved = await upsertCmsQuiz(
        courseId,
        {
          title: courseQuizDraft.title.trim(),
          passing_percentage: courseQuizDraft.passing_percentage,
          questions: editorStateToQuestionsPayload(courseQuizDraft),
        },
        currentUser.id
      );
      const nextDraft = courseQuizAdminToEditorState(saved, title);
      setCourseQuizDraft(nextDraft);
      setSavedCourseQuizSnapshot(serializeQuizEditorState(nextDraft));
      setHasSavedCourseQuiz(true);
      showToast("修了テストを保存しました", "success");
      await loadData({
        preserveLessonId: editingLesson?.id ?? null,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: true,
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "修了テストの保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCourseQuiz = async () => {
    if (!currentUser) return;
    setDeletingQuiz(true);
    try {
      await deleteCmsQuiz(courseId);
      const resetDraft = createEmptyQuizEditorState(
        `${title} 修了理解度チェック`,
        true
      );
      setCourseQuizDraft(resetDraft);
      setSavedCourseQuizSnapshot(serializeQuizEditorState(resetDraft));
      setHasSavedCourseQuiz(false);
      showToast("修了テストを削除しました", "success");
      await loadData({
        preserveLessonId: editingLesson?.id ?? null,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: true,
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "修了テストの削除に失敗しました"), "error");
    } finally {
      setDeletingQuiz(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!currentUser) return;
    try {
      const res = await toggleCmsCoursePublish(courseId, currentUser.id);
      showToast(
        res.is_published
          ? "コースを全体公開しました"
          : "コースを下書きに設定しました",
        "success"
      );
      await loadData({
        preserveLessonId: editingLesson?.id ?? null,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: !hasUnsavedCourseQuiz,
      });
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "公開ステータスの変更に失敗しました"),
        "error"
      );
    }
  };

  const handleUnarchive = async () => {
    if (!currentUser) return;
    try {
      await unarchiveCmsCourse(courseId, currentUser.id);
      showToast(
        "コースのアーカイブを解除し、下書き状態に復元しました",
        "success"
      );
      await loadData({
        preserveLessonId: editingLesson?.id ?? null,
        preserveLessonContent: hasUnsavedLessonContent,
        refreshCourseQuiz: !hasUnsavedCourseQuiz,
      });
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
    deletingQuiz,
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
    editingLesson,
    setEditingLesson,
    lessonSubTab,
    hasUnsavedLessonContent,
    hasUnsavedLessonQuiz,
    hasUnsavedCourseQuiz,
    lessonQuizDraft,
    setLessonQuizDraft,
    hasSavedLessonQuiz,
    lessonQuizLoading,
    deletingLessonQuiz,
    courseQuizDraft,
    setCourseQuizDraft,
    hasSavedCourseQuiz,
    pendingLessonNav,
    cancelPendingLessonNavigation: () => setPendingLessonNav(null),
    confirmPendingLessonNavigation,
    handleSaveSettings,
    handleAddLesson,
    handleSelectLesson,
    handleChangeLessonSubTab,
    handleJumpToLessonQuiz,
    handleSaveLesson,
    handleDeleteLesson,
    deleteLessonTargetId,
    setDeleteLessonTargetId,
    confirmDeleteLesson,
    handleMoveLesson,
    handleSaveLessonQuiz,
    handleDeleteLessonQuiz,
    handleSaveCourseQuiz,
    handleDeleteCourseQuiz,
    handleTogglePublish,
    handleUnarchive,
  };
}
