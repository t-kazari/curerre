"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { useCurrentUser } from "@/context/UserContext";
import { getErrorMessage } from "@/lib/errors";
import {
  createSkillEndorsementApi,
  fetchMyProjectsApi,
  fetchSkillCategories,
  fetchUserProfile,
  MyProjectsResponse,
  ProjectAssignmentItem,
  SkillEndorsementResponse,
  UserSkillSummary,
} from "@/lib/api";
import {
  AlertCircle,
  Award,
  Briefcase,
  Clock,
  FileText,
  Link2,
  Send,
} from "lucide-react";

export interface EndorseSkillOption {
  id: number;
  name: string;
  categoryName?: string;
}

export interface SkillEndorseRequestModalProps {
  open: boolean;
  onClose: () => void;
  /** 事前選択するスキルID */
  initialSkillId?: number | null;
  /** 既に読み込み済みのスキル選択肢（省略時はモーダル内で取得） */
  skills?: EndorseSkillOption[];
  /** 既に読み込み済みのユーザースキル一覧（省略時はモーダル内で取得） */
  userSkills?: UserSkillSummary[];
  /** 既に読み込み済みの参画案件（省略時はモーダル内で取得） */
  myProjects?: MyProjectsResponse | null;
  /** 公認申請成功時のコールバック */
  onSubmitted?: (created: SkillEndorsementResponse) => Promise<void> | void;
}

const LEVEL_OPTIONS = [1, 2, 3, 4, 5] as const;

export function SkillEndorseRequestModal({
  open,
  onClose,
  initialSkillId = null,
  skills,
  userSkills,
  myProjects,
  onSubmitted,
}: SkillEndorseRequestModalProps) {
  if (!open) return null;

  return (
    <SkillEndorseRequestModalInner
      key={`endorse-modal-${initialSkillId ?? "any"}`}
      onClose={onClose}
      initialSkillId={initialSkillId}
      skills={skills}
      userSkills={userSkills}
      myProjects={myProjects}
      onSubmitted={onSubmitted}
    />
  );
}

type ModalInnerProps = Omit<SkillEndorseRequestModalProps, "open">;

function SkillEndorseRequestModalInner({
  onClose,
  initialSkillId = null,
  skills: propSkills,
  userSkills: propUserSkills,
  myProjects: propMyProjects,
  onSubmitted,
}: ModalInnerProps) {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [fetchedSkills, setFetchedSkills] = useState<EndorseSkillOption[]>([]);
  const [fetchedUserSkills, setFetchedUserSkills] = useState<UserSkillSummary[]>([]);
  const [fetchedProjects, setFetchedProjects] = useState<MyProjectsResponse | null>(null);
  const [loadingMaster, setLoadingMaster] = useState<boolean>(
    () => !propSkills || !propUserSkills || propMyProjects === undefined
  );

  const skillOptions = propSkills ?? fetchedSkills;
  const effectiveUserSkills = propUserSkills ?? fetchedUserSkills;
  const effectiveProjects = propMyProjects !== undefined ? propMyProjects : fetchedProjects;

  const initialUserSkill = useMemo(() => {
    if (initialSkillId == null) return undefined;
    return effectiveUserSkills.find((s) => s.skill_id === initialSkillId);
  }, [effectiveUserSkills, initialSkillId]);

  const [selectedSkillId, setSelectedSkillId] = useState<string>(() =>
    initialSkillId != null
      ? String(initialSkillId)
      : propSkills && propSkills.length > 0
      ? String(propSkills[0].id)
      : ""
  );
  const [requestedLevel, setRequestedLevel] = useState<number>(
    () => initialUserSkill?.level ?? 1
  );
  const [hasEditedLevel, setHasEditedLevel] = useState(false);
  const [assignmentId, setAssignmentId] = useState<string>("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const needSkills = !propSkills;
    const needUserSkills = !propUserSkills && Boolean(currentUser?.id);
    const needProjects = propMyProjects === undefined && Boolean(currentUser?.id);

    if (!needSkills && !needUserSkills && !needProjects) {
      return;
    }

    async function loadMissing() {
      try {
        const [cats, profile, projects] = await Promise.all([
          needSkills ? fetchSkillCategories() : Promise.resolve(null),
          needUserSkills && currentUser
            ? fetchUserProfile(currentUser.id, currentUser.id)
            : Promise.resolve(null),
          needProjects && currentUser
            ? fetchMyProjectsApi(currentUser.id).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;

        let nextSkills: EndorseSkillOption[] = propSkills ?? [];
        if (cats) {
          nextSkills = cats.flatMap((cat) =>
            cat.skills.map((sk) => ({
              id: sk.id,
              name: sk.name,
              categoryName: cat.name,
            }))
          );
          setFetchedSkills(nextSkills);
        }
        const nextUserSkills = profile?.skills ?? propUserSkills ?? [];
        if (profile) {
          setFetchedUserSkills(nextUserSkills);
        }
        if (projects !== undefined && propMyProjects === undefined) {
          setFetchedProjects(projects);
        }

        const resolvedSkillId =
          initialSkillId != null
            ? String(initialSkillId)
            : nextSkills.length > 0
            ? String(nextSkills[0].id)
            : "";
        if (resolvedSkillId) {
          setSelectedSkillId((prev) => prev || resolvedSkillId);
          if (!hasEditedLevel) {
            const matched = nextUserSkills.find(
              (s) => s.skill_id === Number(resolvedSkillId)
            );
            if (matched) {
              setRequestedLevel(matched.level);
            }
          }
        }
      } catch (err: unknown) {
        if (active) {
          setError(getErrorMessage(err, "スキル情報の読み込みに失敗しました"));
        }
      } finally {
        if (active) {
          setLoadingMaster(false);
        }
      }
    }

    void loadMissing();
    return () => {
      active = false;
    };
  }, [currentUser, propSkills, propUserSkills, propMyProjects, initialSkillId, hasEditedLevel]);

  const selectedSkillSummary = useMemo(() => {
    const idNum = Number(selectedSkillId);
    if (!idNum) return undefined;
    return effectiveUserSkills.find((s) => s.skill_id === idNum);
  }, [effectiveUserSkills, selectedSkillId]);

  const selfLevel = selectedSkillSummary?.level ?? 1;
  const endorsedLevel = selectedSkillSummary?.endorsed_level ?? null;
  const hasPending = selectedSkillSummary?.pending_endorsement_id != null;

  const assignmentOptions = useMemo(() => {
    if (!effectiveProjects) return [] as Array<{ item: ProjectAssignmentItem; groupLabel: string }>;
    const list: Array<{ item: ProjectAssignmentItem; groupLabel: string }> = [];
    for (const item of effectiveProjects.active_assignments || []) {
      list.push({ item, groupLabel: "参画中" });
    }
    for (const item of effectiveProjects.planned_assignments || []) {
      list.push({ item, groupLabel: "参画予定" });
    }
    for (const item of effectiveProjects.ended_assignments || []) {
      list.push({ item, groupLabel: "参画終了" });
    }
    return list;
  }, [effectiveProjects]);

  const handleSkillChange = (nextId: string) => {
    setSelectedSkillId(nextId);
    setError(null);
    const idNum = Number(nextId);
    const matched = effectiveUserSkills.find((s) => s.skill_id === idNum);
    setRequestedLevel(matched?.level ?? 1);
    setHasEditedLevel(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const skillIdNum = Number(selectedSkillId);
    if (!skillIdNum) {
      setError("申請対象のスキルを選択してください。");
      return;
    }

    const trimmedUrl = evidenceUrl.trim();
    if (trimmedUrl && !/^https?:\/\/\S+$/i.test(trimmedUrl)) {
      setError("証跡URLは http:// または https:// から始まる有効なURLを入力してください。");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createSkillEndorsementApi({
        skill_id: skillIdNum,
        requested_level: requestedLevel,
        evidence_note: evidenceNote.trim() || null,
        evidence_url: trimmedUrl || null,
        assignment_id: assignmentId ? Number(assignmentId) : null,
      });
      showToast(
        `「${created.skill_name} (Lv.${created.requested_level})」のスキル公認を申請しました`,
        "success"
      );
      await onSubmitted?.(created);
      onClose();
    } catch (err: unknown) {
      const message = getErrorMessage(err, "スキル公認の申請に失敗しました");
      setError(message);
      showToast(message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>スキル公認を申請する</span>
        </span>
      }
      subtitle="自己評価レベルと業務実績・証跡を添えて、上長またはメンターに公認レビューを依頼します。"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* スキル選択 */}
        <div>
          <label
            htmlFor="endorse-skill-select"
            className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            申請スキル <span className="text-rose-500">*</span>
          </label>
          <select
            id="endorse-skill-select"
            value={selectedSkillId}
            onChange={(e) => handleSkillChange(e.target.value)}
            disabled={loadingMaster || submitting}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
          >
            <option value="">
              {loadingMaster ? "スキル一覧を読み込み中..." : "-- スキルを選択 --"}
            </option>
            {skillOptions.map((sk) => (
              <option key={sk.id} value={sk.id}>
                {sk.categoryName ? `[${sk.categoryName}] ${sk.name}` : sk.name}
              </option>
            ))}
          </select>
        </div>

        {/* 現在自己評価Lv・公認状況サマリ */}
        {selectedSkillId && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  現在の自己評価:
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-600 text-white font-bold text-xs">
                  Lv.{selfLevel}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  ({selectedSkillSummary?.total_point ?? 0} pt)
                </span>
              </div>

              <div>
                {endorsedLevel != null ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <Award className="w-3 h-3" />
                    <span>現在の公認: Lv.{endorsedLevel}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    未公認
                  </span>
                )}
              </div>
            </div>

            {hasPending && (
              <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-2 rounded-lg">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  このスキルには現在「公認申請中」のリクエストがあります（重複申請はできません）。
                </span>
              </div>
            )}
          </div>
        )}

        {/* 申請レベル */}
        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            申請レベル（Lv.1〜5） <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-5 gap-2">
            {LEVEL_OPTIONS.map((lv) => {
              const active = requestedLevel === lv;
              return (
                <button
                  key={lv}
                  type="button"
                  onClick={() => {
                    setRequestedLevel(lv);
                    setHasEditedLevel(true);
                  }}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  Lv.{lv}
                  {lv === selfLevel && (
                    <span className="block text-[9px] font-normal opacity-80">自己評価</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 関連参画案件（任意） */}
        <div>
          <label
            htmlFor="endorse-assignment-select"
            className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            <Briefcase className="w-3.5 h-3.5 text-slate-400" />
            <span>関連する参画案件（任意）</span>
          </label>
          <select
            id="endorse-assignment-select"
            value={assignmentId}
            onChange={(e) => setAssignmentId(e.target.value)}
            disabled={loadingMaster || submitting}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
          >
            <option value="">-- 案件を紐付けない --</option>
            {assignmentOptions.map(({ item, groupLabel }) => (
              <option key={item.id} value={item.id}>
                [{groupLabel}] {item.project_name}
                {item.role_name ? `（${item.role_name}）` : ""}
              </option>
            ))}
          </select>
        </div>

        {/* 証跡メモ */}
        <div>
          <label
            htmlFor="endorse-evidence-note"
            className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            <span>証跡・実績メモ（任意）</span>
          </label>
          <textarea
            id="endorse-evidence-note"
            rows={3}
            value={evidenceNote}
            onChange={(e) => setEvidenceNote(e.target.value)}
            placeholder="担当した設計・実装・顧客折衝・課題解決など、公認判断の根拠となる実績を記載してください。"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* 証跡URL（任意） */}
        <div>
          <label
            htmlFor="endorse-evidence-url"
            className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            <Link2 className="w-3.5 h-3.5 text-slate-400" />
            <span>証跡URL（PR・社内記事・成果物リンク等、任意）</span>
          </label>
          <input
            id="endorse-evidence-url"
            type="url"
            value={evidenceUrl}
            onChange={(e) => setEvidenceUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* フッターボタン */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            キャンセル
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedSkillId || hasPending}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? "申請中..." : "公認を申請する"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
export default SkillEndorseRequestModal;
