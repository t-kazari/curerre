"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
} from "lucide-react";
import {
  fetchCareerSyncPreviewApi,
  fetchMasterOptions,
  syncCareerAssignmentsApi,
  type CareerSyncAssignmentPreview,
  type CareerSyncPreviewResponse,
  type MasterOptionItem,
  type MyProjectsResponse,
  type ProjectAssignmentItem,
} from "@/lib/api";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import {
  AVAILABILITY_META,
  PROJECT_PHASE_GROUPS,
  WORK_STYLE_META,
} from "../constants";

interface PhaseGroupView {
  key: string;
  label: string;
  phases: string[];
}

function buildPhaseGroups(options: MasterOptionItem[]): PhaseGroupView[] {
  if (options.length === 0) {
    return PROJECT_PHASE_GROUPS.map((g) => ({
      key: g.key,
      label: g.label,
      phases: [...g.phases],
    }));
  }
  const grouped = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const opt of options) {
    if (!opt.label || seen.has(opt.label)) continue;
    seen.add(opt.label);
    const groupLabel = opt.group_name?.trim() || "その他";
    const list = grouped.get(groupLabel);
    if (list) {
      list.push(opt.label);
    } else {
      grouped.set(groupLabel, [opt.label]);
    }
  }
  return Array.from(grouped.entries()).map(([label, list]) => ({
    key: label,
    label,
    phases: list,
  }));
}

interface MyProjectsViewProps {
  myProjects: MyProjectsResponse | null;
  loading: boolean;
  editingSelfId: number | null;
  selfMemo: string;
  selfPhases: string[];
  savingSelf: boolean;
  importingId: number | null;
  onChangeSelfMemo: (value: string) => void;
  onToggleSelfPhase: (phase: string) => void;
  onStartEditSelf: (assignment: ProjectAssignmentItem) => void;
  onCancelEditSelf: () => void;
  onSaveSelfNote: (assignmentId: number) => void;
  onImportToCareer: (assignment: ProjectAssignmentItem) => void;
}

const CHANGED_FIELD_LABELS: Record<string, string> = {
  start_ym: "開始年月",
  end_ym: "終了年月",
  industry: "業種・領域",
  project_title: "案件名",
  project_summary: "業務内容",
  environment: "環境・DB",
  languages_tools: "使用技術",
  role_name: "役割",
  phases: "担当工程",
};

export function MyProjectsView({
  myProjects,
  loading,
  editingSelfId,
  selfMemo,
  selfPhases,
  savingSelf,
  importingId,
  onChangeSelfMemo,
  onToggleSelfPhase,
  onStartEditSelf,
  onCancelEditSelf,
  onSaveSelfNote,
  onImportToCareer,
}: MyProjectsViewProps) {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();
  const [syncPreview, setSyncPreview] = useState<CareerSyncPreviewResponse | null>(null);
  const [bulkSyncing, setBulkSyncing] = useState(false);
  const [phaseOptions, setPhaseOptions] = useState<MasterOptionItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetchMasterOptions("project_phase")
      .then((items) => {
        if (!cancelled) setPhaseOptions(items);
      })
      .catch(() => {
        // マスタ取得失敗時は PROJECT_PHASE_GROUPS フォールバックを使用
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const phaseGroups = useMemo(() => buildPhaseGroups(phaseOptions), [phaseOptions]);
  const knownPhases = useMemo(
    () => new Set(phaseGroups.flatMap((g) => g.phases)),
    [phaseGroups]
  );

  const currentUserId = currentUser?.id;

  const refreshSyncPreview = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const res = await fetchCareerSyncPreviewApi(currentUserId, currentUserId);
      setSyncPreview(res);
    } catch {
      // プレビュー取得失敗時は既存の取り込みボタンをそのまま利用可能にする
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId || loading || importingId !== null || savingSelf) {
      return;
    }
    let cancelled = false;
    void fetchCareerSyncPreviewApi(currentUserId, currentUserId)
      .then((res) => {
        if (!cancelled) {
          setSyncPreview(res);
        }
      })
      .catch(() => {
        // サイレントフォールバック
      });
    return () => {
      cancelled = true;
    };
  }, [currentUserId, loading, importingId, savingSelf, myProjects]);

  const syncMap = useMemo(() => {
    const map = new Map<number, CareerSyncAssignmentPreview>();
    for (const item of syncPreview?.assignments || []) {
      map.set(item.assignment_id, item);
    }
    return map;
  }, [syncPreview]);

  const unsyncedAssignments = useMemo(
    () => (syncPreview?.assignments || []).filter((item) => item.status !== "synced"),
    [syncPreview]
  );

  const handleBulkSync = async () => {
    if (!currentUserId || bulkSyncing) return;
    setBulkSyncing(true);
    try {
      const assignmentIds =
        unsyncedAssignments.length > 0
          ? unsyncedAssignments.map((item) => item.assignment_id)
          : null;
      await syncCareerAssignmentsApi(
        currentUserId,
        { assignment_ids: assignmentIds, sync_skills: true },
        currentUserId
      );
      await refreshSyncPreview();
      showToast(
        "未同期の参画案件・スキルを業務経歴書へ一括差分同期しました（顧客実名は除外済み）",
        "success"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "業務経歴書への一括同期に失敗しました。"), "error");
    } finally {
      setBulkSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="py-20 text-center text-xs text-slate-400">参画案件情報を読み込み中...</div>
      </div>
    );
  }

  const sections = [
    { title: "稼働中の現場・プロジェクト", list: myProjects?.active_assignments || [] },
    { title: "参画予定のプロジェクト", list: myProjects?.planned_assignments || [] },
    { title: "参画終了したプロジェクト", list: myProjects?.ended_assignments || [] },
  ];

  const hasUnsyncedItems =
    unsyncedAssignments.length > 0 || (syncPreview?.suggested_skills.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              現在の合計稼働率
            </span>
            {myProjects && (
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                  (AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench)
                    .badgeClass
                }`}
              >
                {myProjects.total_allocation_pct}%（
                {(AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench).label}
                ）
              </span>
            )}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              稼働中 {myProjects?.active_assignments.length || 0}件 / 予定{" "}
              {myProjects?.planned_assignments.length || 0}件 / 終了{" "}
              {myProjects?.ended_assignments.length || 0}件
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            業務メモや担当フェーズを更新すると「差分更新」として経歴書へ重複なく反映できます（顧客実名は自動除外）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {syncPreview && hasUnsyncedItems && (
            <button
              type="button"
              onClick={() => void handleBulkSync()}
              disabled={bulkSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {bulkSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>
                {bulkSyncing
                  ? "一括同期中..."
                  : unsyncedAssignments.length > 0
                  ? `未同期を経歴書へ一括同期（${unsyncedAssignments.length}件）`
                  : "スキル候補を経歴書へ同期"}
              </span>
            </button>
          )}
          <Link
            href="/?tab=career"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <span>経歴書で確認 →</span>
          </Link>
        </div>
      </div>

      {sections.map((section) =>
        section.list.length === 0 ? null : (
          <div key={section.title} className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
              {section.title}（{section.list.length}件）
            </h2>
            <div className="space-y-3">
              {section.list.map((a) => {
                const ws = WORK_STYLE_META[a.project_work_style] || { label: a.project_work_style };
                const accountLabel = a.account_name || a.project_client_name;
                const isSelfEditing = editingSelfId === a.id;
                const syncItem = syncMap.get(a.id);
                const syncStatus = syncItem?.status;
                const isImportingThis = importingId === a.id;

                return (
                  <div
                    key={a.id}
                    className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            稼働 {a.allocation_percentage}%
                          </span>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {ws.label}
                          </span>
                          {syncStatus === "synced" && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>経歴書と同期済み</span>
                            </span>
                          )}
                          {syncStatus === "outdated" && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <RefreshCw className="w-3 h-3" />
                              <span>経歴書に差分あり</span>
                            </span>
                          )}
                          {syncStatus === "new" && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              <span>経歴書に未取込</span>
                            </span>
                          )}
                          {a.is_releasing_soon && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                              <AlertTriangle className="w-3 h-3" />
                              あと{a.days_until_release}日で終了予定
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {a.project_name}
                        </h3>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {accountLabel && <span>顧客・現場: {accountLabel}</span>}
                          {a.role_name && <span>役割: {a.role_name}</span>}
                          <span>
                            期間: {a.start_date} 〜 {a.end_date || "継続"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onImportToCareer(a)}
                          disabled={isImportingThis || bulkSyncing}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs disabled:opacity-50 cursor-pointer transition-colors ${
                            syncStatus === "outdated"
                              ? "bg-amber-600 hover:bg-amber-700 text-white"
                              : syncStatus === "synced"
                              ? "bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              : "bg-emerald-600 hover:bg-emerald-700 text-white"
                          }`}
                          title="顧客実名を除いて業務経歴書へ重複なく転記・差分更新します"
                        >
                          {isImportingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : syncStatus === "outdated" || syncStatus === "synced" ? (
                            <RefreshCw className="w-3.5 h-3.5" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isImportingThis
                              ? syncStatus === "outdated"
                                ? "差分更新中..."
                                : "同期中..."
                              : syncStatus === "outdated"
                              ? "経歴書を差分更新"
                              : syncStatus === "synced"
                              ? "経歴書を再同期"
                              : "業務経歴書へ取り込む"}
                          </span>
                        </button>
                        {!isSelfEditing && (
                          <button
                            type="button"
                            onClick={() => onStartEditSelf(a)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>メモ・フェーズ編集</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {syncStatus === "outdated" && syncItem && syncItem.changed_fields.length > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                        <span className="font-bold">経歴書との差分:</span>
                        {syncItem.changed_fields.map((field) => (
                          <span
                            key={field}
                            className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 font-semibold"
                          >
                            {CHANGED_FIELD_LABELS[field] || field}
                          </span>
                        ))}
                        <span className="text-amber-700 dark:text-amber-400">
                          （「経歴書を差分更新」で重複追加せず上書き反映できます）
                        </span>
                      </div>
                    )}

                    {a.project_description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{a.project_description}</p>
                    )}

                    {/* 使用技術 */}
                    <div className="flex flex-wrap gap-1.5">
                      {a.skills.map((s) => (
                        <span
                          key={s.skill_id}
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                        >
                          {s.skill_name}
                        </span>
                      ))}
                      {a.custom_technologies.map((ctName) => (
                        <span
                          key={ctName}
                          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        >
                          {ctName}
                        </span>
                      ))}
                    </div>

                    {/* メモ・フェーズ表示 or インライン編集 */}
                    {isSelfEditing ? (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                            担当フェーズ（複数選択可）
                          </label>
                          <div className="space-y-2.5">
                            {phaseGroups.map((group) => (
                              <div key={group.key}>
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  {group.label}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {group.phases.map((ph) => {
                                    const active = selfPhases.includes(ph);
                                    return (
                                      <button
                                        key={ph}
                                        type="button"
                                        onClick={() => onToggleSelfPhase(ph)}
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                                          active
                                            ? "bg-indigo-600 text-white border-indigo-600"
                                            : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                                        }`}
                                      >
                                        {ph}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                            {selfPhases.some((ph) => !knownPhases.has(ph)) && (
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  その他・既存設定
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {selfPhases
                                    .filter((ph) => !knownPhases.has(ph))
                                    .map((ph) => (
                                      <button
                                        key={ph}
                                        type="button"
                                        onClick={() => onToggleSelfPhase(ph)}
                                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer bg-indigo-600 text-white border-indigo-600"
                                      >
                                        {ph}
                                      </button>
                                    ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                            自分の担当業務メモ
                          </label>
                          <textarea
                            rows={3}
                            value={selfMemo}
                            onChange={(e) => onChangeSelfMemo(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={onCancelEditSelf}
                            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                          >
                            キャンセル
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveSelfNote(a.id)}
                            disabled={savingSelf}
                            className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingSelf ? "保存中..." : "保存する"}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          <strong>担当フェーズ:</strong>{" "}
                          {a.phases.length > 0 ? a.phases.join("・") : "未設定"}
                        </div>
                        <div className="text-slate-700 dark:text-slate-300">
                          <strong>業務メモ:</strong> {a.work_memo || "未記入"}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {(myProjects?.active_assignments.length || 0) === 0 &&
        (myProjects?.planned_assignments.length || 0) === 0 &&
        (myProjects?.ended_assignments.length || 0) === 0 && (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
            現在登録されている参画現場・プロジェクトはありません。
          </div>
        )}
    </div>
  );
}
