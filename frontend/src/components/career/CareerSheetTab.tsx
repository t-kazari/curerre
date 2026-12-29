"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  ApiError,
  CareerProfileData,
  CareerProjectItem,
  CareerSheetResponse,
  CareerSkillItem,
  CareerSyncAssignmentPreview,
  CareerSyncPreviewResponse,
  CareerSyncStatus,
  exportCareerSheetApi,
  fetchCareerSheetApi,
  fetchCareerSyncPreviewApi,
  importAssignmentToCareerSheetApi,
  saveCareerSheetApi,
  syncCareerAssignmentsApi,
} from "@/lib/api";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import CareerBasicInfoForm from "@/components/career/CareerBasicInfoForm";
import CareerSkillEditor from "@/components/career/CareerSkillEditor";
import ProjectHistoryEditor from "@/components/career/ProjectHistoryEditor";
import CareerSheetPreview from "@/components/career/CareerSheetPreview";
import {
  FileSpreadsheet,
  FileText,
  Save,
  Eye,
  Edit3,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Printer,
  ShieldAlert,
  Lock,
  Briefcase,
  Sparkles,
  RefreshCw,
  Loader2,
  RotateCcw,
  Layers,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { useBeforeUnloadGuard } from "@/hooks/useBeforeUnloadGuard";

interface CareerSheetTabProps {
  targetUserId: number;
  /** 他メンバー閲覧ページ(/career/[userId])のときは true -> デフォルトでプレビュー表示＆マスクON */
  defaultMasked?: boolean;
  defaultMode?: "edit" | "preview";
}

type AutoSaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error";

const SYNC_STATUS_META: Record<
  CareerSyncStatus,
  { label: string; badgeClass: string }
> = {
  new: {
    label: "新規（未取込）",
    badgeClass:
      "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  },
  outdated: {
    label: "差分あり（要更新）",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  synced: {
    label: "同期済み",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
};

const ASSIGNMENT_STATUS_LABELS: Record<string, string> = {
  active: "稼働中",
  planned: "参画予定",
  ended: "終了",
};

const CHANGED_FIELD_LABELS: Record<string, string> = {
  start_ym: "開始年月",
  end_ym: "終了年月",
  industry: "業種・領域",
  project_title: "案件名",
  project_summary: "業務内容",
  environment: "環境・DB",
  languages_tools: "使用技術・ツール",
  role_name: "役割",
  phases: "担当工程",
};

export default function CareerSheetTab({
  targetUserId,
  defaultMasked = false,
  defaultMode = "edit",
}: CareerSheetTabProps) {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [sheet, setSheet] = useState<CareerSheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 編集用ローカルステート
  const [profile, setProfile] = useState<CareerProfileData>({});
  const [careerSkills, setCareerSkills] = useState<CareerSkillItem[]>([]);
  const [projects, setProjects] = useState<CareerProjectItem[]>([]);

  const [isDirty, setIsDirty] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>("idle");
  useBeforeUnloadGuard(
    autoSaveStatus === "unsaved" || autoSaveStatus === "saving"
  );
  const [saveRevision, setSaveRevision] = useState(0);
  const saveRevisionRef = useRef(0);
  const lastAutoAttemptRevRef = useRef(0);
  const isSavingRef = useRef(false);

  const [mode, setMode] = useState<"edit" | "preview">(defaultMode);
  const [masked, setMasked] = useState<boolean>(defaultMasked);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | "pdf" | null>(null);

  // 参画案件と差分同期モーダル用ステート
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncPreview, setSyncPreview] = useState<CareerSyncPreviewResponse | null>(null);
  const [loadingSyncPreview, setLoadingSyncPreview] = useState(false);
  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<number[]>([]);
  const [syncSkills, setSyncSkills] = useState(true);
  const [importingAssignmentId, setImportingAssignmentId] = useState<number | null>(null);
  const [isBulkSyncing, setIsBulkSyncing] = useState(false);

  type PendingConfirmAction =
    | { type: "import"; item: CareerSyncAssignmentPreview }
    | { type: "bulkSync"; assignmentIds: number[] | null; syncSkillsFlag: boolean }
    | { type: "export"; format: "xlsx" | "pdf" }
    | null;
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction>(null);

  const isOwnSheet = currentUser?.id === targetUserId;

  const hydrateFromResponse = useCallback((data: CareerSheetResponse) => {
    setSheet(data);
    setProfile({
      company_name: data.profile.company_name ?? "",
      full_name: data.profile.full_name ?? data.user_name,
      full_name_kana: data.profile.full_name_kana ?? "",
      initial: data.profile.initial ?? "",
      employee_code: data.profile.employee_code ?? "",
      gender: data.profile.gender ?? "",
      birth_date: data.profile.birth_date ?? null,
      address_prefecture: data.profile.address_prefecture ?? "",
      address_detail: data.profile.address_detail ?? "",
      nearest_station: data.profile.nearest_station ?? "",
      education: data.profile.education ?? "",
      career_start_ym: data.profile.career_start_ym ?? null,
      self_pr: data.profile.self_pr ?? "",
      updated_at: data.profile.updated_at ?? null,
    });
    setCareerSkills(data.career_skills || []);
    setProjects(data.projects || []);
    setIsDirty(false);
    // 編集権限がない場合は必ずプレビューモードへ
    if (!data.can_edit) {
      setMode("preview");
    }
  }, []);

  const loadSheet = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    setForbiddenMessage(null);
    try {
      const data = await fetchCareerSheetApi(targetUserId, currentUser.id);
      hydrateFromResponse(data);
      setAutoSaveStatus("idle");
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMessage(
          err.message || "このメンバーの業務経歴書を閲覧する権限がありません。"
        );
      } else {
        setError(getErrorMessage(err, "業務経歴書の読み込みに失敗しました。"));
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, targetUserId, hydrateFromResponse]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      void loadSheet();
    });
    return () => {
      active = false;
    };
  }, [loadSheet]);

  const markDirty = useCallback(() => {
    saveRevisionRef.current += 1;
    setSaveRevision(saveRevisionRef.current);
    setIsDirty(true);
    setAutoSaveStatus("unsaved");
    setSaveSuccess(null);
  }, []);

  const validateProjects = useCallback((items: CareerProjectItem[]): string | null => {
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.start_ym?.trim()) {
        return `業務経歴 No.${i + 1} の開始年月を入力してください。`;
      }
      if (p.end_ym?.trim() && p.end_ym.trim() < p.start_ym.trim()) {
        return `業務経歴 No.${i + 1} の終了年月は開始年月以降を指定してください。`;
      }
      if (!p.project_summary?.trim()) {
        return `業務経歴 No.${i + 1} の業務内容を入力してください。`;
      }
    }
    return null;
  }, []);

  const currentUserId = currentUser?.id;
  const canEdit = Boolean(sheet?.can_edit);

  const performSave = useCallback(
    async ({
      isAuto,
      revision,
    }: {
      isAuto: boolean;
      revision?: number;
    }): Promise<boolean> => {
      if (!currentUserId || !canEdit || isSavingRef.current) return false;

      const validationError = validateProjects(projects);
      if (validationError) {
        if (!isAuto) {
          setError(validationError);
          showToast(validationError, "error");
        }
        return false;
      }

      isSavingRef.current = true;
      setIsSaving(true);
      setAutoSaveStatus("saving");
      if (!isAuto) {
        setError(null);
        setSaveSuccess(null);
      }

      const requestRevision = revision ?? saveRevisionRef.current;
      lastAutoAttemptRevRef.current = requestRevision;

      try {
        const updated = await saveCareerSheetApi(
          targetUserId,
          {
            profile: {
              company_name: profile.company_name?.trim() || null,
              full_name: profile.full_name?.trim() || null,
              full_name_kana: profile.full_name_kana?.trim() || null,
              initial: profile.initial?.trim() || null,
              employee_code: profile.employee_code?.trim() || null,
              gender: profile.gender?.trim() || null,
              birth_date: profile.birth_date || null,
              address_prefecture: profile.address_prefecture?.trim() || null,
              address_detail: profile.address_detail?.trim() || null,
              nearest_station: profile.nearest_station?.trim() || null,
              education: profile.education?.trim() || null,
              career_start_ym: profile.career_start_ym || null,
              self_pr: profile.self_pr || null,
            },
            career_skills: careerSkills
              .filter((s) => s.skill_name.trim())
              .map((s, idx) => ({
                skill_id: s.skill_id ?? null,
                skill_name: s.skill_name.trim(),
                category_name: s.category_name?.trim() || null,
                experience_years: Number(s.experience_years) || 0,
                note: s.note?.trim() || null,
                is_visible: s.is_visible,
                sort_order: idx,
              })),
            projects: projects.map((p, idx) => ({
              sort_order: idx,
              start_ym: p.start_ym.trim(),
              end_ym: p.end_ym?.trim() || null,
              industry: p.industry?.trim() || null,
              project_title: p.project_title?.trim() || null,
              project_summary: p.project_summary.trim(),
              environment: p.environment?.trim() || null,
              languages_tools: p.languages_tools?.trim() || null,
              role_name: p.role_name?.trim() || null,
              team_size: p.team_size?.trim() || null,
              phases: p.phases || [],
              source_assignment_id: p.source_assignment_id ?? null,
            })),
          },
          currentUserId
        );

        if (saveRevisionRef.current === requestRevision) {
          hydrateFromResponse(updated);
          setAutoSaveStatus("saved");
          setError(null);
          if (!isAuto) {
            setSaveSuccess("業務経歴書を保存しました。");
            showToast("業務経歴書を保存しました", "success");
            window.setTimeout(() => setSaveSuccess(null), 3500);
          }
        } else {
          // 保存リクエスト中に追加入力があった場合は編集中ステートを維持
          setSheet(updated);
          setIsDirty(true);
          setAutoSaveStatus("unsaved");
        }
        return true;
      } catch (err: unknown) {
        const msg = getErrorMessage(err, "保存に失敗しました。");
        setError(msg);
        setAutoSaveStatus("error");
        showToast(isAuto ? `自動保存に失敗しました: ${msg}` : msg, "error");
        return false;
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    },
    [
      currentUserId,
      canEdit,
      targetUserId,
      profile,
      careerSkills,
      projects,
      validateProjects,
      hydrateFromResponse,
      showToast,
    ]
  );

  // 編集モードで 2.5 秒デバウンス自動保存
  useEffect(() => {
    if (mode !== "edit" || !canEdit || !isDirty || saveRevision === 0) {
      return;
    }
    if (lastAutoAttemptRevRef.current === saveRevision) {
      return;
    }
    const timerId = window.setTimeout(() => {
      lastAutoAttemptRevRef.current = saveRevision;
      void performSave({ isAuto: true, revision: saveRevision });
    }, 2500);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [mode, canEdit, isDirty, saveRevision, performSave]);

  const handleSave = () => performSave({ isAuto: false });

  const loadSyncPreview = useCallback(async () => {
    if (!currentUser) return;
    setLoadingSyncPreview(true);
    try {
      const res = await fetchCareerSyncPreviewApi(targetUserId, currentUser.id);
      setSyncPreview(res);
      setSelectedAssignmentIds(
        res.assignments
          .filter((item) => item.status !== "synced")
          .map((item) => item.assignment_id)
      );
    } catch (err: unknown) {
      setSyncPreview(null);
      showToast(getErrorMessage(err, "参画案件の差分取得に失敗しました。"), "error");
    } finally {
      setLoadingSyncPreview(false);
    }
  }, [currentUser, targetUserId, showToast]);

  const handleOpenSyncModal = async () => {
    if (!currentUser) return;
    setSyncModalOpen(true);
    await loadSyncPreview();
  };

  const executeImportAssignment = async (item: CareerSyncAssignmentPreview) => {
    if (!currentUser) return;
    setImportingAssignmentId(item.assignment_id);
    setError(null);
    try {
      await importAssignmentToCareerSheetApi(
        targetUserId,
        item.assignment_id,
        currentUser.id
      );
      await loadSheet();
      await loadSyncPreview();
      const msg =
        item.status === "new"
          ? `「${item.project_name}」を経歴書へ取り込みました（顧客実名は除外）`
          : `「${item.project_name}」の差分を経歴書へ反映しました（顧客実名は除外）`;
      setSaveSuccess(msg);
      showToast(msg, "success");
      window.setTimeout(() => setSaveSuccess(null), 4500);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "参画案件の同期に失敗しました。");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setImportingAssignmentId(null);
    }
  };

  const executeBulkSync = async (
    assignmentIds: number[] | null,
    syncSkillsFlag: boolean
  ) => {
    if (!currentUser) return;
    setIsBulkSyncing(true);
    setError(null);
    try {
      const updated = await syncCareerAssignmentsApi(
        targetUserId,
        {
          assignment_ids: assignmentIds,
          sync_skills: syncSkillsFlag,
        },
        currentUser.id
      );
      hydrateFromResponse(updated);
      setAutoSaveStatus("saved");
      setSyncModalOpen(false);
      const msg = "参画案件とスキル候補を業務経歴書へ一括同期しました（顧客実名は除外）";
      setSaveSuccess(msg);
      showToast(msg, "success");
      window.setTimeout(() => setSaveSuccess(null), 4500);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "一括同期に失敗しました。");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setIsBulkSyncing(false);
    }
  };

  const handleImportAssignment = async (item: CareerSyncAssignmentPreview) => {
    if (!currentUser) return;
    if (isDirty) {
      setPendingConfirm({ type: "import", item });
      return;
    }
    await executeImportAssignment(item);
  };

  const handleBulkSyncSelected = async () => {
    if (!currentUser || selectedAssignmentIds.length === 0) return;
    if (isDirty) {
      setPendingConfirm({
        type: "bulkSync",
        assignmentIds: selectedAssignmentIds,
        syncSkillsFlag: syncSkills,
      });
      return;
    }
    await executeBulkSync(selectedAssignmentIds, syncSkills);
  };

  const handleBulkSyncUnsynced = async () => {
    if (!currentUser || !syncPreview) return;
    const unsyncedIds = syncPreview.assignments
      .filter((item) => item.status !== "synced")
      .map((item) => item.assignment_id);
    const targetIds = unsyncedIds.length > 0 ? unsyncedIds : null;
    if (isDirty) {
      setPendingConfirm({
        type: "bulkSync",
        assignmentIds: targetIds,
        syncSkillsFlag: syncSkills,
      });
      return;
    }
    await executeBulkSync(targetIds, syncSkills);
  };

  const toggleSelectAssignment = (assignmentId: number) => {
    setSelectedAssignmentIds((prev) =>
      prev.includes(assignmentId)
        ? prev.filter((id) => id !== assignmentId)
        : [...prev, assignmentId]
    );
  };

  const executeExport = async (format: "xlsx" | "pdf") => {
    if (!currentUser || !sheet) return;
    setExportingFormat(format);
    try {
      await exportCareerSheetApi(targetUserId, format, masked, currentUser.id);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, `${format.toUpperCase()} 出力に失敗しました。`);
      setError(msg);
      showToast(msg, "error");
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExport = async (format: "xlsx" | "pdf") => {
    if (!currentUser || !sheet) return;
    setError(null);

    // 未保存変更がある場合は保存してから出力するか確認
    if (isDirty && sheet.can_edit) {
      setPendingConfirm({ type: "export", format });
      return;
    }

    await executeExport(format);
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    const saved = await handleSave();
    if (!saved) {
      setPendingConfirm(null);
      return;
    }
    setPendingConfirm(null);
    if (action.type === "import") {
      await executeImportAssignment(action.item);
    } else if (action.type === "bulkSync") {
      await executeBulkSync(action.assignmentIds, action.syncSkillsFlag);
    } else {
      await executeExport(action.format);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-3">
        <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-500 dark:text-slate-400">業務経歴書を読み込んでいます...</p>
      </div>
    );
  }

  if (forbiddenMessage) {
    return (
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-rose-200 dark:border-rose-900 p-8 sm:p-10 text-center space-y-3 max-w-xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          閲覧権限がありません（403）
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {forbiddenMessage}
          <br />
          業務経歴書は本人・上長（全階層）・管理職・管理者・営業担当のみ閲覧できます。
        </p>
      </div>
    );
  }

  if (!sheet) {
    return (
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
          {error || "業務経歴書の取得に失敗しました。"}
        </p>
        <button
          type="button"
          onClick={loadSheet}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
        >
          再読み込み
        </button>
      </div>
    );
  }

  const isAdminProxyEdit = sheet.can_edit && !isOwnSheet;
  const unsyncedCount = syncPreview
    ? syncPreview.new_count + syncPreview.outdated_count
    : 0;
  const canBulkSyncUnsynced =
    Boolean(syncPreview) &&
    (unsyncedCount > 0 || (syncSkills && (syncPreview?.suggested_skills.length ?? 0) > 0));

  return (
    <div className="space-y-5">
      {/* 管理者代理編集バナー */}
      {isAdminProxyEdit && (
        <div className="no-print p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <span className="font-bold">管理者として代理編集モード利用可能：</span>
            <span>
              対象メンバー（{sheet.user_name} さん）の業務経歴書を閲覧・編集・出力できます。保存・出力操作は監査ログに記録されます。
            </span>
          </div>
        </div>
      )}

      {/* 上部スティッキー・アクションバー */}
      <div className="no-print sticky top-16 z-30 bg-white/95 dark:bg-[#121824]/95 backdrop-blur-md rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* 左側：モード切替（編集可の場合） / 閲覧専用バッジ + 自動保存インジケーター */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {sheet.can_edit ? (
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMode("edit")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === "edit"
                    ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>編集モード</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("preview")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === "preview"
                    ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>帳票プレビュー</span>
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold">
              <Eye className="w-3.5 h-3.5 text-indigo-500" />
              <span>閲覧・出力専用</span>
            </span>
          )}

          {/* 自動保存ステータスインジケーター */}
          {sheet.can_edit && (
            <>
              {(isSaving || autoSaveStatus === "saving") && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 rounded-full">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>自動保存中...</span>
                </span>
              )}
              {!isSaving && autoSaveStatus === "error" && (
                <div className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-full">
                    <AlertCircle className="w-3 h-3" />
                    <span>自動保存失敗</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>再試行</span>
                  </button>
                </div>
              )}
              {!isSaving && autoSaveStatus !== "error" && isDirty && (
                <span className="text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-full">
                  未保存
                </span>
              )}
              {!isSaving && !isDirty && autoSaveStatus === "saved" && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>自動保存済み</span>
                </span>
              )}
            </>
          )}

          {saveSuccess && autoSaveStatus !== "saved" && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>{saveSuccess}</span>
            </span>
          )}
        </div>

        {/* 右側：イニシャルマスキングトグル ＋ Excel / PDF 出力 ＋ 保存 */}
        <div className="flex flex-wrap items-center gap-2">
          {/* イニシャルマスキングスイッチ */}
          <button
            type="button"
            onClick={() => setMasked((prev) => !prev)}
            role="switch"
            aria-checked={masked}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              masked
                ? "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600 shadow-xs"
                : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
            }`}
            title="プレビュー・Excel・PDF出力のすべてに即時連動します"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>{masked ? "イニシャル（客先提出用）ON" : "実名表示（マスクOFF）"}</span>
          </button>

          {/* Excel (.xlsx) 出力 */}
          <button
            type="button"
            onClick={() => handleExport("xlsx")}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{exportingFormat === "xlsx" ? "生成中..." : "Excel出力"}</span>
          </button>

          {/* PDF (.pdf) 出力 */}
          <button
            type="button"
            onClick={() => handleExport("pdf")}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{exportingFormat === "pdf" ? "生成中..." : "PDF出力"}</span>
          </button>

          {/* プレビュー時のブラウザ印刷補助 */}
          {mode === "preview" && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
              title="ブラウザの印刷機能でA4出力"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">印刷</span>
            </button>
          )}

          {/* 保存ボタン（編集可のとき） */}
          {sheet.can_edit && (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? "保存中..." : "変更を保存"}</span>
            </button>
          )}
        </div>
      </div>

      {/* エラー表示 */}
      {error && (
        <div className="no-print p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start justify-between gap-2.5 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {autoSaveStatus === "error" && (
            <button
              type="button"
              onClick={() => void handleSave()}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold shrink-0 cursor-pointer"
            >
              リトライ
            </button>
          )}
        </div>
      )}

      {/* 本体：編集モード vs 帳票プレビューモード */}
      {mode === "edit" && sheet.can_edit ? (
        <div className="space-y-6">
          <CareerBasicInfoForm
            profile={profile}
            userName={sheet.user_name}
            targetUserId={targetUserId}
            viewerId={currentUser?.id}
            onChange={(next) => {
              setProfile(next);
              markDirty();
            }}
          />

          <CareerSkillEditor
            careerSkills={careerSkills}
            currereSkills={sheet.currere_skills || []}
            certifications={sheet.certifications || []}
            isOwnSheet={isOwnSheet}
            onChange={(next) => {
              setCareerSkills(next);
              markDirty();
            }}
          />

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => void handleOpenSyncModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>参画案件と差分同期（顧客実名は自動除外）</span>
            </button>
          </div>

          <ProjectHistoryEditor
            projects={projects}
            onChange={(next) => {
              setProjects(next);
              markDirty();
            }}
          />

          {/* 下部保存フッター */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setMode("preview");
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>帳票プレビューを確認</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? "保存中..." : "業務経歴書を保存する"}</span>
            </button>
          </div>
        </div>
      ) : (
        <CareerSheetPreview
          profile={profile}
          userName={sheet.user_name}
          careerSkills={careerSkills}
          certifications={sheet.certifications || []}
          projects={projects}
          masked={masked}
        />
      )}

      {/* 参画案件と差分同期モーダル */}
      <Modal
        open={syncModalOpen}
        onClose={() => {
          if (!isBulkSyncing && importingAssignmentId === null) {
            setSyncModalOpen(false);
          }
        }}
        size="2xl"
        title={
          <span className="inline-flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>参画案件と差分同期</span>
          </span>
        }
        subtitle="守秘義務対策のため顧客実名は転記せず、業種・案件名・期間・使用技術・役割・フェーズのみ安全に差分同期します。"
        footer={
          syncPreview && syncPreview.assignments.length > 0 ? (
            <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncSkills}
                  onChange={(e) => setSyncSkills(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-indigo-600"
                />
                <span>
                  未登録スキル・経験年数も補完する（{syncPreview.suggested_skills.length}件）
                </span>
              </label>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  disabled={isBulkSyncing || importingAssignmentId !== null}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-50 cursor-pointer"
                >
                  閉じる
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkSyncSelected()}
                  disabled={
                    selectedAssignmentIds.length === 0 ||
                    isBulkSyncing ||
                    importingAssignmentId !== null
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  {isBulkSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>選択分を同期（{selectedAssignmentIds.length}件）</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkSyncUnsynced()}
                  disabled={
                    !canBulkSyncUnsynced ||
                    isBulkSyncing ||
                    importingAssignmentId !== null
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  {isBulkSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>未同期を一括同期</span>
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {loadingSyncPreview ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            <span>参画案件との差分を確認しています...</span>
          </div>
        ) : !syncPreview || syncPreview.assignments.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            同期可能な参画プロジェクトが見つかりませんでした。
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* ステータス集計バー */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  新規 {syncPreview.new_count}件
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  差分あり {syncPreview.outdated_count}件
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  同期済み {syncPreview.synced_count}件
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAssignmentIds(
                      syncPreview.assignments
                        .filter((a) => a.status !== "synced")
                        .map((a) => a.assignment_id)
                    )
                  }
                  className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  未同期のみ選択
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAssignmentIds(
                      syncPreview.assignments.map((a) => a.assignment_id)
                    )
                  }
                  className="font-semibold text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  すべて選択
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedAssignmentIds([])}
                  className="font-semibold text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  解除
                </button>
              </div>
            </div>

            {/* 参画案件プレビュー一覧 */}
            <div className="space-y-2.5">
              {syncPreview.assignments.map((item) => {
                const statusMeta = SYNC_STATUS_META[item.status] || SYNC_STATUS_META.new;
                const isSelected = selectedAssignmentIds.includes(item.assignment_id);
                const isImportingThis = importingAssignmentId === item.assignment_id;
                const assignStatusLabel =
                  ASSIGNMENT_STATUS_LABELS[item.assignment_status] || item.assignment_status;

                return (
                  <div
                    key={item.assignment_id}
                    className={`p-4 rounded-xl border transition-colors ${
                      isSelected
                        ? "border-indigo-300 dark:border-indigo-700 bg-indigo-50/30 dark:bg-indigo-950/20"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectAssignment(item.assignment_id)}
                          className="mt-1 rounded border-slate-300 dark:border-slate-700 text-indigo-600 cursor-pointer shrink-0"
                          aria-label={`${item.project_name} を選択`}
                        />
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {assignStatusLabel}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {item.project_name}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.proposed.start_ym} 〜 {item.proposed.end_ym || "継続"}
                            {item.proposed.role_name ? ` / ${item.proposed.role_name}` : ""}
                            {item.proposed.industry ? ` / ${item.proposed.industry}` : ""}
                          </div>

                          {item.changed_fields.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                変更箇所:
                              </span>
                              {item.changed_fields.map((field) => (
                                <span
                                  key={field}
                                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                                >
                                  {CHANGED_FIELD_LABELS[field] || field}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.proposed.project_summary && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                              {item.proposed.project_summary}
                            </p>
                          )}

                          {(item.proposed.languages_tools || item.proposed.phases.length > 0) && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {item.proposed.phases.map((ph) => (
                                <span
                                  key={ph}
                                  className="text-[10px] px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                                >
                                  {ph}
                                </span>
                              ))}
                              {item.proposed.languages_tools && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                  {item.proposed.languages_tools}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleImportAssignment(item)}
                        disabled={isImportingThis || isBulkSyncing}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold shrink-0 cursor-pointer disabled:opacity-50 transition-colors ${
                          item.status === "synced"
                            ? "bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700"
                            : item.status === "outdated"
                            ? "bg-amber-600 hover:bg-amber-700 text-white"
                            : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                      >
                        {isImportingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isImportingThis
                            ? "同期中..."
                            : item.status === "new"
                            ? "取り込む"
                            : item.status === "outdated"
                            ? "差分を反映"
                            : "再同期"}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* おすすめスキル候補 */}
            {syncPreview.suggested_skills.length > 0 && (
              <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-200">
                    <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>おすすめスキル候補（経歴書未登録の案件使用スキル）</span>
                  </div>
                  <span className="text-[11px] text-indigo-600 dark:text-indigo-300">
                    一括同期時に経験年数つきで自動追加できます
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {syncPreview.suggested_skills.map((sk) => (
                    <div
                      key={sk.skill_id}
                      className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {sk.skill_name}
                          </span>
                          {sk.currere_level !== null && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300">
                              Lv.{sk.currere_level}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {sk.category_name} / 案件: {sk.source_project_names.join("・")}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                        {sk.suggested_experience_years}年
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={pendingConfirm !== null}
        onClose={() => {
          if (!isSaving) setPendingConfirm(null);
        }}
        onConfirm={handleConfirmPendingAction}
        variant="primary"
        loading={isSaving}
        title={
          pendingConfirm?.type === "export"
            ? "変更を保存して出力しますか？"
            : "変更を保存して同期しますか？"
        }
        description={
          pendingConfirm?.type === "export"
            ? "未保存の変更があります。変更を保存してから出力を実行します（キャンセルすると出力を中止します）。"
            : "未保存の編集内容があります。現在の変更を先に保存してから参画案件を同期します（キャンセルすると同期を中止します）。"
        }
        confirmLabel={pendingConfirm?.type === "export" ? "保存して出力する" : "保存して同期する"}
      />
    </div>
  );
}
