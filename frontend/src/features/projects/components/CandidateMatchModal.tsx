"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import {
  type ProjectCandidateItem,
  type ProjectCandidatesResponse,
  type ProjectItem,
  downloadProposalBundleZipApi,
  fetchProjectCandidatesApi,
} from "@/lib/api";
import { AVAILABILITY_META } from "../constants";

const MAX_BUNDLE_USERS = 20;

interface CandidateMatchModalProps {
  open: boolean;
  project: ProjectItem | null;
  onClose: () => void;
  onAssignCandidate: (project: ProjectItem, userId: number) => void;
}

export function CandidateMatchModal({
  open,
  project,
  onClose,
  onAssignCandidate,
}: CandidateMatchModalProps) {
  if (!open || !project) return null;

  return (
    <CandidateMatchModalInner
      key={project.id}
      project={project}
      onClose={onClose}
      onAssignCandidate={onAssignCandidate}
    />
  );
}

interface CandidateMatchModalInnerProps {
  project: ProjectItem;
  onClose: () => void;
  onAssignCandidate: (project: ProjectItem, userId: number) => void;
}

function getScoreBadgeClass(score: number): string {
  if (score >= 80) {
    return "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";
  }
  if (score >= 60) {
    return "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800";
  }
  if (score >= 40) {
    return "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800";
  }
  return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700";
}

function CandidateMatchModalInner({
  project,
  onClose,
  onAssignCandidate,
}: CandidateMatchModalInnerProps) {
  const { showToast } = useToast();

  const [availability, setAvailability] = useState<string>("");
  const [minScore, setMinScore] = useState<string>("");
  const [includeAssigned, setIncludeAssigned] = useState<boolean>(false);

  const [data, setData] = useState<ProjectCandidatesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [bundleFormat, setBundleFormat] = useState<"xlsx" | "pdf">("xlsx");
  const [bundleMasked, setBundleMasked] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);

  const loadCandidates = useCallback(
    async (opts: { avail: string; min: string; incAssigned: boolean }) => {
      try {
        const res = await fetchProjectCandidatesApi(project.id, {
          availability: opts.avail || undefined,
          min_score: opts.min ? Number(opts.min) : undefined,
          include_assigned: opts.incAssigned,
          limit: 30,
        });
        setData(res);
        setError(null);
      } catch (err: unknown) {
        setError(getErrorMessage(err, "候補者マッチング結果の取得に失敗しました。"));
      } finally {
        setLoading(false);
      }
    },
    [project.id]
  );

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetchProjectCandidatesApi(project.id, {
          availability: availability || undefined,
          min_score: minScore ? Number(minScore) : undefined,
          include_assigned: includeAssigned,
          limit: 30,
        });
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(getErrorMessage(err, "候補者マッチング結果の取得に失敗しました。"));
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
  }, [project.id, availability, minScore, includeAssigned]);

  const handleChangeAvailability = (val: string) => {
    setLoading(true);
    setAvailability(val);
  };

  const handleChangeMinScore = (val: string) => {
    setLoading(true);
    setMinScore(val);
  };

  const handleToggleIncludeAssigned = (checked: boolean) => {
    setLoading(true);
    setIncludeAssigned(checked);
  };

  const toggleCandidate = (userId: number) => {
    setSelectedUserIds((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      if (prev.length >= MAX_BUNDLE_USERS) {
        showToast(`営業提案ZIPは最大${MAX_BUNDLE_USERS}名まで一括出力できます`, "error");
        return prev;
      }
      return [...prev, userId];
    });
  };

  const candidates = data?.candidates ?? [];

  const handleSelectVisible = () => {
    const ids = candidates.slice(0, MAX_BUNDLE_USERS).map((c) => c.user_id);
    setSelectedUserIds(ids);
    if (candidates.length > MAX_BUNDLE_USERS) {
      showToast(`先頭${MAX_BUNDLE_USERS}名を選択しました（一括出力上限）`, "info");
    }
  };

  const handleExportZip = async () => {
    if (selectedUserIds.length === 0) return;
    setExporting(true);
    try {
      await downloadProposalBundleZipApi({
        user_ids: selectedUserIds,
        format: bundleFormat,
        masked: bundleMasked,
        project_id: project.id,
      });
      showToast(
        `${selectedUserIds.length}名分の営業提案バンドルZIP（${bundleFormat.toUpperCase()} / ${
          bundleMasked ? "イニシャルマスクON" : "実名表記"
        }）をダウンロードしました`,
        "success"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "営業提案ZIPの出力に失敗しました。"), "error");
    } finally {
      setExporting(false);
    }
  };

  const footer = (
    <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <span className="font-bold text-indigo-600 dark:text-indigo-400">
          {selectedUserIds.length}名選択中
        </span>
        {selectedUserIds.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedUserIds([])}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>選択解除</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Excel / PDF 切替 */}
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
          <button
            type="button"
            onClick={() => setBundleFormat("xlsx")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
              bundleFormat === "xlsx"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setBundleFormat("pdf")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
              bundleFormat === "pdf"
                ? "bg-rose-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>

        {/* イニシャルマスク（初期値ON） */}
        <button
          type="button"
          onClick={() => setBundleMasked((prev) => !prev)}
          aria-pressed={bundleMasked}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer ${
            bundleMasked
              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>イニシャルマスク: {bundleMasked ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          disabled={selectedUserIds.length === 0 || exporting}
          onClick={() => void handleExportZip()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold shadow-xs cursor-pointer disabled:cursor-not-allowed"
        >
          {exporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>{exporting ? "ZIP生成中..." : "営業提案ZIPを一括出力"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <Modal
      open
      onClose={onClose}
      size="2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          <span>要員マッチング：{project.name}</span>
        </span>
      }
      subtitle="必須/歓迎スキル・保有レベル・空き稼働率から候補者をスコアリングし、そのままアサインやマスク済み提案ZIP出力を行えます。"
      footer={footer}
    >
      <div className="space-y-4 text-xs">
        {/* 案件の必要スキル概要 */}
        {project.skills.length > 0 && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              案件要件スキル（{project.skills.length}件）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {project.skills.map((s) => {
                const isMandatory = s.is_mandatory ?? true;
                const reqLevel = s.required_level ?? 1;
                return (
                  <span
                    key={s.skill_id}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isMandatory
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                        : "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800"
                    }`}
                  >
                    <span>{s.skill_name}</span>
                    <span className="opacity-85">
                      {isMandatory ? "必須" : "歓迎"} Lv.{reqLevel}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* フィルタバー */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={availability}
              onChange={(e) => handleChangeAvailability(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="">稼働状況: すべて</option>
              <option value="available">アサイン可能（待機＋空き）</option>
              <option value="bench">待機中 (0%)</option>
              <option value="partial">空きあり (1〜99%)</option>
              <option value="releasing_soon">60日以内リリース予定</option>
              <option value="full">満稼働 (100%)</option>
              <option value="overloaded">過負荷 (&gt;100%)</option>
            </select>

            <select
              value={minScore}
              onChange={(e) => handleChangeMinScore(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="">最低スコア: 指定なし</option>
              <option value="40">40点以上</option>
              <option value="60">60点以上</option>
              <option value="80">80点以上</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAssigned}
                onChange={(e) => handleToggleIncludeAssigned(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>アサイン済みも含める</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-semibold">
              候補 {data?.total_candidates ?? candidates.length}名
            </span>
            {candidates.length > 0 && (
              <button
                type="button"
                onClick={handleSelectVisible}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                表示中を一括選択
              </button>
            )}
          </div>
        </div>

        {/* 候補者リスト */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            <span>要員マッチングを計算中...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadCandidates({
                  avail: availability,
                  min: minScore,
                  incAssigned: includeAssigned,
                });
              }}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
            >
              再読込
            </button>
          </div>
        ) : candidates.length === 0 ? (
          <div className="py-14 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 text-slate-500 dark:text-slate-400">
            条件に一致する候補者が見つかりませんでした。フィルタ条件を緩めて再検索してください。
          </div>
        ) : (
          <div className="space-y-3">
            {candidates.map((c) => (
              <CandidateRow
                key={c.user_id}
                candidate={c}
                checked={selectedUserIds.includes(c.user_id)}
                onToggleCheck={() => toggleCandidate(c.user_id)}
                onAssign={() => onAssignCandidate(project, c.user_id)}
              />
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function CandidateRow({
  candidate: c,
  checked,
  onToggleCheck,
  onAssign,
}: {
  candidate: ProjectCandidateItem;
  checked: boolean;
  onToggleCheck: () => void;
  onAssign: () => void;
}) {
  const availMeta = AVAILABILITY_META[c.availability_status] || AVAILABILITY_META.bench;
  const freePct = Math.max(0, 100 - c.total_allocation_pct);

  return (
    <div
      className={`p-4 rounded-2xl border transition-colors ${
        checked
          ? "bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-300 dark:border-indigo-700"
          : "bg-white dark:bg-[#121824] border-slate-200 dark:border-slate-800"
      }`}
    >
      {/* 上段：チェック・名前・スコア・操作 */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <label className="mt-1 flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={onToggleCheck}
              aria-label={`${c.user_name} を提案ZIP出力対象に選択`}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
          </label>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                {c.user_name}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {c.department || c.role}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${availMeta.badgeClass}`}
              >
                {availMeta.label}（空き {freePct}% / 稼働 {c.total_allocation_pct}%）
              </span>
              {c.is_releasing_soon && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <AlertTriangle className="w-3 h-3" />
                  リリース予定 {c.nearest_release_date || ""}
                </span>
              )}
              {c.is_already_assigned && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  <UserCheck className="w-3 h-3" />
                  アサイン済み
                </span>
              )}
            </div>

            {/* スコア内訳 */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-extrabold border ${getScoreBadgeClass(
                  c.score
                )}`}
              >
                総合適合スコア {Math.round(c.score)}点
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                必須スキル {c.score_breakdown.mandatory_skill_score}/50
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                歓迎スキル {c.score_breakdown.preferred_skill_score}/20
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                稼働空き {c.score_breakdown.availability_score}/25
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                経歴・資格 {c.score_breakdown.profile_score}/5
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Award className="w-3 h-3 text-amber-500" />
                資格 {c.certification_count} / 経歴 {c.career_history_count}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href={`/career/${c.user_id}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
          >
            <FileText className="w-3.5 h-3.5 text-sky-500" />
            <span>経歴書</span>
          </Link>
          <button
            type="button"
            disabled={c.is_already_assigned}
            onClick={onAssign}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold shadow-2xs cursor-pointer disabled:cursor-not-allowed"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{c.is_already_assigned ? "アサイン済み" : "この案件へアサイン"}</span>
          </button>
        </div>
      </div>

      {/* 適合理由 */}
      {c.reasons.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {c.reasons.map((r, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800"
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
              <span>{r}</span>
            </span>
          ))}
        </div>
      )}

      {/* 一致・不足スキル */}
      {(c.matched_skills.length > 0 || c.gap_skills.length > 0) && (
        <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {c.matched_skills.length > 0 && (
            <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1">
              <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                一致スキル（{c.matched_skills.length}件）
              </div>
              <div className="flex flex-wrap gap-1">
                {c.matched_skills.map((sk) => (
                  <span
                    key={sk.skill_id}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold"
                  >
                    {sk.skill_name} ({sk.is_mandatory ? "必須" : "歓迎"} Lv.{sk.current_level}/
                    {sk.required_level})
                  </span>
                ))}
              </div>
            </div>
          )}

          {c.gap_skills.length > 0 && (
            <div className="p-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/50 space-y-1">
              <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300">
                不足スキル（{c.gap_skills.length}件）
              </div>
              <div className="flex flex-wrap gap-1">
                {c.gap_skills.map((sk) => (
                  <span
                    key={sk.skill_id}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold"
                  >
                    {sk.skill_name} ({sk.is_mandatory ? "必須" : "歓迎"} 現在Lv.{sk.current_level}
                    {" → "}必要Lv.{sk.required_level})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 不足スキル向けおすすめLMSコース */}
      {c.recommended_courses.length > 0 && (
        <div className="mt-2.5 p-2.5 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/50 space-y-1.5">
          <div className="flex items-center gap-1 text-[11px] font-bold text-sky-800 dark:text-sky-300">
            <BookOpen className="w-3.5 h-3.5" />
            <span>不足スキル補完のおすすめLMSコース</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {c.recommended_courses.map((course) => (
              <Link
                key={course.id}
                href={`/courses/${course.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 hover:border-sky-400 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
              >
                <span>{course.title}</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  ({course.skill_name} / {course.estimated_minutes}分)
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
