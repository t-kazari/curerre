"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canAccessSkillAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchSkillCategories,
  fetchJobTypes,
  createSkillCategory,
  updateSkillCategory,
  deleteSkillCategory,
  createSkill,
  updateSkill,
  deleteSkill,
  createSkillItem,
  updateSkillItem,
  deleteSkillItem,
  upsertSkillThresholds,
  createJobType,
  updateJobType,
  deleteJobType,
  upsertJobTypeBenchmarks,
  type SkillCategory,
  type Skill,
  type JobType,
} from "@/lib/api";
import type {
  AdminSkillsTab,
  CategoryModalState,
  JobTypeModalState,
  SkillModalState,
  ThresholdModalState,
} from "../types";

export interface AdminSkillsConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: "danger" | "primary";
  onConfirm: () => Promise<void> | void;
}

export function useAdminSkills() {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const isAuthorized = canAccessSkillAdmin(currentUser);

  const [activeTab, setActiveTab] = useState<AdminSkillsTab>("skills");
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [loading, setLoading] = useState(true);

  const [expandedCategoryIds, setExpandedCategoryIds] = useState<number[]>([]);
  const [selectedJobTypeId, setSelectedJobTypeId] = useState<number | null>(null);
  const selectedJobTypeIdRef = useRef<number | null>(null);

  useEffect(() => {
    selectedJobTypeIdRef.current = selectedJobTypeId;
  }, [selectedJobTypeId]);

  const [categoryModal, setCategoryModal] = useState<CategoryModalState>({
    isOpen: false,
    mode: "create",
    name: "",
    sort_order: 0,
  });

  const [skillModal, setSkillModal] = useState<SkillModalState>({
    isOpen: false,
    mode: "create",
    categoryId: 0,
    name: "",
    description: "",
  });

  const [thresholdModal, setThresholdModal] = useState<ThresholdModalState>({
    isOpen: false,
    skill: null,
    thresholds: [],
  });

  const [jobTypeModal, setJobTypeModal] = useState<JobTypeModalState>({
    isOpen: false,
    mode: "create",
    name: "",
    description: "",
  });

  const [newItemsInput, setNewItemsInput] = useState<Record<number, { title: string; point: number }>>({});
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editingItemData, setEditingItemData] = useState<{ title: string; point: number }>({
    title: "",
    point: 1,
  });

  const [benchmarkBuffer, setBenchmarkBuffer] = useState<Record<number, number>>({});
  const [isBenchmarkDirty, setIsBenchmarkDirty] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<AdminSkillsConfirmState | null>(null);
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

  const initBenchmarkBuffer = useCallback((jt: JobType) => {
    const buf: Record<number, number> = {};
    for (const bm of jt.benchmarks) {
      buf[bm.skill_id] = bm.target_level;
    }
    setBenchmarkBuffer(buf);
    setIsBenchmarkDirty(false);
  }, []);

  const applyFetchedData = useCallback(
    (catData: SkillCategory[], jtData: JobType[]) => {
      setCategories(catData);
      setJobTypes(jtData);

      setExpandedCategoryIds((prev) =>
        prev.length === 0 ? catData.map((c) => c.id) : prev
      );

      const currentSelectedId = selectedJobTypeIdRef.current;
      if (currentSelectedId === null && jtData.length > 0) {
        setSelectedJobTypeId(jtData[0].id);
        initBenchmarkBuffer(jtData[0]);
      } else if (currentSelectedId !== null) {
        const found = jtData.find((j) => j.id === currentSelectedId);
        if (found) initBenchmarkBuffer(found);
      }
    },
    [initBenchmarkBuffer]
  );

  const loadData = useCallback(async () => {
    if (!currentUser || !isAuthorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [catData, jtData] = await Promise.all([
        fetchSkillCategories(),
        fetchJobTypes(),
      ]);
      applyFetchedData(catData, jtData);
    } catch (err: unknown) {
      console.error(err);
      showToast(getErrorMessage(err, "データの取得に失敗しました"), "error");
    } finally {
      setLoading(false);
    }
  }, [currentUser, isAuthorized, applyFetchedData, showToast]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !isAuthorized) {
      return;
    }
    Promise.all([fetchSkillCategories(), fetchJobTypes()])
      .then(([catData, jtData]) => {
        if (!cancelled) {
          applyFetchedData(catData, jtData);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          console.error(err);
          showToast(getErrorMessage(err, "データの取得に失敗しました"), "error");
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
  }, [currentUser, isAuthorized, applyFetchedData, showToast]);

  const toggleCategory = (id: number) => {
    setExpandedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectJobType = (jt: JobType) => {
    if (isBenchmarkDirty) {
      setConfirmDialog({
        title: "未保存の変更の破棄",
        description: "未保存の変更があります。破棄して別の職種を表示しますか？",
        confirmLabel: "破棄して切り替える",
        variant: "danger",
        onConfirm: () => {
          setSelectedJobTypeId(jt.id);
          initBenchmarkBuffer(jt);
        },
      });
      return;
    }
    setSelectedJobTypeId(jt.id);
    initBenchmarkBuffer(jt);
  };

  const handleBenchmarkChange = (skillId: number, targetLevel: number) => {
    setBenchmarkBuffer((prev) => ({
      ...prev,
      [skillId]: targetLevel,
    }));
    setIsBenchmarkDirty(true);
  };

  const handleSaveBenchmarks = async () => {
    if (!selectedJobTypeId) return;
    try {
      const payload = Object.entries(benchmarkBuffer).map(([skId, lvl]) => ({
        skill_id: Number(skId),
        target_level: lvl,
      }));
      await upsertJobTypeBenchmarks(selectedJobTypeId, payload, currentUser?.id);
      showToast("目標スキルベンチマークを保存しました！", "success");
      setIsBenchmarkDirty(false);
      const jtData = await fetchJobTypes();
      setJobTypes(jtData);
    } catch (err: unknown) {
      console.error(err);
      showToast(getErrorMessage(err, "目標値の保存に失敗しました"), "error");
    }
  };

  // --- カテゴリ CRUD ---
  const handleSaveCategory = async () => {
    if (!categoryModal.name.trim()) {
      showToast("カテゴリ名を入力してください", "error");
      return;
    }
    try {
      if (categoryModal.mode === "create") {
        await createSkillCategory(
          { name: categoryModal.name, sort_order: Number(categoryModal.sort_order) },
          currentUser?.id
        );
        showToast(`カテゴリ「${categoryModal.name}」を作成しました`, "success");
      } else if (categoryModal.id) {
        await updateSkillCategory(
          categoryModal.id,
          { name: categoryModal.name, sort_order: Number(categoryModal.sort_order) },
          currentUser?.id
        );
        showToast("カテゴリを更新しました", "success");
      }
      setCategoryModal((prev) => ({ ...prev, isOpen: false }));
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "カテゴリの保存に失敗しました"), "error");
    }
  };

  const handleDeleteCategory = (cat: SkillCategory) => {
    const description =
      cat.skills.length > 0
        ? `カテゴリ「${cat.name}」には${cat.skills.length}個のスキルが属しています。本当に削除しますか？`
        : `カテゴリ「${cat.name}」を削除しますか？`;

    setConfirmDialog({
      title: "カテゴリの削除",
      description,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteSkillCategory(cat.id, currentUser?.id);
          showToast(`カテゴリ「${cat.name}」を削除しました`, "success");
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "カテゴリの削除に失敗しました"), "error");
        }
      },
    });
  };

  // --- スキル CRUD ---
  const handleSaveSkill = async () => {
    if (!skillModal.name.trim()) {
      showToast("スキル名を入力してください", "error");
      return;
    }
    try {
      if (skillModal.mode === "create") {
        await createSkill(
          {
            category_id: skillModal.categoryId,
            name: skillModal.name,
            description: skillModal.description || undefined,
          },
          currentUser?.id
        );
        showToast(`スキル「${skillModal.name}」を作成しました（初期閾値1〜5を生成）`, "success");
      } else if (skillModal.id) {
        await updateSkill(
          skillModal.id,
          {
            category_id: skillModal.categoryId,
            name: skillModal.name,
            description: skillModal.description || undefined,
          },
          currentUser?.id
        );
        showToast("スキルを更新しました", "success");
      }
      setSkillModal((prev) => ({ ...prev, isOpen: false }));
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "スキルの保存に失敗しました"), "error");
    }
  };

  const handleDeleteSkill = (sk: Skill) => {
    setConfirmDialog({
      title: "スキルの削除",
      description: `スキル「${sk.name}」を削除しますか？※関連するチェック項目・閾値も削除されます。`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteSkill(sk.id, currentUser?.id);
          showToast(`スキル「${sk.name}」を削除しました`, "success");
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "スキルの削除に失敗しました"), "error");
        }
      },
    });
  };

  // --- チェック項目 CRUD ---
  const handleCreateItem = async (skillId: number) => {
    const input = newItemsInput[skillId] || { title: "", point: 1 };
    if (!input.title.trim()) {
      showToast("チェック項目のタイトルを入力してください", "error");
      return;
    }
    try {
      await createSkillItem(
        skillId,
        { title: input.title.trim(), point: Number(input.point) || 1 },
        currentUser?.id
      );
      showToast("チェック項目を追加しました", "success");
      setNewItemsInput((prev) => ({ ...prev, [skillId]: { title: "", point: 1 } }));
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "項目の追加に失敗しました"), "error");
    }
  };

  const handleUpdateItem = async (itemId: number) => {
    if (!editingItemData.title.trim()) {
      showToast("項目名を入力してください", "error");
      return;
    }
    try {
      await updateSkillItem(
        itemId,
        { title: editingItemData.title.trim(), point: Number(editingItemData.point) || 1 },
        currentUser?.id
      );
      showToast("チェック項目を更新しました", "success");
      setEditingItemId(null);
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "項目の更新に失敗しました"), "error");
    }
  };

  const handleDeleteItem = (itemId: number, title: string) => {
    setConfirmDialog({
      title: "チェック項目の削除",
      description: `項目「${title}」を削除しますか？`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteSkillItem(itemId, currentUser?.id);
          showToast("チェック項目を削除しました", "success");
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "項目の削除に失敗しました"), "error");
        }
      },
    });
  };

  // --- 閾値設定モーダル ---
  const handleOpenThresholdModal = (sk: Skill) => {
    const thMap: Record<number, { min_point: number; max_point: number }> = {};
    for (const t of sk.thresholds) {
      thMap[t.level] = { min_point: t.min_point, max_point: t.max_point };
    }
    const ths = [1, 2, 3, 4, 5].map((lvl) => ({
      level: lvl,
      min_point: thMap[lvl]?.min_point ?? (lvl - 1) * 5,
      max_point: thMap[lvl]?.max_point ?? lvl * 5,
    }));
    setThresholdModal({
      isOpen: true,
      skill: sk,
      thresholds: ths,
    });
  };

  const handleSaveThresholds = async () => {
    if (!thresholdModal.skill) return;
    try {
      await upsertSkillThresholds(
        thresholdModal.skill.id,
        thresholdModal.thresholds,
        currentUser?.id
      );
      showToast(`スキル「${thresholdModal.skill.name}」の判定閾値を更新しました`, "success");
      setThresholdModal({ isOpen: false, skill: null, thresholds: [] });
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "閾値の保存に失敗しました"), "error");
    }
  };

  // --- 職種 CRUD ---
  const handleSaveJobType = async () => {
    if (!jobTypeModal.name.trim()) {
      showToast("職種名を入力してください", "error");
      return;
    }
    try {
      if (jobTypeModal.mode === "create") {
        await createJobType(
          { name: jobTypeModal.name, description: jobTypeModal.description || undefined },
          currentUser?.id
        );
        showToast(`職種「${jobTypeModal.name}」を作成しました`, "success");
      } else if (jobTypeModal.id) {
        await updateJobType(
          jobTypeModal.id,
          { name: jobTypeModal.name, description: jobTypeModal.description || undefined },
          currentUser?.id
        );
        showToast(`職種「${jobTypeModal.name}」を更新しました`, "success");
      }
      setJobTypeModal((prev) => ({ ...prev, isOpen: false }));
      await loadData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "職種の保存に失敗しました"), "error");
    }
  };

  const handleDeleteJobType = (jt: JobType) => {
    setConfirmDialog({
      title: "職種の削除",
      description: `職種「${jt.name}」を削除しますか？※職種目標ベンチマークデータも削除されます。`,
      confirmLabel: "削除する",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteJobType(jt.id, currentUser?.id);
          showToast(`職種「${jt.name}」を削除しました`, "success");
          if (selectedJobTypeId === jt.id) {
            setSelectedJobTypeId(null);
          }
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "職種の削除に失敗しました"), "error");
        }
      },
    });
  };

  const selectedJobType = jobTypes.find((j) => j.id === selectedJobTypeId);

  return {
    activeTab,
    setActiveTab,
    categories,
    jobTypes,
    loading,
    loadData,
    expandedCategoryIds,
    toggleCategory,
    selectedJobTypeId,
    selectedJobType,
    categoryModal,
    setCategoryModal,
    skillModal,
    setSkillModal,
    thresholdModal,
    setThresholdModal,
    jobTypeModal,
    setJobTypeModal,
    newItemsInput,
    setNewItemsInput,
    editingItemId,
    setEditingItemId,
    editingItemData,
    setEditingItemData,
    benchmarkBuffer,
    isBenchmarkDirty,
    handleSelectJobType,
    handleBenchmarkChange,
    handleSaveBenchmarks,
    handleSaveCategory,
    handleDeleteCategory,
    handleSaveSkill,
    handleDeleteSkill,
    handleCreateItem,
    handleUpdateItem,
    handleDeleteItem,
    handleOpenThresholdModal,
    handleSaveThresholds,
    handleSaveJobType,
    handleDeleteJobType,
    confirmDialog,
    setConfirmDialog,
    confirmLoading,
    executeConfirmDialog,
  };
}
