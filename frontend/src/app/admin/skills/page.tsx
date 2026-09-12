"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/context/UserContext";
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
  SkillCategory,
  Skill,
  SkillItem,
  SkillThreshold,
  JobType,
  JobTypeSkill,
} from "@/lib/api";
import {
  Layers,
  Award,
  Plus,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  Save,
  CheckCircle2,
  Sliders,
  Sparkles,
  Info,
  FolderPlus,
  Briefcase,
  AlertCircle,
  X,
  Target,
  BarChart3,
  RefreshCw,
} from "lucide-react";

export default function AdminSkillsCMSPage() {
  const { currentUser } = useCurrentUser();

  // 権限チェック: admin または manager
  const isAuthorized = currentUser?.role === "admin" || currentUser?.role === "manager";

  // タブ状態
  const [activeTab, setActiveTab] = useState<"skills" | "job-types">("skills");

  // データ状態
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [loading, setLoading] = useState(true);

  // 選択・アコーディオン状態
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<number[]>([]);
  const [selectedJobTypeId, setSelectedJobTypeId] = useState<number | null>(null);

  // トースト通知
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // モーダル状態
  const [categoryModal, setCategoryModal] = useState<{
    isOpen: boolean;
    mode: "create" | "edit";
    id?: number;
    name: string;
    sort_order: number;
  }>({ isOpen: false, mode: "create", name: "", sort_order: 0 });

  const [skillModal, setSkillModal] = useState<{
    isOpen: boolean;
    mode: "create" | "edit";
    id?: number;
    categoryId: number;
    name: string;
    description: string;
  }>({ isOpen: false, mode: "create", categoryId: 0, name: "", description: "" });

  const [thresholdModal, setThresholdModal] = useState<{
    isOpen: boolean;
    skill: Skill | null;
    thresholds: { level: number; min_point: number; max_point: number }[];
  }>({ isOpen: false, skill: null, thresholds: [] });

  const [jobTypeModal, setJobTypeModal] = useState<{
    isOpen: boolean;
    mode: "create" | "edit";
    id?: number;
    name: string;
    description: string;
  }>({ isOpen: false, mode: "create", name: "", description: "" });

  // インライン新規チェック項目入力用
  const [newItemsInput, setNewItemsInput] = useState<{ [skillId: number]: { title: string; point: number } }>({});

  // 項目インライン編集用
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editingItemData, setEditingItemData] = useState<{ title: string; point: number }>({ title: "", point: 1 });

  // 職種ベンチマーク編集用バッファ: { [skillId: number]: target_level }
  const [benchmarkBuffer, setBenchmarkBuffer] = useState<{ [skillId: number]: number }>({});
  const [isBenchmarkDirty, setIsBenchmarkDirty] = useState(false);

  // データロード
  const loadData = async () => {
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
      setCategories(catData);
      setJobTypes(jtData);
      // 初回は全カテゴリ展開
      if (expandedCategoryIds.length === 0) {
        setExpandedCategoryIds(catData.map((c) => c.id));
      }
      // 職種が未選択なら先頭を選択
      if (selectedJobTypeId === null && jtData.length > 0) {
        setSelectedJobTypeId(jtData[0].id);
        initBenchmarkBuffer(jtData[0]);
      } else if (selectedJobTypeId !== null) {
        const found = jtData.find((j) => j.id === selectedJobTypeId);
        if (found) initBenchmarkBuffer(found);
      }
    } catch (err: any) {
      console.error(err);
      showToast(err.message || "データの取得に失敗しました", "error");
    } finally {
      setLoading(false);
    }
  };

  const initBenchmarkBuffer = (jt: JobType) => {
    const buf: { [skillId: number]: number } = {};
    for (const bm of jt.benchmarks) {
      buf[bm.skill_id] = bm.target_level;
    }
    setBenchmarkBuffer(buf);
    setIsBenchmarkDirty(false);
  };

  useEffect(() => {
    if (currentUser) {
      loadData();
    }
  }, [currentUser]);

  // カテゴリアコーディオン
  const toggleCategory = (id: number) => {
    setExpandedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // 全スキルフラットリスト
  const allSkills: Skill[] = categories.flatMap((c) => c.skills);

  // 職種選択切り替え
  const handleSelectJobType = (jt: JobType) => {
    if (isBenchmarkDirty) {
      if (!confirm("未保存の変更があります。破棄して別の職種を表示しますか？")) {
        return;
      }
    }
    setSelectedJobTypeId(jt.id);
    initBenchmarkBuffer(jt);
  };

  // 職種目標レベル変更
  const handleBenchmarkChange = (skillId: number, targetLevel: number) => {
    setBenchmarkBuffer((prev) => ({
      ...prev,
      [skillId]: targetLevel,
    }));
    setIsBenchmarkDirty(true);
  };

  // 職種ベンチマーク一括保存
  const handleSaveBenchmarks = async () => {
    if (!selectedJobTypeId) return;
    try {
      const payload = Object.entries(benchmarkBuffer).map(([skId, lvl]) => ({
        skill_id: Number(skId),
        target_level: lvl,
      }));
      await upsertJobTypeBenchmarks(selectedJobTypeId, payload, currentUser?.id);
      showToast("目標スキルベンチマークを保存しました！");
      setIsBenchmarkDirty(false);
      // 再ロード
      const jtData = await fetchJobTypes();
      setJobTypes(jtData);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || "目標値の保存に失敗しました", "error");
    }
  };

  // --- カテゴリ CRUD ---
  const handleSaveCategory = async () => {
    if (!categoryModal.name.trim()) {
      alert("カテゴリ名を入力してください");
      return;
    }
    try {
      if (categoryModal.mode === "create") {
        await createSkillCategory(
          { name: categoryModal.name, sort_order: Number(categoryModal.sort_order) },
          currentUser?.id
        );
        showToast(`カテゴリ「${categoryModal.name}」を作成しました`);
      } else if (categoryModal.id) {
        await updateSkillCategory(
          categoryModal.id,
          { name: categoryModal.name, sort_order: Number(categoryModal.sort_order) },
          currentUser?.id
        );
        showToast(`カテゴリを更新しました`);
      }
      setCategoryModal({ ...categoryModal, isOpen: false });
      loadData();
    } catch (err: any) {
      showToast(err.message || "カテゴリの保存に失敗しました", "error");
    }
  };

  const handleDeleteCategory = async (cat: SkillCategory) => {
    if (cat.skills.length > 0) {
      if (!confirm(`カテゴリ「${cat.name}」には${cat.skills.length}個のスキルが属しています。本当に削除しますか？`)) {
        return;
      }
    } else {
      if (!confirm(`カテゴリ「${cat.name}」を削除しますか？`)) return;
    }
    try {
      await deleteSkillCategory(cat.id, currentUser?.id);
      showToast(`カテゴリ「${cat.name}」を削除しました`);
      loadData();
    } catch (err: any) {
      showToast(err.message || "カテゴリの削除に失敗しました", "error");
    }
  };

  // --- スキル CRUD ---
  const handleSaveSkill = async () => {
    if (!skillModal.name.trim()) {
      alert("スキル名を入力してください");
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
        showToast(`スキル「${skillModal.name}」を作成しました（初期閾値1〜5を生成）`);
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
        showToast(`スキルを更新しました`);
      }
      setSkillModal({ ...skillModal, isOpen: false });
      loadData();
    } catch (err: any) {
      showToast(err.message || "スキルの保存に失敗しました", "error");
    }
  };

  const handleDeleteSkill = async (sk: Skill) => {
    if (!confirm(`スキル「${sk.name}」を削除しますか？
※関連するチェック項目・閾値も削除されます。`)) return;
    try {
      await deleteSkill(sk.id, currentUser?.id);
      showToast(`スキル「${sk.name}」を削除しました`);
      loadData();
    } catch (err: any) {
      showToast(err.message || "スキルの削除に失敗しました", "error");
    }
  };

  // --- チェック項目 CRUD ---
  const handleCreateItem = async (skillId: number) => {
    const input = newItemsInput[skillId] || { title: "", point: 1 };
    if (!input.title.trim()) {
      alert("チェック項目のタイトルを入力してください");
      return;
    }
    try {
      await createSkillItem(
        skillId,
        { title: input.title.trim(), point: Number(input.point) || 1 },
        currentUser?.id
      );
      showToast("チェック項目を追加しました");
      setNewItemsInput((prev) => ({ ...prev, [skillId]: { title: "", point: 1 } }));
      loadData();
    } catch (err: any) {
      showToast(err.message || "項目の追加に失敗しました", "error");
    }
  };

  const handleUpdateItem = async (itemId: number) => {
    if (!editingItemData.title.trim()) {
      alert("項目名を入力してください");
      return;
    }
    try {
      await updateSkillItem(
        itemId,
        { title: editingItemData.title.trim(), point: Number(editingItemData.point) || 1 },
        currentUser?.id
      );
      showToast("チェック項目を更新しました");
      setEditingItemId(null);
      loadData();
    } catch (err: any) {
      showToast(err.message || "項目の更新に失敗しました", "error");
    }
  };

  const handleDeleteItem = async (itemId: number, title: string) => {
    if (!confirm(`項目「${title}」を削除しますか？`)) return;
    try {
      await deleteSkillItem(itemId, currentUser?.id);
      showToast("チェック項目を削除しました");
      loadData();
    } catch (err: any) {
      showToast(err.message || "項目の削除に失敗しました", "error");
    }
  };

  // --- 閾値設定モーダル ---
  const handleOpenThresholdModal = (sk: Skill) => {
    // 1〜5が揃っていない場合は補完
    const thMap: { [lvl: number]: { min_point: number; max_point: number } } = {};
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
      await upsertSkillThresholds(thresholdModal.skill.id, thresholdModal.thresholds, currentUser?.id);
      showToast(`スキル「${thresholdModal.skill.name}」の判定閾値を更新しました`);
      setThresholdModal({ isOpen: false, skill: null, thresholds: [] });
      loadData();
    } catch (err: any) {
      showToast(err.message || "閾値の保存に失敗しました", "error");
    }
  };

  // --- 職種 CRUD ---
  const handleSaveJobType = async () => {
    if (!jobTypeModal.name.trim()) {
      alert("職種名を入力してください");
      return;
    }
    try {
      if (jobTypeModal.mode === "create") {
        await createJobType(
          { name: jobTypeModal.name, description: jobTypeModal.description || undefined },
          currentUser?.id
        );
        showToast(`職種「${jobTypeModal.name}」を作成しました`);
      } else if (jobTypeModal.id) {
        await updateJobType(
          jobTypeModal.id,
          { name: jobTypeModal.name, description: jobTypeModal.description || undefined },
          currentUser?.id
        );
        showToast(`職種「${jobTypeModal.name}」を更新しました`);
      }
      setJobTypeModal({ ...jobTypeModal, isOpen: false });
      loadData();
    } catch (err: any) {
      showToast(err.message || "職種の保存に失敗しました", "error");
    }
  };

  const handleDeleteJobType = async (jt: JobType) => {
    if (!confirm(`職種「${jt.name}」を削除しますか？
※職種目標ベンチマークデータも削除されます。`)) return;
    try {
      await deleteJobType(jt.id, currentUser?.id);
      showToast(`職種「${jt.name}」を削除しました`);
      if (selectedJobTypeId === jt.id) {
        setSelectedJobTypeId(null);
      }
      loadData();
    } catch (err: any) {
      showToast(err.message || "職種の削除に失敗しました", "error");
    }
  };

  // 403 権限ガード表示
  if (!loading && !isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4 text-center">
        <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-rose-200">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">アクセス権限がありません</h1>
        <p className="text-slate-600 mb-6 max-w-md mx-auto text-sm leading-relaxed">
          スキル項目・配点・判定閾値および職種ベンチマークの管理（CMS）は、管理者（admin）または管理職（manager）のみが利用可能です。
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg text-sm hover:bg-indigo-700 transition"
        >
          マイダッシュボードへ戻る
        </Link>
      </div>
    );
  }

  const selectedJobType = jobTypes.find((j) => j.id === selectedJobTypeId);

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* トースト通知 */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium transition-all transform animate-in fade-in slide-in-from-bottom-5 ${
            toastType === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {toastType === "success" ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ヘッダー */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">スキル体系 & 職種要件 マスタ管理 (CMS)</h1>
              <p className="text-sm text-slate-500 mt-0.5">
                自社の人材要件に合わせて、スキル項目・配点・レベル判定閾値および職種目標ベンチマークを直感的に設定します。
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition"
            title="再読み込み"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>更新</span>
          </button>
        </div>
      </div>

      {/* 2大タブ切り替え */}
      <div className="flex border-b border-slate-200 space-x-8">
        <button
          onClick={() => setActiveTab("skills")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
            activeTab === "skills"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>スキル項目・マスタ管理 ({categories.reduce((acc, c) => acc + c.skills.length, 0)} スキル)</span>
        </button>

        <button
          onClick={() => setActiveTab("job-types")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
            activeTab === "job-types"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>職種・ベンチマーク要件管理 ({jobTypes.length} 職種)</span>
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-indigo-500 border-t-transparent"></div>
          <p className="mt-3 text-sm text-slate-500">マスタデータを読み込んでいます...</p>
        </div>
      ) : activeTab === "skills" ? (
        /* ========================================================
           タブ 1: スキル項目・マスタ管理 (Skills & Categories)
           ======================================================== */
        <div className="space-y-6">
          {/* アクションバー */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Info className="w-4 h-4 text-indigo-500 flex-shrink-0" />
              <span>カテゴリ内にスキルを登録し、チェック項目（配点）とレベル1〜5の判定閾値を管理できます。</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setCategoryModal({
                    isOpen: true,
                    mode: "create",
                    name: "",
                    sort_order: categories.length + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 shadow-sm transition"
              >
                <FolderPlus className="w-4 h-4 text-slate-500" />
                <span>カテゴリ追加</span>
              </button>
              {categories.length > 0 && (
                <button
                  onClick={() =>
                    setSkillModal({
                      isOpen: true,
                      mode: "create",
                      categoryId: categories[0].id,
                      name: "",
                      description: "",
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>スキル新規作成</span>
                </button>
              )}
            </div>
          </div>

          {/* カテゴリ一覧アコーディオン */}
          {categories.length === 0 ? (
            <div className="bg-white dark:bg-[#121824] rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center">
              <FolderPlus className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <p className="text-base font-semibold text-slate-700">登録されているカテゴリがありません</p>
              <p className="text-sm text-slate-500 mt-1">「カテゴリ追加」ボタンから最初のスキルカテゴリを作成してください。</p>
            </div>
          ) : (
            <div className="space-y-5">
              {categories.map((cat) => {
                const isExpanded = expandedCategoryIds.includes(cat.id);
                return (
                  <div
                    key={cat.id}
                    className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition"
                  >
                    {/* カテゴリヘッダー */}
                    <div className="flex items-center justify-between p-4 bg-slate-50/70 border-b border-slate-200">
                      <div
                        onClick={() => toggleCategory(cat.id)}
                        className="flex items-center gap-3 cursor-pointer select-none flex-1"
                      >
                        <button className="text-slate-500 hover:text-slate-700 transition">
                          {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                        </button>
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 text-xs font-bold">
                          {cat.sort_order}
                        </span>
                        <h2 className="text-base font-bold text-slate-800 dark:text-slate-200">{cat.name}</h2>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-medium">
                          {cat.skills.length} スキル
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            setSkillModal({
                              isOpen: true,
                              mode: "create",
                              categoryId: cat.id,
                              name: "",
                              description: "",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>スキル追加</span>
                        </button>
                        <button
                          onClick={() =>
                            setCategoryModal({
                              isOpen: true,
                              mode: "edit",
                              id: cat.id,
                              name: cat.name,
                              sort_order: cat.sort_order,
                            })
                          }
                          className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition"
                          title="カテゴリ編集"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                          title="カテゴリ削除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* カテゴリ配下のスキル一覧 */}
                    {isExpanded && (
                      <div className="p-4 space-y-4">
                        {cat.skills.length === 0 ? (
                          <div className="py-6 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
                            このカテゴリにはまだスキルが登録されていません。
                          </div>
                        ) : (
                          cat.skills.map((skill) => {
                            const totalPoints = skill.items.reduce((acc, it) => acc + it.point, 0);
                            const newItem = newItemsInput[skill.id] || { title: "", point: 1 };

                            return (
                              <div
                                key={skill.id}
                                className="border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-[#121824] hover:border-slate-300 dark:hover:border-slate-700 transition"
                              >
                                {/* スキル概要ヘッダー */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{skill.name}</h3>
                                      <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium border border-indigo-100">
                                        計 {totalPoints} 点 / {skill.items.length} 項目
                                      </span>
                                    </div>
                                    {skill.description && (
                                      <p className="text-xs text-slate-500 mt-1">{skill.description}</p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      onClick={() => handleOpenThresholdModal(skill)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition"
                                      title="レベル判定閾値を編集"
                                    >
                                      <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>判定閾値 (Lv.1〜5)</span>
                                    </button>
                                    <button
                                      onClick={() =>
                                        setSkillModal({
                                          isOpen: true,
                                          mode: "edit",
                                          id: skill.id,
                                          categoryId: skill.category_id,
                                          name: skill.name,
                                          description: skill.description || "",
                                        })
                                      }
                                      className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition"
                                      title="スキル編集"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteSkill(skill)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                                      title="スキル削除"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* レベル判定閾値の要約バッジ */}
                                <div className="flex flex-wrap items-center gap-2 mb-3 bg-slate-50 px-3 py-2 rounded-md text-xs text-slate-600 border border-slate-100">
                                  <span className="font-semibold text-slate-700">現在のレベル基準:</span>
                                  {skill.thresholds.length === 0 ? (
                                    <span className="text-slate-400">閾値未設定</span>
                                  ) : (
                                    skill.thresholds
                                      .sort((a, b) => a.level - b.level)
                                      .map((th) => (
                                        <span
                                          key={th.id}
                                          className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-mono text-[11px]"
                                        >
                                          Lv.{th.level}: {th.min_point}〜{th.max_point}pt
                                        </span>
                                      ))
                                  )}
                                </div>

                                {/* チェック項目一覧 */}
                                <div className="space-y-1.5">
                                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                                    チェック項目（受講生チェックリスト）
                                  </h4>

                                  {skill.items.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic py-2">
                                      チェック項目がありません。下の入力欄から追加してください。
                                    </p>
                                  ) : (
                                    skill.items.map((it) => (
                                      <div
                                        key={it.id}
                                        className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded hover:bg-slate-50 text-sm border border-transparent hover:border-slate-200 transition"
                                      >
                                        {editingItemId === it.id ? (
                                          // 項目インライン編集
                                          <div className="flex items-center gap-2 flex-1">
                                            <input
                                              type="text"
                                              value={editingItemData.title}
                                              onChange={(e) =>
                                                setEditingItemData({ ...editingItemData, title: e.target.value })
                                              }
                                              className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500"
                                            />
                                            <div className="flex items-center gap-1">
                                              <span className="text-xs text-slate-500">配点:</span>
                                              <input
                                                type="number"
                                                min={1}
                                                max={20}
                                                value={editingItemData.point}
                                                onChange={(e) =>
                                                  setEditingItemData({
                                                    ...editingItemData,
                                                    point: Number(e.target.value) || 1,
                                                  })
                                                }
                                                className="w-14 px-2 py-1 text-xs border border-slate-300 rounded text-center"
                                              />
                                            </div>
                                            <button
                                              onClick={() => handleUpdateItem(it.id)}
                                              className="px-2 py-1 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded transition"
                                            >
                                              保存
                                            </button>
                                            <button
                                              onClick={() => setEditingItemId(null)}
                                              className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-200 rounded transition"
                                            >
                                              取消
                                            </button>
                                          </div>
                                        ) : (
                                          // 項目通常表示
                                          <>
                                            <div className="flex items-center gap-2 flex-1">
                                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                              <span className="text-slate-700 text-xs">{it.title}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                +{it.point} pt
                                              </span>
                                              <button
                                                onClick={() => {
                                                  setEditingItemId(it.id);
                                                  setEditingItemData({ title: it.title, point: it.point });
                                                }}
                                                className="p-1 text-slate-400 hover:text-slate-600 rounded"
                                                title="編集"
                                              >
                                                <Edit2 className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                onClick={() => handleDeleteItem(it.id, it.title)}
                                                className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                                title="削除"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </>
                                        )}
                                      </div>
                                    ))
                                  )}

                                  {/* チェック項目追加インラインフォーム */}
                                  <div className="pt-2 flex items-center gap-2">
                                    <input
                                      type="text"
                                      placeholder="新しいチェック項目を入力（例: 基本構文をマスターしている）"
                                      value={newItem.title}
                                      onChange={(e) =>
                                        setNewItemsInput((prev) => ({
                                          ...prev,
                                          [skill.id]: { ...newItem, title: e.target.value },
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") handleCreateItem(skill.id);
                                      }}
                                      className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder-slate-400"
                                    />
                                    <div className="flex items-center gap-1">
                                      <span className="text-xs text-slate-500">配点:</span>
                                      <select
                                        value={newItem.point}
                                        onChange={(e) =>
                                          setNewItemsInput((prev) => ({
                                            ...prev,
                                            [skill.id]: { ...newItem, point: Number(e.target.value) },
                                          }))
                                        }
                                        className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                      >
                                        {[1, 2, 3, 4, 5, 6, 8, 10].map((pt) => (
                                          <option key={pt} value={pt}>
                                            +{pt} pt
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <button
                                      onClick={() => handleCreateItem(skill.id)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-800 hover:bg-slate-900 rounded-md shadow-xs transition"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>追加</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ========================================================
           タブ 2: 職種・ベンチマーク要件管理 (Job Types & Targets)
           ======================================================== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 左カラム: 職種一覧リスト */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-indigo-600" />
                <span>職種プロファイル一覧</span>
              </h2>
              <button
                onClick={() =>
                  setJobTypeModal({
                    isOpen: true,
                    mode: "create",
                    name: "",
                    description: "",
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新規職種</span>
              </button>
            </div>

            <div className="space-y-2">
              {jobTypes.map((jt) => {
                const isSelected = selectedJobTypeId === jt.id;
                return (
                  <div
                    key={jt.id}
                    onClick={() => handleSelectJobType(jt)}
                    className={`p-4 rounded-xl border cursor-pointer transition ${
                      isSelected
                        ? "bg-indigo-50/70 border-indigo-300 ring-1 ring-indigo-400 shadow-xs"
                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className={`font-bold text-sm ${isSelected ? "text-indigo-900" : "text-slate-900 dark:text-slate-100"}`}>
                          {jt.name}
                        </h3>
                        {jt.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{jt.description}</p>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            目標スキル: {jt.benchmarks.length} 項目
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setJobTypeModal({
                              isOpen: true,
                              mode: "edit",
                              id: jt.id,
                              name: jt.name,
                              description: jt.description || "",
                            });
                          }}
                          className="p-1 text-slate-400 hover:text-slate-600 rounded"
                          title="職種編集"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteJobType(jt);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          title="職種削除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 右カラム: 選択中職種の目標ベンチマーク設定パネル */}
          <div className="lg:col-span-8">
            {selectedJobType ? (
              <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                  <div>
                    <div className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-indigo-600" />
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{selectedJobType.name} の目標要件設定</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      各スキルの目標レベル（1〜5）を設定します。社員のレーダーチャート目標線や充足率にリアルタイム反映されます。
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSaveBenchmarks}
                      disabled={!isBenchmarkDirty}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg shadow-xs transition ${
                        isBenchmarkDirty
                          ? "bg-indigo-600 text-white hover:bg-indigo-700 animate-pulse"
                          : "bg-slate-100 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <Save className="w-4 h-4" />
                      <span>{isBenchmarkDirty ? "変更を保存する" : "保存完了"}</span>
                    </button>
                  </div>
                </div>

                {/* スキル別ベンチマーク設定リスト */}
                <div className="p-5 space-y-6">
                  {categories.map((cat) => (
                    <div key={cat.id} className="space-y-3">
                      <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
                        <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">{cat.name}</h4>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5">
                        {cat.skills.map((skill) => {
                          const currentLevel = benchmarkBuffer[skill.id] || 0;

                          return (
                            <div
                              key={skill.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-100 hover:border-slate-200 bg-slate-50/40 hover:bg-slate-50 transition"
                            >
                              <div className="sm:w-1/3">
                                <span className="font-semibold text-sm text-slate-800">{skill.name}</span>
                                <span className="block text-xs text-slate-400 line-clamp-1">{skill.description}</span>
                              </div>

                              {/* レベル選択ボタン群 (0: 設定なし, 1~5) */}
                              <div className="flex items-center gap-1.5 sm:justify-end flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleBenchmarkChange(skill.id, 0)}
                                  className={`px-2.5 py-1 text-xs font-medium rounded transition ${
                                    currentLevel === 0
                                      ? "bg-slate-300 text-slate-800 font-bold"
                                      : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                                  }`}
                                >
                                  なし
                                </button>
                                {[1, 2, 3, 4, 5].map((lvl) => {
                                  const isSelected = currentLevel === lvl;
                                  return (
                                    <button
                                      key={lvl}
                                      type="button"
                                      onClick={() => handleBenchmarkChange(skill.id, lvl)}
                                      className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
                                        isSelected
                                          ? "bg-indigo-600 text-white shadow-xs"
                                          : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400"
                                      }`}
                                    >
                                      Lv.{lvl}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500 dark:text-slate-400">
                左側の職種一覧から職種を選択してください。
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================
          モーダル群
         ======================================================== */}

      {/* 1. カテゴリ作成/編集モーダル */}
      {categoryModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {categoryModal.mode === "create" ? "新規カテゴリ追加" : "カテゴリ編集"}
              </h3>
              <button
                onClick={() => setCategoryModal({ ...categoryModal, isOpen: false })}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">カテゴリ名 *</label>
                <input
                  type="text"
                  placeholder="例: クラウド & インフラ"
                  value={categoryModal.name}
                  onChange={(e) => setCategoryModal({ ...categoryModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">表示順（並び順）</label>
                <input
                  type="number"
                  value={categoryModal.sort_order}
                  onChange={(e) => setCategoryModal({ ...categoryModal, sort_order: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setCategoryModal({ ...categoryModal, isOpen: false })}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveCategory}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
              >
                保存する
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. スキル作成/編集モーダル */}
      {skillModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {skillModal.mode === "create" ? "新規スキル作成" : "スキル情報編集"}
              </h3>
              <button
                onClick={() => setSkillModal({ ...skillModal, isOpen: false })}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">所属カテゴリ *</label>
                <select
                  value={skillModal.categoryId}
                  onChange={(e) => setSkillModal({ ...skillModal, categoryId: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">スキル名称 *</label>
                <input
                  type="text"
                  placeholder="例: Docker"
                  value={skillModal.name}
                  onChange={(e) => setSkillModal({ ...skillModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">説明・概要</label>
                <textarea
                  rows={3}
                  placeholder="スキルの概要や実務での位置づけを入力してください"
                  value={skillModal.description}
                  onChange={(e) => setSkillModal({ ...skillModal, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setSkillModal({ ...skillModal, isOpen: false })}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveSkill}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
              >
                保存する
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. 判定閾値 (SkillThreshold) 設定モーダル */}
      {thresholdModal.isOpen && thresholdModal.skill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                  「{thresholdModal.skill.name}」レベル判定閾値 (1〜5)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  チェック項目合計得点に応じて到達するレベル境界値（最小点〜最大点）を指定します。
                </p>
              </div>
              <button
                onClick={() => setThresholdModal({ ...thresholdModal, isOpen: false })}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 py-2">
              <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-slate-500 px-2">
                <div className="col-span-3">レベル</div>
                <div className="col-span-4">最小点 (min)</div>
                <div className="col-span-1 text-center">〜</div>
                <div className="col-span-4">最大点 (max)</div>
              </div>

              {thresholdModal.thresholds.map((th, idx) => (
                <div key={th.level} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg">
                  <div className="col-span-3 flex items-center gap-1">
                    <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                      {th.level}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">Lv.{th.level}</span>
                  </div>
                  <div className="col-span-4">
                    <input
                      type="number"
                      value={th.min_point}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const next = [...thresholdModal.thresholds];
                        next[idx].min_point = val;
                        setThresholdModal({ ...thresholdModal, thresholds: next });
                      }}
                      className="w-full px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="col-span-1 text-center text-slate-400 text-xs">〜</div>
                  <div className="col-span-4">
                    <input
                      type="number"
                      value={th.max_point}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const next = [...thresholdModal.thresholds];
                        next[idx].max_point = val;
                        setThresholdModal({ ...thresholdModal, thresholds: next });
                      }}
                      className="w-full px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setThresholdModal({ ...thresholdModal, isOpen: false })}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveThresholds}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
              >
                閾値を保存する
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. 職種作成/編集モーダル */}
      {jobTypeModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {jobTypeModal.mode === "create" ? "新規職種プロファイル作成" : "職種情報編集"}
              </h3>
              <button
                onClick={() => setJobTypeModal({ ...jobTypeModal, isOpen: false })}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">職種名称 *</label>
                <input
                  type="text"
                  placeholder="例: AI/MLエンジニア"
                  value={jobTypeModal.name}
                  onChange={(e) => setJobTypeModal({ ...jobTypeModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">説明・職責</label>
                <textarea
                  rows={3}
                  placeholder="職種における役割や期待される人材像を入力してください"
                  value={jobTypeModal.description}
                  onChange={(e) => setJobTypeModal({ ...jobTypeModal, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setJobTypeModal({ ...jobTypeModal, isOpen: false })}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveJobType}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
              >
                保存する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
