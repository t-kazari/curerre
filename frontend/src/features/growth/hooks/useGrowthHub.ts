"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { updateUrlQueryParams } from "@/hooks/useUrlQueryState";
import { getErrorMessage } from "@/lib/errors";
import {
  type CourseDetail,
  type GrowthAccessibleMember,
  type GrowthMemberSummary,
  type OneOnOneCreatePayload,
  type OneOnOneLogResponse,
  type OneOnOneUpdatePayload,
  type Skill,
  type SupervisorSimple,
  type UserGoalCreatePayload,
  type UserGoalResponse,
  type UserGoalUpdatePayload,
  createGoalApi,
  createOneOnOneLogApi,
  deleteGoalApi,
  deleteOneOnOneLogApi,
  fetchAccessibleGrowthMembersApi,
  fetchGoalsApi,
  fetchGrowthMemberSummaryApi,
  fetchLearningTracks,
  fetchOneOnOneLogsApi,
  fetchSkillCategories,
  fetchUsers,
  updateGoalApi,
  updateOneOnOneLogApi,
} from "@/lib/api";

export type GrowthTabKey = "goals" | "one_on_ones" | "endorsements";

export function isValidGrowthTab(value: string | null): value is GrowthTabKey {
  return value === "goals" || value === "one_on_ones" || value === "endorsements";
}

export function useGrowthHub(initialTab?: GrowthTabKey, initialUserId?: number | null) {
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();
  const { showToast } = useToast();

  const [activeTab, setActiveTabState] = useState<GrowthTabKey>(initialTab ?? "goals");
  const setActiveTab = useCallback((nextTab: GrowthTabKey) => {
    setActiveTabState(nextTab);
    updateUrlQueryParams({ tab: nextTab });
  }, []);
  const [members, setMembers] = useState<GrowthAccessibleMember[]>([]);
  const [selectedUserIdOverride, setSelectedUserIdOverride] = useState<number | null>(
    initialUserId ?? null
  );

  const [skills, setSkills] = useState<Skill[]>([]);
  const [courses, setCourses] = useState<CourseDetail[]>([]);
  const [allUsers, setAllUsers] = useState<SupervisorSimple[]>([]);

  const [summary, setSummary] = useState<GrowthMemberSummary | null>(null);
  const [goals, setGoals] = useState<UserGoalResponse[]>([]);
  const [oneOnOneLogs, setOneOnOneLogs] = useState<OneOnOneLogResponse[]>([]);

  const [initialLoading, setInitialLoading] = useState(true);
  const [memberLoading, setMemberLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveUserId = useMemo(() => {
    if (
      selectedUserIdOverride !== null &&
      members.some((m) => m.id === selectedUserIdOverride)
    ) {
      return selectedUserIdOverride;
    }
    const selfMember = members.find((m) => m.is_self);
    if (selfMember) return selfMember.id;
    if (members.length > 0) return members[0].id;
    return currentUser?.id ?? null;
  }, [selectedUserIdOverride, members, currentUser]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === effectiveUserId) ?? null,
    [members, effectiveUserId]
  );

  const isOwnView = useMemo(() => {
    if (!currentUser || effectiveUserId === null) return true;
    if (selectedMember) return selectedMember.is_self;
    return effectiveUserId === currentUser.id;
  }, [currentUser, effectiveUserId, selectedMember]);

  const canSwitchMembers = members.length >= 2;

  // カタログ・アクセス可能メンバー一覧の初回ロード
  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !currentUser) {
      return;
    }

    const loadCatalogs = async () => {
      try {
        const [membersRes, catsRes, tracksRes, usersRes] = await Promise.all([
          fetchAccessibleGrowthMembersApi(),
          fetchSkillCategories(),
          fetchLearningTracks(currentUser.id),
          fetchUsers(),
        ]);
        if (!active) return;

        setMembers(membersRes);
        setSkills(catsRes.flatMap((c) => c.skills || []));

        const courseMap = new Map<number, CourseDetail>();
        for (const track of tracksRes) {
          for (const course of track.courses || []) {
            if (!courseMap.has(course.id)) {
              courseMap.set(course.id, course);
            }
          }
        }
        setCourses(Array.from(courseMap.values()));
        setAllUsers(usersRes);
        setError(null);
      } catch (err: unknown) {
        if (!active) return;
        setError(getErrorMessage(err, "メンバー・マスタ情報の取得に失敗しました。"));
      } finally {
        if (active) {
          setInitialLoading(false);
        }
      }
    };

    void loadCatalogs();
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser]);

  // 対象メンバーのデータ取得
  const loadMemberData = useCallback(async (userId: number) => {
    const [summaryRes, goalsRes, logsRes] = await Promise.all([
      fetchGrowthMemberSummaryApi(userId),
      fetchGoalsApi({ user_id: userId }),
      fetchOneOnOneLogsApi(userId),
    ]);
    return { summaryRes, goalsRes, logsRes };
  }, []);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !currentUser || effectiveUserId === null) {
      return;
    }

    const run = async () => {
      try {
        const { summaryRes, goalsRes, logsRes } = await loadMemberData(effectiveUserId);
        if (!active) return;
        setSummary(summaryRes);
        setGoals(goalsRes);
        setOneOnOneLogs(logsRes);
        setError(null);
      } catch (err: unknown) {
        if (!active) return;
        setError(getErrorMessage(err, "1on1・目標データの取得に失敗しました。"));
      } finally {
        if (active) {
          setMemberLoading(false);
        }
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser, effectiveUserId, loadMemberData]);

  const refreshMemberData = useCallback(async () => {
    if (effectiveUserId === null) return;
    setMemberLoading(true);
    try {
      const { summaryRes, goalsRes, logsRes } = await loadMemberData(effectiveUserId);
      setSummary(summaryRes);
      setGoals(goalsRes);
      setOneOnOneLogs(logsRes);
      setError(null);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "最新データの再取得に失敗しました。");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setMemberLoading(false);
    }
  }, [effectiveUserId, loadMemberData, showToast]);

  const refreshSummaryOnly = useCallback(async () => {
    if (effectiveUserId === null) return;
    try {
      const summaryRes = await fetchGrowthMemberSummaryApi(effectiveUserId);
      setSummary(summaryRes);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "サマリの更新に失敗しました。"), "error");
    }
  }, [effectiveUserId, showToast]);

  const selectMember = useCallback(
    (userId: number) => {
      if (userId === effectiveUserId) return;
      setMemberLoading(true);
      setSelectedUserIdOverride(userId);
      updateUrlQueryParams({ userId: String(userId) });
    },
    [effectiveUserId]
  );

  // 目標 CRUD
  const handleCreateGoal = useCallback(
    async (payload: UserGoalCreatePayload): Promise<UserGoalResponse> => {
      if (effectiveUserId === null) {
        throw new Error("対象メンバーが選択されていません。");
      }
      const created = await createGoalApi({
        ...payload,
        user_id: payload.user_id ?? effectiveUserId,
      });
      setGoals((prev) => [created, ...prev]);
      showToast("目標を作成しました", "success");
      await refreshSummaryOnly();
      return created;
    },
    [effectiveUserId, refreshSummaryOnly, showToast]
  );

  const handleUpdateGoal = useCallback(
    async (
      goalId: number,
      payload: UserGoalUpdatePayload,
      successMessage = "目標を更新しました"
    ): Promise<UserGoalResponse> => {
      const updated = await updateGoalApi(goalId, payload);
      setGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
      if (successMessage) {
        showToast(successMessage, "success");
      }
      await refreshSummaryOnly();
      return updated;
    },
    [refreshSummaryOnly, showToast]
  );

  const handleDeleteGoal = useCallback(
    async (goalId: number): Promise<void> => {
      await deleteGoalApi(goalId);
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
      showToast("目標を削除しました", "info");
      await refreshSummaryOnly();
    },
    [refreshSummaryOnly, showToast]
  );

  // 1on1 ログ CRUD
  const handleCreateOneOnOne = useCallback(
    async (payload: OneOnOneCreatePayload): Promise<OneOnOneLogResponse> => {
      if (effectiveUserId === null) {
        throw new Error("対象メンバーが選択されていません。");
      }
      const created = await createOneOnOneLogApi({
        ...payload,
        member_id: payload.member_id ?? effectiveUserId,
      });
      setOneOnOneLogs((prev) =>
        [created, ...prev].sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))
      );
      showToast("1on1ログを記録しました", "success");
      await refreshSummaryOnly();
      return created;
    },
    [effectiveUserId, refreshSummaryOnly, showToast]
  );

  const handleUpdateOneOnOne = useCallback(
    async (
      logId: number,
      payload: OneOnOneUpdatePayload,
      successMessage = "1on1ログを更新しました"
    ): Promise<OneOnOneLogResponse> => {
      const updated = await updateOneOnOneLogApi(logId, payload);
      setOneOnOneLogs((prev) =>
        prev
          .map((item) => (item.id === logId ? updated : item))
          .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))
      );
      if (successMessage) {
        showToast(successMessage, "success");
      }
      await refreshSummaryOnly();
      return updated;
    },
    [refreshSummaryOnly, showToast]
  );

  const handleDeleteOneOnOne = useCallback(
    async (logId: number): Promise<void> => {
      await deleteOneOnOneLogApi(logId);
      setOneOnOneLogs((prev) => prev.filter((item) => item.id !== logId));
      showToast("1on1ログを削除しました", "info");
      await refreshSummaryOnly();
    },
    [refreshSummaryOnly, showToast]
  );

  return {
    currentUser,
    isAuthenticated,
    isAuthLoading,
    activeTab,
    setActiveTab,
    members,
    selectedUserId: effectiveUserId,
    selectedMember,
    isOwnView,
    canSwitchMembers,
    selectMember,
    skills,
    courses,
    allUsers,
    summary,
    goals,
    oneOnOneLogs,
    initialLoading,
    memberLoading,
    error,
    refreshMemberData,
    refreshSummaryOnly,
    handleCreateGoal,
    handleUpdateGoal,
    handleDeleteGoal,
    handleCreateOneOnOne,
    handleUpdateOneOnOne,
    handleDeleteOneOnOne,
  };
}
