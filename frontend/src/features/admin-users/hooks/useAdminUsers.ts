"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { useDebounce } from "@/hooks/useDebounce";
import { isAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchAdminUsers,
  createAdminUser,
  updateAdminUser,
  deactivateAdminUser,
  reactivateAdminUser,
  resetAdminUserPassword,
  fetchDepartments,
  fetchJobTypes,
  type AdminUserItem,
  type AdminUsersResponse,
  type JobType,
} from "@/lib/api";
import type {
  AdminUserFilters,
  DeactivateDialogState,
  PasswordResultState,
  ResetPasswordModalState,
  UserFormState,
} from "../types";

const INITIAL_FORM_STATE: UserFormState = {
  open: false,
  mode: "create",
  name: "",
  name_kana: "",
  email: "",
  role: "general",
  department: "",
  is_mentor: false,
  target_job_type_id: "",
  teams_id: "",
  initial_password: "",
};

export function useAdminUsers() {
  const { currentUser, refreshUsers } = useCurrentUser();
  const { showToast } = useToast();
  const authorized = isAdmin(currentUser);

  const [filters, setFilters] = useState<AdminUserFilters>({
    keyword: "",
    role: "",
    department: "",
    includeInactive: true,
  });
  const [quickFilter, setQuickFilter] = useState<
    "all" | "incomplete_onboarding" | "no_department"
  >("all");
  const debouncedKeyword = useDebounce(filters.keyword, 250);

  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [departments, setDepartments] = useState<string[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [userForm, setUserForm] = useState<UserFormState>(INITIAL_FORM_STATE);
  const [savingUser, setSavingUser] = useState(false);

  const [resetModal, setResetModal] = useState<ResetPasswordModalState>({
    open: false,
    user: null,
    mode: "auto",
    manualPassword: "",
  });
  const [resettingPassword, setResettingPassword] = useState(false);

  const [passwordResult, setPasswordResult] = useState<PasswordResultState>({
    open: false,
    title: "",
    userName: "",
    email: "",
    password: "",
  });

  const [deactivateDialog, setDeactivateDialog] = useState<DeactivateDialogState>({
    open: false,
    user: null,
    endActiveAssignments: true,
  });
  const [deactivating, setDeactivating] = useState(false);

  const [reactivateTarget, setReactivateTarget] = useState<AdminUserItem | null>(null);
  const [reactivating, setReactivating] = useState(false);

  const loadMetadata = useCallback(async () => {
    if (!authorized) return;
    try {
      const [depts, jts] = await Promise.all([
        fetchDepartments().catch(() => [] as string[]),
        fetchJobTypes().catch(() => [] as JobType[]),
      ]);
      setDepartments(depts);
      setJobTypes(jts);
    } catch {
      // メタデータ取得失敗は致命的ではないためサイレントフォールバック
    }
  }, [authorized]);

  const loadUsers = useCallback(async () => {
    if (!currentUser || !authorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({
        keyword: debouncedKeyword || undefined,
        role: filters.role || undefined,
        department: filters.department || undefined,
        include_inactive: filters.includeInactive,
      });
      setData(res);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "社員一覧の読み込みに失敗しました。");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [
    currentUser,
    authorized,
    debouncedKeyword,
    filters.role,
    filters.department,
    filters.includeInactive,
    showToast,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !authorized) return;

    Promise.all([
      fetchDepartments().catch(() => [] as string[]),
      fetchJobTypes().catch(() => [] as JobType[]),
    ]).then(([depts, jts]) => {
      if (!cancelled) {
        setDepartments(depts);
        setJobTypes(jts);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentUser, authorized]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !authorized) return;

    fetchAdminUsers({
      keyword: debouncedKeyword || undefined,
      role: filters.role || undefined,
      department: filters.department || undefined,
      include_inactive: filters.includeInactive,
    })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = getErrorMessage(err, "社員一覧の読み込みに失敗しました。");
          setError(msg);
          showToast(msg, "error");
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
  }, [
    currentUser,
    authorized,
    debouncedKeyword,
    filters.role,
    filters.department,
    filters.includeInactive,
    showToast,
  ]);

  const mergedDepartments = useMemo(() => {
    const set = new Set<string>(departments);
    for (const u of data?.users ?? []) {
      if (u.department && u.department.trim()) {
        set.add(u.department.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ja"));
  }, [departments, data?.users]);

  const { incompleteOnboardingCount, noDepartmentCount } = useMemo(() => {
    const activeUsers = (data?.users ?? []).filter((u) => u.is_active);
    let incomplete = 0;
    let noDept = 0;
    for (const u of activeUsers) {
      if (!u.onboarding_status || u.onboarding_status !== "completed") {
        incomplete += 1;
      }
      if (!u.department || !u.department.trim()) {
        noDept += 1;
      }
    }
    return {
      incompleteOnboardingCount: incomplete,
      noDepartmentCount: noDept,
    };
  }, [data?.users]);

  const filteredUsers = useMemo(() => {
    const users = data?.users ?? [];
    if (quickFilter === "incomplete_onboarding") {
      return users.filter(
        (u) =>
          u.is_active &&
          (!u.onboarding_status || u.onboarding_status !== "completed")
      );
    }
    if (quickFilter === "no_department") {
      return users.filter(
        (u) => u.is_active && (!u.department || !u.department.trim())
      );
    }
    return users;
  }, [data?.users, quickFilter]);

  const openCreateModal = () => {
    setUserForm({ ...INITIAL_FORM_STATE, open: true, mode: "create" });
  };

  const openEditModal = (user: AdminUserItem) => {
    setUserForm({
      open: true,
      mode: "edit",
      userId: user.id,
      name: user.name,
      name_kana: user.name_kana || "",
      email: user.email,
      role: user.role,
      department: user.department || "",
      is_mentor: user.is_mentor,
      target_job_type_id: user.target_job_type_id ? String(user.target_job_type_id) : "",
      teams_id: user.teams_id || "",
      initial_password: "",
    });
  };

  const closeUserForm = () => {
    if (savingUser) return;
    setUserForm((prev) => ({ ...prev, open: false }));
  };

  const submitUserForm = async () => {
    const trimmedName = userForm.name.trim();
    const trimmedEmail = userForm.email.trim();
    if (!trimmedName) {
      showToast("氏名を入力してください。", "error");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      showToast("有効なメールアドレスを入力してください。", "error");
      return;
    }
    if (
      userForm.mode === "create" &&
      userForm.initial_password &&
      userForm.initial_password.length < 8
    ) {
      showToast("初期パスワードを指定する場合は8文字以上で入力してください。", "error");
      return;
    }

    setSavingUser(true);
    try {
      const targetJobTypeId = userForm.target_job_type_id
        ? Number(userForm.target_job_type_id)
        : null;
      const trimmedNameKana = userForm.name_kana.trim() || null;
      const trimmedDept = userForm.department.trim() || null;
      const trimmedTeams = userForm.teams_id.trim() || null;

      if (userForm.mode === "create") {
        const res = await createAdminUser({
          name: trimmedName,
          name_kana: trimmedNameKana,
          email: trimmedEmail,
          role: userForm.role,
          department: trimmedDept,
          is_mentor: userForm.is_mentor,
          target_job_type_id: targetJobTypeId,
          teams_id: trimmedTeams,
          initial_password: userForm.initial_password.trim() || null,
        });
        setUserForm((prev) => ({ ...prev, open: false }));
        showToast(`社員「${res.user.name}」を登録しました。`, "success");
        if (res.generated_password) {
          setPasswordResult({
            open: true,
            title: "新規社員登録完了（初期パスワード発行）",
            userName: res.user.name,
            email: res.user.email,
            password: res.generated_password,
          });
        }
      } else if (userForm.userId) {
        const updated = await updateAdminUser(userForm.userId, {
          name: trimmedName,
          name_kana: trimmedNameKana,
          email: trimmedEmail,
          role: userForm.role,
          department: trimmedDept,
          is_mentor: userForm.is_mentor,
          target_job_type_id: targetJobTypeId,
          teams_id: trimmedTeams,
        });
        setUserForm((prev) => ({ ...prev, open: false }));
        showToast(`「${updated.name}」のアカウント情報を更新しました。`, "success");
      }

      await Promise.all([loadUsers(), loadMetadata(), refreshUsers()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "社員情報の保存に失敗しました。"), "error");
    } finally {
      setSavingUser(false);
    }
  };

  const openResetPasswordModal = (user: AdminUserItem) => {
    setResetModal({
      open: true,
      user,
      mode: "auto",
      manualPassword: "",
    });
  };

  const submitResetPassword = async () => {
    if (!resetModal.user) return;
    if (resetModal.mode === "manual" && resetModal.manualPassword.length < 8) {
      showToast("新しいパスワードは8文字以上で入力してください。", "error");
      return;
    }

    setResettingPassword(true);
    try {
      const targetUser = resetModal.user;
      const res = await resetAdminUserPassword(targetUser.id, {
        new_password:
          resetModal.mode === "manual" ? resetModal.manualPassword : null,
      });
      setResetModal((prev) => ({ ...prev, open: false, manualPassword: "" }));
      showToast(`「${targetUser.name}」の一時パスワードを再発行しました。`, "success");
      setPasswordResult({
        open: true,
        title: "一時パスワード再発行完了",
        userName: targetUser.name,
        email: targetUser.email,
        password: res.generated_password,
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "パスワードの再発行に失敗しました。"), "error");
    } finally {
      setResettingPassword(false);
    }
  };

  const openDeactivateDialog = (user: AdminUserItem) => {
    setDeactivateDialog({
      open: true,
      user,
      endActiveAssignments: true,
    });
  };

  const confirmDeactivate = async () => {
    if (!deactivateDialog.user) return;
    setDeactivating(true);
    try {
      const target = deactivateDialog.user;
      const res = await deactivateAdminUser(target.id, {
        end_active_assignments: deactivateDialog.endActiveAssignments,
      });
      setDeactivateDialog({ open: false, user: null, endActiveAssignments: true });
      showToast(
        res.message || `「${target.name}」のアカウントを無効化しました。`,
        "success"
      );
      await Promise.all([loadUsers(), refreshUsers()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "アカウントの無効化に失敗しました。"), "error");
    } finally {
      setDeactivating(false);
    }
  };

  const confirmReactivate = async () => {
    if (!reactivateTarget) return;
    setReactivating(true);
    try {
      const target = reactivateTarget;
      const updated = await reactivateAdminUser(target.id);
      setReactivateTarget(null);
      showToast(`「${updated.name}」のアカウントを再有効化しました。`, "success");
      await Promise.all([loadUsers(), refreshUsers()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "アカウントの再有効化に失敗しました。"), "error");
    } finally {
      setReactivating(false);
    }
  };

  const resetFilters = () => {
    setFilters({
      keyword: "",
      role: "",
      department: "",
      includeInactive: true,
    });
    setQuickFilter("all");
  };

  return {
    currentUser,
    filters,
    setFilters,
    resetFilters,
    quickFilter,
    setQuickFilter,
    incompleteOnboardingCount,
    noDepartmentCount,
    filteredUsers,
    data,
    departments: mergedDepartments,
    jobTypes,
    loading,
    error,
    loadUsers,
    userForm,
    setUserForm,
    savingUser,
    openCreateModal,
    openEditModal,
    closeUserForm,
    submitUserForm,
    resetModal,
    setResetModal,
    resettingPassword,
    openResetPasswordModal,
    submitResetPassword,
    passwordResult,
    setPasswordResult,
    deactivateDialog,
    setDeactivateDialog,
    deactivating,
    openDeactivateDialog,
    confirmDeactivate,
    reactivateTarget,
    setReactivateTarget,
    reactivating,
    confirmReactivate,
  };
}
