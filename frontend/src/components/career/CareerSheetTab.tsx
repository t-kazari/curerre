"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ApiError,
  CareerProfileData,
  CareerProjectItem,
  CareerSheetResponse,
  CareerSkillItem,
  ProjectAssignmentItem,
  exportCareerSheetApi,
  fetchCareerSheetApi,
  fetchMyProjectsApi,
  fetchProjectDashboardApi,
  importAssignmentToCareerSheetApi,
  saveCareerSheetApi,
} from "@/lib/api";
import { useCurrentUser } from "@/context/UserContext";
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
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

interface CareerSheetTabProps {
  targetUserId: number;
  /** 他メンバー閲覧ページ(/career/[userId])のときは true -> デフォルトでプレビュー表示＆マスクON */
  defaultMasked?: boolean;
  defaultMode?: "edit" | "preview";
}

export default function CareerSheetTab({
  targetUserId,
  defaultMasked = false,
  defaultMode = "edit",
}: CareerSheetTabProps) {
  const { currentUser } = useCurrentUser();

  const [sheet, setSheet] = useState<CareerSheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 編集用ローカルステート
  const [profile, setProfile] = useState<CareerProfileData>({});
  const [careerSkills, setCareerSkills] = useState<CareerSkillItem[]>([]);
  const [projects, setProjects] = useState<CareerProjectItem[]>([]);

  const [isDirty, setIsDirty] = useState(false);
  const [mode, setMode] = useState<"edit" | "preview">(defaultMode);
  const [masked, setMasked] = useState<boolean>(defaultMasked);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | "pdf" | null>(null);

  // 参画プロジェクトからのワンクリック取り込みモーダル用ステート
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCandidates, setImportCandidates] = useState<ProjectAssignmentItem[]>([]);
  const [loadingImports, setLoadingImports] = useState(false);
  const [importingAssignmentId, setImportingAssignmentId] = useState<number | null>(null);

  type PendingConfirmAction =
    | { type: "import"; assign: ProjectAssignmentItem }
    | { type: "export"; format: "xlsx" | "pdf" }
    | null;
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction>(null);

  const isOwnSheet = currentUser?.id === targetUserId;

  const hydrateFromResponse = useCallback(
    (data: CareerSheetResponse) => {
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
    },
    []
  );

  const loadSheet = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    setForbiddenMessage(null);
    try {
      const data = await fetchCareerSheetApi(targetUserId, currentUser.id);
      hydrateFromResponse(data);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMessage(
          err.message || "このメンバーの業務経歴書を閲覧する権限がありません。"
        );
      } else {
        const msg =
          err instanceof Error ? err.message : "業務経歴書の読み込みに失敗しました。";
        setError(msg);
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

  const handleOpenImportModal = async () => {
    if (!currentUser) return;
    setImportModalOpen(true);
    setLoadingImports(true);
    try {
      if (isOwnSheet) {
        const res = await fetchMyProjectsApi(currentUser.id);
        setImportCandidates([
          ...res.active_assignments,
          ...res.planned_assignments,
          ...res.ended_assignments,
        ]);
      } else {
        const dash = await fetchProjectDashboardApi(undefined, currentUser.id);
        const list = dash.projects.flatMap((p) =>
          p.assignments.filter((a) => a.user_id === targetUserId)
        );
        setImportCandidates(list);
      }
    } catch (err) {
      console.error("Failed to load assignments for import:", err);
      setImportCandidates([]);
    } finally {
      setLoadingImports(false);
    }
  };

  const executeImportAssignment = async (assign: ProjectAssignmentItem) => {
    if (!currentUser) return;
    setImportingAssignmentId(assign.id);
    setError(null);
    try {
      await importAssignmentToCareerSheetApi(targetUserId, assign.id, currentUser.id);
      setImportModalOpen(false);
      await loadSheet();
      setSaveSuccess("参画案件を経歴書へ取り込みました（顧客実名は除外）");
      setTimeout(() => setSaveSuccess(null), 4500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "参画案件の取り込みに失敗しました。");
    } finally {
      setImportingAssignmentId(null);
    }
  };

  const handleImportAssignment = async (assign: ProjectAssignmentItem) => {
    if (!currentUser) return;
    if (isDirty) {
      setPendingConfirm({ type: "import", assign });
      return;
    }
    await executeImportAssignment(assign);
  };

  const handleSave = async (): Promise<boolean> => {
    if (!currentUser || !sheet?.can_edit) return false;

    // 必須項目・年月整合性のバリデーション
    for (let i = 0; i < projects.length; i++) {
      const p = projects[i];
      if (!p.start_ym?.trim()) {
        setError(`業務経歴 No.${i + 1} の開始年月を入力してください。`);
        return false;
      }
      if (p.end_ym?.trim() && p.end_ym.trim() < p.start_ym.trim()) {
        setError(`業務経歴 No.${i + 1} の終了年月は開始年月以降を指定してください。`);
        return false;
      }
      if (!p.project_summary?.trim()) {
        setError(`業務経歴 No.${i + 1} の業務内容を入力してください。`);
        return false;
      }
    }

    setError(null);
    setSaveSuccess(null);
    setIsSaving(true);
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
          })),
        },
        currentUser.id
      );

      hydrateFromResponse(updated);
      setSaveSuccess("業務経歴書を保存しました。");
      setTimeout(() => setSaveSuccess(null), 3500);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "保存に失敗しました。";
      setError(msg);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const executeExport = async (format: "xlsx" | "pdf") => {
    if (!currentUser || !sheet) return;
    setExportingFormat(format);
    try {
      await exportCareerSheetApi(targetUserId, format, masked, currentUser.id);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : `${format.toUpperCase()} 出力に失敗しました。`;
      setError(msg);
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
      await executeImportAssignment(action.assign);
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
        {/* 左側：モード切替（編集可の場合） / 閲覧専用バッジ */}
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

          {isDirty && (
            <span className="text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-full">
              未保存の変更あり
            </span>
          )}
          {saveSuccess && (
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
        <div className="no-print p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* 本体：編集モード vs 帳票プレビューモード */}
      {mode === "edit" && sheet.can_edit ? (
        <div className="space-y-6">
          <CareerBasicInfoForm
            profile={profile}
            userName={sheet.user_name}
            onChange={(next) => {
              setProfile(next);
              setIsDirty(true);
            }}
          />

          <CareerSkillEditor
            careerSkills={careerSkills}
            currereSkills={sheet.currere_skills || []}
            certifications={sheet.certifications || []}
            isOwnSheet={isOwnSheet}
            onChange={(next) => {
              setCareerSkills(next);
              setIsDirty(true);
            }}
          />

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => void handleOpenImportModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold cursor-pointer transition-colors"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>参画案件から履歴を取り込む（顧客実名は自動除外）</span>
            </button>
          </div>

          <ProjectHistoryEditor
            projects={projects}
            onChange={(next) => {
              setProjects(next);
              setIsDirty(true);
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

      {/* 参画プロジェクト取り込みモーダル */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#121824] rounded-2xl max-w-xl w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-500" />
                  <span>参画プロジェクトから業務経歴を取り込む</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  守秘義務対策のため顧客実名は転記せず、業種・案件名・期間・使用技術・役割・フェーズのみ安全に転記します。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              {loadingImports ? (
                <div className="py-10 text-center text-slate-400">参画履歴を読み込み中...</div>
              ) : importCandidates.length === 0 ? (
                <div className="py-10 text-center text-slate-500">
                  取り込み可能な参画プロジェクトが見つかりませんでした。
                </div>
              ) : (
                importCandidates.map((a) => (
                  <div
                    key={a.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {a.project_name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {a.start_date} 〜 {a.end_date || "継続"} / {a.role_name || "担当"}
                        {a.industry ? ` / ${a.industry}` : ""}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {[...a.skills.map((s) => s.skill_name), ...a.custom_technologies]
                          .slice(0, 5)
                          .map((t) => (
                            <span
                              key={t}
                              className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            >
                              {t}
                            </span>
                          ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleImportAssignment(a)}
                      disabled={importingAssignmentId === a.id}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{importingAssignmentId === a.id ? "転記中..." : "取り込む"}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingConfirm !== null}
        onClose={() => {
          if (!isSaving) setPendingConfirm(null);
        }}
        onConfirm={handleConfirmPendingAction}
        variant="primary"
        loading={isSaving}
        title={
          pendingConfirm?.type === "import"
            ? "変更を保存して取り込みますか？"
            : "変更を保存して出力しますか？"
        }
        description={
          pendingConfirm?.type === "import"
            ? "未保存の編集内容があります。現在の変更を先に保存してから参画案件を取り込みます（キャンセルすると取り込みを中止します）。"
            : "未保存の変更があります。変更を保存してから出力を実行します（キャンセルすると出力を中止します）。"
        }
        confirmLabel={pendingConfirm?.type === "import" ? "保存して取り込む" : "保存して出力する"}
      />
    </div>
  );
}
