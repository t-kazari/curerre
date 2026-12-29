"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canManageProjects } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  type AccountItem,
  type MyProjectsResponse,
  type ProjectAssignmentItem,
  type ProjectDashboardResponse,
  type ProjectItem,
  type Skill,
  type SupervisorSimple,
  deleteAccountApi,
  deleteProjectApi,
  deleteProjectAssignmentApi,
  fetchAccountsApi,
  fetchMyProjectsApi,
  fetchProjectDashboardApi,
  fetchSkillCategories,
  fetchUsers,
  importAssignmentToCareerSheetApi,
  updateMyAssignmentNoteApi,
} from "@/lib/api";
import type { ManagerTabKey } from "../constants";

const VALID_MANAGER_TABS: readonly ManagerTabKey[] = [
  "accounts",
  "projects",
  "members",
  "releasing",
];

function readInitialTabFromUrl(): ManagerTabKey {
  if (typeof window === "undefined") return "accounts";
  const tab = new URLSearchParams(window.location.search).get("tab");
  if (tab && (VALID_MANAGER_TABS as readonly string[]).includes(tab)) {
    return tab as ManagerTabKey;
  }
  return "accounts";
}

function readInitialAvailFromUrl(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("avail") || "";
}

export interface ProjectsConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export function useProjectsPage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();
  const { showToast } = useToast();

  const isManagerRole = canManageProjects(currentUser);

  const [dashboard, setDashboard] = useState<ProjectDashboardResponse | null>(null);
  const [allAccounts, setAllAccounts] = useState<AccountItem[]>([]);
  const [myProjects, setMyProjects] = useState<MyProjectsResponse | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [users, setUsers] = useState<SupervisorSimple[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 管理画面タブ & フィルタ
  const [activeTab, setActiveTabState] = useState<ManagerTabKey>(readInitialTabFromUrl);
  const [keyword, setKeywordState] = useState("");
  const [filterAccountImportance, setFilterAccountImportanceState] = useState("");
  const [filterAccountId, setFilterAccountIdState] = useState<string>("");
  const [filterImportance, setFilterImportanceState] = useState("");
  const [filterStatus, setFilterStatusState] = useState("");
  const [filterContractType, setFilterContractTypeState] = useState("");
  const [filterSkillId, setFilterSkillIdState] = useState<string>("");
  const [memberFilterAvail, setMemberFilterAvail] = useState<string>(readInitialAvailFromUrl);
  const [expandedAccounts, setExpandedAccounts] = useState<Record<number, boolean>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<number, boolean>>({});

  // モーダル制御
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [defaultAccountIdForProject, setDefaultAccountIdForProject] = useState<number | null>(null);
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [assignmentProject, setAssignmentProject] = useState<ProjectItem | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<ProjectAssignmentItem | null>(null);
  const [preselectedAssigneeId, setPreselectedAssigneeId] = useState<number | null>(null);
  const [matchingModalOpen, setMatchingModalOpen] = useState(false);
  const [matchingProject, setMatchingProject] = useState<ProjectItem | null>(null);

  // 一般社員の業務メモ・フェーズ編集用ステート
  const [editingSelfId, setEditingSelfId] = useState<number | null>(null);
  const [selfMemo, setSelfMemo] = useState("");
  const [selfPhases, setSelfPhases] = useState<string[]>([]);
  const [savingSelf, setSavingSelf] = useState(false);
  const [importingId, setImportingId] = useState<number | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ProjectsConfirmState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const executeConfirmDialog = async () => {
    if (!confirmDialog) return;
    setConfirmLoading(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  // URL クエリ同期（tab / avail）
  useEffect(() => {
    if (typeof window === "undefined" || !isManagerRole) return;
    const params = new URLSearchParams(window.location.search);
    params.set("tab", activeTab);
    if (activeTab === "members" && memberFilterAvail) {
      params.set("avail", memberFilterAvail);
    } else {
      params.delete("avail");
    }
    const query = params.toString();
    const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [activeTab, memberFilterAvail, isManagerRole]);

  const applyManagerData = useCallback(
    (
      dashRes: ProjectDashboardResponse,
      accountsRes: AccountItem[],
      catsRes: { skills?: Skill[] }[],
      usersRes: SupervisorSimple[],
      hasKeyword = false
    ) => {
      setDashboard(dashRes);
      setAllAccounts(accountsRes);
      setSkills(catsRes.flatMap((c) => c.skills || []));
      setUsers(usersRes);
      setExpandedAccounts((prev) => {
        const next = { ...prev };
        for (const acc of dashRes.accounts || []) {
          if (next[acc.id] === undefined) {
            next[acc.id] = hasKeyword
              ? acc.active_project_count > 0 || acc.project_count > 0
              : false;
          }
        }
        return next;
      });
      setExpandedProjects((prev) => {
        const next = { ...prev };
        for (const p of dashRes.projects) {
          if (next[p.id] === undefined) {
            next[p.id] = p.status === "active";
          }
        }
        return next;
      });
    },
    []
  );

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      if (isManagerRole) {
        const isProjectsTab = activeTab === "projects";
        const [dashRes, accountsRes, catsRes, usersRes] = await Promise.all([
          fetchProjectDashboardApi(
            {
              keyword: keyword.trim() || undefined,
              account_importance: filterAccountImportance || undefined,
              account_id: isProjectsTab && filterAccountId ? Number(filterAccountId) : undefined,
              importance: isProjectsTab ? filterImportance || undefined : undefined,
              status: isProjectsTab ? filterStatus || undefined : undefined,
              contract_type: isProjectsTab ? filterContractType || undefined : undefined,
              skill_id: isProjectsTab && filterSkillId ? Number(filterSkillId) : undefined,
            },
            currentUser.id
          ),
          fetchAccountsApi(currentUser.id),
          fetchSkillCategories(),
          fetchUsers(),
        ]);
        applyManagerData(
          dashRes,
          accountsRes,
          catsRes,
          usersRes,
          keyword.trim().length > 0
        );
      } else {
        const myRes = await fetchMyProjectsApi(currentUser.id);
        setMyProjects(myRes);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "プロジェクト情報の取得に失敗しました。"));
    } finally {
      setLoading(false);
    }
  }, [
    currentUser,
    isManagerRole,
    activeTab,
    keyword,
    filterAccountImportance,
    filterAccountId,
    filterImportance,
    filterStatus,
    filterContractType,
    filterSkillId,
    applyManagerData,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated || !currentUser) {
      return;
    }

    const viewerId = currentUser.id;
    const run = async () => {
      try {
        if (isManagerRole) {
          const isProjectsTab = activeTab === "projects";
          const [dashRes, accountsRes, catsRes, usersRes] = await Promise.all([
            fetchProjectDashboardApi(
              {
                keyword: keyword.trim() || undefined,
                account_importance: filterAccountImportance || undefined,
                account_id: isProjectsTab && filterAccountId ? Number(filterAccountId) : undefined,
                importance: isProjectsTab ? filterImportance || undefined : undefined,
                status: isProjectsTab ? filterStatus || undefined : undefined,
                contract_type: isProjectsTab ? filterContractType || undefined : undefined,
                skill_id: isProjectsTab && filterSkillId ? Number(filterSkillId) : undefined,
              },
              viewerId
            ),
            fetchAccountsApi(viewerId),
            fetchSkillCategories(),
            fetchUsers(),
          ]);
          if (!cancelled) {
            setError(null);
            applyManagerData(
              dashRes,
              accountsRes,
              catsRes,
              usersRes,
              keyword.trim().length > 0
            );
          }
        } else {
          const myRes = await fetchMyProjectsApi(viewerId);
          if (!cancelled) {
            setError(null);
            setMyProjects(myRes);
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(getErrorMessage(err, "プロジェクト情報の取得に失敗しました。"));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    isAuthenticated,
    currentUser,
    isManagerRole,
    activeTab,
    keyword,
    filterAccountImportance,
    filterAccountId,
    filterImportance,
    filterStatus,
    filterContractType,
    filterSkillId,
    applyManagerData,
  ]);

  const setActiveTab = (tab: ManagerTabKey) => {
    setLoading(true);
    setActiveTabState(tab);
  };
  const setKeyword = (val: string) => {
    setLoading(true);
    setKeywordState(val);
  };
  const setFilterAccountImportance = (val: string) => {
    setLoading(true);
    setFilterAccountImportanceState(val);
  };
  const setFilterAccountId = (val: string) => {
    setLoading(true);
    setFilterAccountIdState(val);
  };
  const setFilterImportance = (val: string) => {
    setLoading(true);
    setFilterImportanceState(val);
  };
  const setFilterStatus = (val: string) => {
    setLoading(true);
    setFilterStatusState(val);
  };
  const setFilterContractType = (val: string) => {
    setLoading(true);
    setFilterContractTypeState(val);
  };
  const setFilterSkillId = (val: string) => {
    setLoading(true);
    setFilterSkillIdState(val);
  };

  const filteredMemberUtilizations = useMemo(() => {
    const list = dashboard?.member_utilizations || [];
    if (!memberFilterAvail) return list;
    if (memberFilterAvail === "releasing_soon") {
      return list.filter((m) => m.is_releasing_soon);
    }
    return list.filter((m) => m.availability_status === memberFilterAvail);
  }, [dashboard, memberFilterAvail]);

  const toggleAccountExpanded = (accountId: number) => {
    setExpandedAccounts((prev) => ({ ...prev, [accountId]: !prev[accountId] }));
  };

  const expandAllAccounts = useCallback(() => {
    setExpandedAccounts(() => {
      const next: Record<number, boolean> = {};
      for (const acc of dashboard?.accounts || []) {
        next[acc.id] = true;
      }
      return next;
    });
  }, [dashboard?.accounts]);

  const collapseAllAccounts = useCallback(() => {
    setExpandedAccounts(() => {
      const next: Record<number, boolean> = {};
      for (const acc of dashboard?.accounts || []) {
        next[acc.id] = false;
      }
      return next;
    });
  }, [dashboard?.accounts]);

  const clearProjectFilters = useCallback(() => {
    setLoading(true);
    setKeywordState("");
    setFilterAccountIdState("");
    setFilterAccountImportanceState("");
    setFilterImportanceState("");
    setFilterStatusState("");
    setFilterContractTypeState("");
    setFilterSkillIdState("");
  }, []);

  const jumpFromKpi = useCallback(
    (
      tab: ManagerTabKey,
      opts?: { status?: string; importance?: string; avail?: string }
    ) => {
      setLoading(true);
      setKeywordState("");
      setFilterAccountIdState("");
      setFilterAccountImportanceState("");
      setFilterImportanceState(opts?.importance ?? "");
      setFilterStatusState(opts?.status ?? "");
      setFilterContractTypeState("");
      setFilterSkillIdState("");
      setMemberFilterAvail(opts?.avail ?? "");
      setActiveTabState(tab);
    },
    []
  );

  const toggleProjectExpanded = (projectId: number) => {
    setExpandedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  const openNewAccountModal = () => {
    setEditingAccount(null);
    setAccountModalOpen(true);
  };

  const openEditAccountModal = (acc: AccountItem) => {
    setEditingAccount(acc);
    setAccountModalOpen(true);
  };

  const openNewProjectModal = (defaultAccId?: number) => {
    setEditingProject(null);
    setDefaultAccountIdForProject(defaultAccId ?? null);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (proj: ProjectItem) => {
    setEditingProject(proj);
    setDefaultAccountIdForProject(proj.account_id);
    setProjectModalOpen(true);
  };

  const openNewAssignmentModal = (proj: ProjectItem) => {
    setPreselectedAssigneeId(null);
    setAssignmentProject(proj);
    setEditingAssignment(null);
    setAssignmentModalOpen(true);
  };

  const openEditAssignmentModal = (proj: ProjectItem, assign: ProjectAssignmentItem) => {
    setPreselectedAssigneeId(null);
    setAssignmentProject(proj);
    setEditingAssignment(assign);
    setAssignmentModalOpen(true);
  };

  const openMatchingModal = (proj: ProjectItem) => {
    setMatchingProject(proj);
    setMatchingModalOpen(true);
  };

  const closeMatchingModal = () => {
    setMatchingModalOpen(false);
  };

  const openAssignmentFromMatching = (proj: ProjectItem, userId: number) => {
    setMatchingModalOpen(false);
    setPreselectedAssigneeId(userId);
    setAssignmentProject(proj);
    setEditingAssignment(null);
    setAssignmentModalOpen(true);
  };

  const closeAssignmentModal = () => {
    setAssignmentModalOpen(false);
    setPreselectedAssigneeId(null);
  };

  const assignmentMemberUtilizations = useMemo(() => {
    const base = dashboard?.member_utilizations || [];
    if (preselectedAssigneeId === null) return base;
    const target = base.find((m) => m.user_id === preselectedAssigneeId);
    if (!target) return base;
    return [target, ...base.filter((m) => m.user_id !== preselectedAssigneeId)];
  }, [dashboard, preselectedAssigneeId]);

  const handleDeleteAccount = (acc: AccountItem) => {
    if (!currentUser) return;
    if (acc.project_count > 0) {
      showToast(
        `アカウント「${acc.name}」には配下に ${acc.project_count} 件の案件が紐づいているため削除できません。先に配下の案件を削除または別アカウントへ移動してください。`,
        "error"
      );
      return;
    }
    setConfirmDialog({
      title: "アカウントの削除",
      description: `アカウント「${acc.name}」を削除しますか？`,
      confirmLabel: "削除する",
      onConfirm: async () => {
        try {
          await deleteAccountApi(acc.id, currentUser.id);
          showToast(`アカウント「${acc.name}」を削除しました`, "success");
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "アカウントの削除に失敗しました。"), "error");
        }
      },
    });
  };

  const handleDeleteProject = (proj: ProjectItem) => {
    if (!currentUser) return;
    setConfirmDialog({
      title: "案件・アサイン情報の削除",
      description: `現場・案件「${proj.name}」と紐づくアサイン情報をすべて削除しますか？※すでに業務経歴書へ取り込み済みの履歴は維持されます。`,
      confirmLabel: "削除する",
      onConfirm: async () => {
        try {
          await deleteProjectApi(proj.id, currentUser.id);
          showToast(`案件「${proj.name}」を削除しました`, "success");
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "削除に失敗しました。"), "error");
        }
      },
    });
  };

  const handleDeleteAssignment = (assign: ProjectAssignmentItem) => {
    if (!currentUser) return;
    setConfirmDialog({
      title: "アサインの解除",
      description: `${assign.user_name} さんの「${assign.project_name}」アサインを解除しますか？`,
      confirmLabel: "解除する",
      onConfirm: async () => {
        try {
          await deleteProjectAssignmentApi(assign.id, currentUser.id);
          showToast(`${assign.user_name} さんのアサインを削除しました`, "success");
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "アサイン削除に失敗しました。"), "error");
        }
      },
    });
  };

  const startEditSelf = (a: ProjectAssignmentItem) => {
    setEditingSelfId(a.id);
    setSelfMemo(a.work_memo || "");
    setSelfPhases(a.phases || []);
  };

  const cancelEditSelf = () => {
    setEditingSelfId(null);
  };

  const toggleSelfPhase = (phase: string) => {
    setSelfPhases((prev) =>
      prev.includes(phase) ? prev.filter((x) => x !== phase) : [...prev, phase]
    );
  };

  const handleSaveSelfNote = async (assignmentId: number) => {
    if (!currentUser) return;
    setSavingSelf(true);
    try {
      await updateMyAssignmentNoteApi(
        assignmentId,
        { work_memo: selfMemo, phases: selfPhases },
        currentUser.id
      );
      setEditingSelfId(null);
      showToast("業務メモ・担当フェーズを保存しました", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "保存に失敗しました。"), "error");
    } finally {
      setSavingSelf(false);
    }
  };

  const handleImportToCareer = async (assign: ProjectAssignmentItem) => {
    if (!currentUser) return;
    setImportingId(assign.id);
    try {
      await importAssignmentToCareerSheetApi(currentUser.id, assign.id, currentUser.id);
      showToast(`「${assign.project_name}」を業務経歴書へ取り込みました（顧客実名は除外済み）`, "success");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "業務経歴書への取り込みに失敗しました。"), "error");
    } finally {
      setImportingId(null);
    }
  };

  return {
    currentUser,
    isAuthenticated,
    isAuthLoading,
    isManagerRole,
    dashboard,
    allAccounts,
    myProjects,
    skills,
    users,
    loading,
    error,
    loadData,
    activeTab,
    setActiveTab,
    keyword,
    setKeyword,
    filterAccountImportance,
    setFilterAccountImportance,
    filterAccountId,
    setFilterAccountId,
    filterImportance,
    setFilterImportance,
    filterStatus,
    setFilterStatus,
    filterContractType,
    setFilterContractType,
    filterSkillId,
    setFilterSkillId,
    memberFilterAvail,
    setMemberFilterAvail,
    filteredMemberUtilizations,
    expandedAccounts,
    setExpandedAccounts,
    toggleAccountExpanded,
    expandAllAccounts,
    collapseAllAccounts,
    clearProjectFilters,
    jumpFromKpi,
    expandedProjects,
    toggleProjectExpanded,
    accountModalOpen,
    setAccountModalOpen,
    editingAccount,
    openNewAccountModal,
    openEditAccountModal,
    projectModalOpen,
    setProjectModalOpen,
    editingProject,
    defaultAccountIdForProject,
    setDefaultAccountIdForProject,
    openNewProjectModal,
    openEditProjectModal,
    assignmentModalOpen,
    setAssignmentModalOpen,
    assignmentProject,
    editingAssignment,
    assignmentMemberUtilizations,
    openNewAssignmentModal,
    openEditAssignmentModal,
    closeAssignmentModal,
    matchingModalOpen,
    matchingProject,
    openMatchingModal,
    closeMatchingModal,
    openAssignmentFromMatching,
    handleDeleteAccount,
    handleDeleteProject,
    handleDeleteAssignment,
    editingSelfId,
    selfMemo,
    setSelfMemo,
    selfPhases,
    savingSelf,
    importingId,
    startEditSelf,
    cancelEditSelf,
    toggleSelfPhase,
    handleSaveSelfNote,
    handleImportToCareer,
    confirmDialog,
    setConfirmDialog,
    confirmLoading,
    executeConfirmDialog,
  };
}
