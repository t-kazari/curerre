"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { useUrlQueryState } from "@/hooks/useUrlQueryState";
import { isManagerOrAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchAdminDepartments,
  createAdminDepartment,
  updateAdminDepartment,
  deleteAdminDepartment,
  fetchAdminCertifications,
  createAdminCertification,
  updateAdminCertification,
  deleteAdminCertification,
  fetchAdminTracks,
  createAdminTrack,
  updateAdminTrack,
  deleteAdminTrack,
  updateAdminTrackCourses,
  fetchAdminStudyGroups,
  updateAdminStudyGroup,
  deleteAdminStudyGroup,
  fetchAdminMasterOptions,
  createAdminMasterOption,
  updateAdminMasterOption,
  deleteAdminMasterOption,
  fetchJobTypes,
  fetchSkillCategories,
  fetchCmsDashboard,
  type AdminDepartmentItem,
  type AdminCertificationItem,
  type AdminLearningTrackItem,
  type AdminStudyGroupItem,
  type MasterOptionItem,
  type MasterOptionCategoryKey,
  type JobType,
  type SkillCategory,
  type CourseAdminSummary,
} from "@/lib/api";
import type {
  AdminMastersTab,
  DepartmentModalState,
  CertificationModalState,
  TrackModalState,
  TrackCoursesModalState,
  StudyGroupModalState,
  MasterOptionModalState,
  AdminMastersConfirmState,
} from "../types";

function isValidAdminMastersTab(value: string): value is AdminMastersTab {
  return (
    value === "departments" ||
    value === "certifications" ||
    value === "tracks" ||
    value === "study-groups" ||
    value === "options"
  );
}

export function useAdminMasters() {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();
  const isAuthorized = isManagerOrAdmin(currentUser);

  const [activeTab, setActiveTab] = useUrlQueryState<AdminMastersTab>(
    "tab",
    "departments",
    isValidAdminMastersTab
  );
  const [optionCategory, setOptionCategory] =
    useState<MasterOptionCategoryKey>("project_phase");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [departments, setDepartments] = useState<AdminDepartmentItem[]>([]);
  const [certifications, setCertifications] = useState<AdminCertificationItem[]>([]);
  const [tracks, setTracks] = useState<AdminLearningTrackItem[]>([]);
  const [studyGroups, setStudyGroups] = useState<AdminStudyGroupItem[]>([]);
  const [options, setOptions] = useState<MasterOptionItem[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [skillCategories, setSkillCategories] = useState<SkillCategory[]>([]);
  const [allCourses, setAllCourses] = useState<CourseAdminSummary[]>([]);

  const [departmentModal, setDepartmentModal] = useState<DepartmentModalState>({
    open: false,
    mode: "create",
    name: "",
    originalName: "",
    userCount: 0,
    sort_order: 0,
    is_active: true,
    sync_users: true,
  });

  const [certificationModal, setCertificationModal] =
    useState<CertificationModalState>({
      open: false,
      mode: "create",
      name: "",
      issuer: "",
    });

  const [trackModal, setTrackModal] = useState<TrackModalState>({
    open: false,
    mode: "create",
    title: "",
    description: "",
    icon_name: "code",
    target_job_type_id: "",
    sort_order: 0,
    is_published: true,
  });

  const [trackCoursesModal, setTrackCoursesModal] =
    useState<TrackCoursesModalState>({
      open: false,
      track: null,
      selectedCourseIds: [],
    });

  const [studyGroupModal, setStudyGroupModal] = useState<StudyGroupModalState>({
    open: false,
    group: null,
    name: "",
    description: "",
    category_id: "",
    icon_name: "users",
    is_active: true,
  });

  const [optionModal, setOptionModal] = useState<MasterOptionModalState>({
    open: false,
    mode: "create",
    category_key: "project_phase",
    group_name: "",
    label: "",
    sort_order: 0,
    is_active: true,
  });

  const [confirmDialog, setConfirmDialog] =
    useState<AdminMastersConfirmState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!currentUser || !isAuthorized) return;
    setLoading(true);
    try {
      const [
        deptsData,
        certsData,
        tracksData,
        groupsData,
        optionsData,
        jtData,
        catData,
        cmsData,
      ] = await Promise.all([
        fetchAdminDepartments(),
        fetchAdminCertifications(),
        fetchAdminTracks(),
        fetchAdminStudyGroups(),
        fetchAdminMasterOptions(),
        fetchJobTypes(),
        fetchSkillCategories(),
        fetchCmsDashboard(currentUser.id),
      ]);
      setDepartments(deptsData);
      setCertifications(certsData);
      setTracks(tracksData);
      setStudyGroups(groupsData);
      setOptions(optionsData);
      setJobTypes(jtData);
      setSkillCategories(catData);
      setAllCourses(cmsData.courses);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "マスタデータの取得に失敗しました"), "error");
    } finally {
      setLoading(false);
    }
  }, [currentUser, isAuthorized, showToast]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !isAuthorized) {
      return;
    }
    Promise.all([
      fetchAdminDepartments(),
      fetchAdminCertifications(),
      fetchAdminTracks(),
      fetchAdminStudyGroups(),
      fetchAdminMasterOptions(),
      fetchJobTypes(),
      fetchSkillCategories(),
      fetchCmsDashboard(currentUser.id),
    ])
      .then(
        ([
          deptsData,
          certsData,
          tracksData,
          groupsData,
          optionsData,
          jtData,
          catData,
          cmsData,
        ]) => {
          if (cancelled) return;
          setDepartments(deptsData);
          setCertifications(certsData);
          setTracks(tracksData);
          setStudyGroups(groupsData);
          setOptions(optionsData);
          setJobTypes(jtData);
          setSkillCategories(catData);
          setAllCourses(cmsData.courses);
        }
      )
      .catch((err: unknown) => {
        if (!cancelled) {
          showToast(getErrorMessage(err, "マスタデータの取得に失敗しました"), "error");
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
  }, [currentUser, isAuthorized, showToast]);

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

  // --- 1. 部署マスタ CRUD ---
  const openCreateDepartment = () => {
    setDepartmentModal({
      open: true,
      mode: "create",
      name: "",
      originalName: "",
      userCount: 0,
      sort_order: departments.length + 1,
      is_active: true,
      sync_users: true,
    });
  };

  const openEditDepartment = (dept: AdminDepartmentItem) => {
    setDepartmentModal({
      open: true,
      mode: "edit",
      id: dept.id,
      name: dept.name,
      originalName: dept.name,
      userCount: dept.user_count,
      sort_order: dept.sort_order,
      is_active: dept.is_active,
      sync_users: true,
    });
  };

  const handleSaveDepartment = async () => {
    const trimmed = departmentModal.name.trim();
    if (!trimmed) {
      showToast("部署名を入力してください", "error");
      return;
    }
    setSaving(true);
    try {
      if (departmentModal.mode === "create") {
        await createAdminDepartment({
          name: trimmed,
          sort_order: Number(departmentModal.sort_order) || 0,
          is_active: departmentModal.is_active,
        });
        showToast(`部署「${trimmed}」を追加しました`, "success");
      } else if (departmentModal.id) {
        await updateAdminDepartment(departmentModal.id, {
          name: trimmed,
          sort_order: Number(departmentModal.sort_order) || 0,
          is_active: departmentModal.is_active,
          sync_users: departmentModal.sync_users,
        });
        showToast(`部署「${trimmed}」を更新しました`, "success");
      }
      setDepartmentModal((prev) => ({ ...prev, open: false }));
      const deptsData = await fetchAdminDepartments();
      setDepartments(deptsData);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "部署の保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDepartment = (dept: AdminDepartmentItem) => {
    setConfirmDialog({
      title: "部署の削除",
      description:
        dept.user_count > 0
          ? `部署「${dept.name}」には現在 ${dept.user_count} 名の社員が所属しています。削除を実行するとサーバー側の整合性チェックが行われます。`
          : `部署「${dept.name}」を削除しますか？`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteAdminDepartment(dept.id);
          showToast(`部署「${dept.name}」を削除しました`, "success");
          const deptsData = await fetchAdminDepartments();
          setDepartments(deptsData);
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "部署の削除に失敗しました"), "error");
        }
      },
    });
  };

  // --- 2. 保有資格マスタ CRUD ---
  const openCreateCertification = () => {
    setCertificationModal({
      open: true,
      mode: "create",
      name: "",
      issuer: "",
    });
  };

  const openEditCertification = (cert: AdminCertificationItem) => {
    setCertificationModal({
      open: true,
      mode: "edit",
      id: cert.id,
      name: cert.name,
      issuer: cert.issuer || "",
    });
  };

  const handleSaveCertification = async () => {
    const trimmed = certificationModal.name.trim();
    if (!trimmed) {
      showToast("資格名を入力してください", "error");
      return;
    }
    setSaving(true);
    try {
      const issuerVal = certificationModal.issuer.trim() || null;
      if (certificationModal.mode === "create") {
        await createAdminCertification({ name: trimmed, issuer: issuerVal });
        showToast(`資格「${trimmed}」を追加しました`, "success");
      } else if (certificationModal.id) {
        await updateAdminCertification(certificationModal.id, {
          name: trimmed,
          issuer: issuerVal,
        });
        showToast(`資格「${trimmed}」を更新しました`, "success");
      }
      setCertificationModal((prev) => ({ ...prev, open: false }));
      const certsData = await fetchAdminCertifications();
      setCertifications(certsData);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "保有資格の保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCertification = (cert: AdminCertificationItem) => {
    setConfirmDialog({
      title: "保有資格の削除",
      description:
        cert.holder_count > 0
          ? `資格「${cert.name}」は ${cert.holder_count} 名の社員が登録済みです。削除を実行しますか？`
          : `資格「${cert.name}」を削除しますか？`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteAdminCertification(cert.id);
          showToast(`資格「${cert.name}」を削除しました`, "success");
          const certsData = await fetchAdminCertifications();
          setCertifications(certsData);
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "保有資格の削除に失敗しました"), "error");
        }
      },
    });
  };

  // --- 3. ラーニングトラックマスタ CRUD ---
  const openCreateTrack = () => {
    setTrackModal({
      open: true,
      mode: "create",
      title: "",
      description: "",
      icon_name: "code",
      target_job_type_id: "",
      sort_order: tracks.length + 1,
      is_published: true,
    });
  };

  const openEditTrack = (track: AdminLearningTrackItem) => {
    setTrackModal({
      open: true,
      mode: "edit",
      id: track.id,
      title: track.title,
      description: track.description || "",
      icon_name: track.icon_name || "code",
      target_job_type_id: track.target_job_type_id
        ? String(track.target_job_type_id)
        : "",
      sort_order: track.sort_order,
      is_published: track.is_published,
    });
  };

  const handleSaveTrack = async () => {
    const trimmed = trackModal.title.trim();
    if (!trimmed) {
      showToast("トラック名を入力してください", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: trimmed,
        description: trackModal.description.trim() || null,
        icon_name: trackModal.icon_name || "code",
        target_job_type_id: trackModal.target_job_type_id
          ? Number(trackModal.target_job_type_id)
          : null,
        sort_order: Number(trackModal.sort_order) || 0,
        is_published: trackModal.is_published,
      };
      if (trackModal.mode === "create") {
        await createAdminTrack(payload);
        showToast(`ラーニングトラック「${trimmed}」を作成しました`, "success");
      } else if (trackModal.id) {
        await updateAdminTrack(trackModal.id, payload);
        showToast(`ラーニングトラック「${trimmed}」を更新しました`, "success");
      }
      setTrackModal((prev) => ({ ...prev, open: false }));
      const tracksData = await fetchAdminTracks();
      setTracks(tracksData);
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "ラーニングトラックの保存に失敗しました"),
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrack = (track: AdminLearningTrackItem) => {
    setConfirmDialog({
      title: "ラーニングトラックの削除",
      description:
        track.courses.length > 0
          ? `トラック「${track.title}」には ${track.courses.length} 件のコースが紐づいています。削除を実行しますか？`
          : `ラーニングトラック「${track.title}」を削除しますか？`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteAdminTrack(track.id);
          showToast(`ラーニングトラック「${track.title}」を削除しました`, "success");
          const tracksData = await fetchAdminTracks();
          setTracks(tracksData);
        } catch (err: unknown) {
          showToast(
            getErrorMessage(err, "ラーニングトラックの削除に失敗しました"),
            "error"
          );
        }
      },
    });
  };

  const openTrackCoursesModal = (track: AdminLearningTrackItem) => {
    const orderedIds = [...track.courses]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => c.course_id);
    setTrackCoursesModal({
      open: true,
      track,
      selectedCourseIds: orderedIds,
    });
  };

  const handleSaveTrackCourses = async () => {
    if (!trackCoursesModal.track) return;
    setSaving(true);
    try {
      await updateAdminTrackCourses(
        trackCoursesModal.track.id,
        trackCoursesModal.selectedCourseIds
      );
      showToast(
        `「${trackCoursesModal.track.title}」の配下コース編成を保存しました`,
        "success"
      );
      setTrackCoursesModal({ open: false, track: null, selectedCourseIds: [] });
      const tracksData = await fetchAdminTracks();
      setTracks(tracksData);
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "配下コース編成の保存に失敗しました"),
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  // --- 4. 勉強会グループ管理 CRUD ---
  const openEditStudyGroup = (group: AdminStudyGroupItem) => {
    setStudyGroupModal({
      open: true,
      group,
      name: group.name,
      description: group.description,
      category_id: group.category_id ? String(group.category_id) : "",
      icon_name: group.icon_name || "users",
      is_active: group.is_active,
    });
  };

  const handleSaveStudyGroup = async () => {
    if (!studyGroupModal.group) return;
    const trimmedName = studyGroupModal.name.trim();
    const trimmedDesc = studyGroupModal.description.trim();
    if (!trimmedName) {
      showToast("グループ名を入力してください", "error");
      return;
    }
    if (!trimmedDesc) {
      showToast("説明を入力してください", "error");
      return;
    }
    setSaving(true);
    try {
      await updateAdminStudyGroup(studyGroupModal.group.id, {
        name: trimmedName,
        description: trimmedDesc,
        category_id: studyGroupModal.category_id
          ? Number(studyGroupModal.category_id)
          : null,
        icon_name: studyGroupModal.icon_name || "users",
        is_active: studyGroupModal.is_active,
      });
      showToast(`勉強会グループ「${trimmedName}」を更新しました`, "success");
      setStudyGroupModal((prev) => ({ ...prev, open: false }));
      const groupsData = await fetchAdminStudyGroups();
      setStudyGroups(groupsData);
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "勉強会グループの更新に失敗しました"),
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudyGroup = (group: AdminStudyGroupItem) => {
    setConfirmDialog({
      title: "勉強会グループの削除",
      description:
        group.event_count > 0
          ? `グループ「${group.name}」には ${group.event_count} 件のイベントが紐づいています。削除を実行しますか？`
          : `勉強会グループ「${group.name}」を削除しますか？（メンバー紐づけも削除されます）`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteAdminStudyGroup(group.id);
          showToast(`勉強会グループ「${group.name}」を削除しました`, "success");
          const groupsData = await fetchAdminStudyGroups();
          setStudyGroups(groupsData);
        } catch (err: unknown) {
          showToast(
            getErrorMessage(err, "勉強会グループの削除に失敗しました"),
            "error"
          );
        }
      },
    });
  };

  // --- 5. 汎用選択肢マスタ CRUD ---
  const openCreateOption = (categoryKey: MasterOptionCategoryKey) => {
    const sameCat = options.filter((o) => o.category_key === categoryKey);
    const defaultGroup =
      categoryKey === "project_phase" ? "IT・開発工程" : "";
    setOptionModal({
      open: true,
      mode: "create",
      category_key: categoryKey,
      group_name: defaultGroup,
      label: "",
      sort_order: sameCat.length + 1,
      is_active: true,
    });
  };

  const openEditOption = (opt: MasterOptionItem) => {
    setOptionModal({
      open: true,
      mode: "edit",
      id: opt.id,
      category_key: opt.category_key as MasterOptionCategoryKey,
      group_name: opt.group_name || "",
      label: opt.label,
      sort_order: opt.sort_order,
      is_active: opt.is_active,
    });
  };

  const handleSaveOption = async () => {
    const trimmedLabel = optionModal.label.trim();
    if (!trimmedLabel) {
      showToast("表示ラベルを入力してください", "error");
      return;
    }
    setSaving(true);
    try {
      const groupVal = optionModal.group_name.trim() || null;
      if (optionModal.mode === "create") {
        await createAdminMasterOption({
          category_key: optionModal.category_key,
          group_name: groupVal,
          label: trimmedLabel,
          sort_order: Number(optionModal.sort_order) || 0,
          is_active: optionModal.is_active,
        });
        showToast(`選択肢「${trimmedLabel}」を追加しました`, "success");
      } else if (optionModal.id) {
        await updateAdminMasterOption(optionModal.id, {
          group_name: groupVal,
          label: trimmedLabel,
          sort_order: Number(optionModal.sort_order) || 0,
          is_active: optionModal.is_active,
        });
        showToast(`選択肢「${trimmedLabel}」を更新しました`, "success");
      }
      setOptionModal((prev) => ({ ...prev, open: false }));
      const optionsData = await fetchAdminMasterOptions();
      setOptions(optionsData);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "選択肢の保存に失敗しました"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOption = (opt: MasterOptionItem) => {
    setConfirmDialog({
      title: "選択肢の削除",
      description: `選択肢「${opt.label}」を削除しますか？（既存の入力データに保存された文字列は維持されます）`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteAdminMasterOption(opt.id);
          showToast(`選択肢「${opt.label}」を削除しました`, "success");
          const optionsData = await fetchAdminMasterOptions();
          setOptions(optionsData);
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "選択肢の削除に失敗しました"), "error");
        }
      },
    });
  };

  return {
    activeTab,
    setActiveTab,
    optionCategory,
    setOptionCategory,
    loading,
    saving,
    loadData,
    departments,
    certifications,
    tracks,
    studyGroups,
    options,
    jobTypes,
    skillCategories,
    allCourses,
    departmentModal,
    setDepartmentModal,
    openCreateDepartment,
    openEditDepartment,
    handleSaveDepartment,
    handleDeleteDepartment,
    certificationModal,
    setCertificationModal,
    openCreateCertification,
    openEditCertification,
    handleSaveCertification,
    handleDeleteCertification,
    trackModal,
    setTrackModal,
    openCreateTrack,
    openEditTrack,
    handleSaveTrack,
    handleDeleteTrack,
    trackCoursesModal,
    setTrackCoursesModal,
    openTrackCoursesModal,
    handleSaveTrackCourses,
    studyGroupModal,
    setStudyGroupModal,
    openEditStudyGroup,
    handleSaveStudyGroup,
    handleDeleteStudyGroup,
    optionModal,
    setOptionModal,
    openCreateOption,
    openEditOption,
    handleSaveOption,
    handleDeleteOption,
    confirmDialog,
    setConfirmDialog,
    confirmLoading,
    executeConfirmDialog,
  };
}
