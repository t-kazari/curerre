"use client";

import React, { useEffect, useId, useState, useMemo } from "react";
import {
  MasterOptionItem,
  MemberUtilizationSummary,
  ProjectAssignmentItem,
  ProjectItem,
  createProjectAssignmentApi,
  fetchMasterOptions,
  updateProjectAssignmentApi,
} from "@/lib/api";
import { Modal } from "@/components/ui";
import {
  ASSIGNMENT_STATUS_META,
  CONTRACT_TYPE_META,
  PROJECT_PHASE_GROUPS,
} from "./projectConstants";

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
import { AlertTriangle, AlertCircle, UserPlus, Save } from "lucide-react";

interface AssignmentFormModalProps {
  isOpen: boolean;
  project: ProjectItem | null;
  initialAssignment: ProjectAssignmentItem | null;
  memberUtilizations: MemberUtilizationSummary[];
  viewerId: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export default function AssignmentFormModal({
  isOpen,
  project,
  initialAssignment,
  memberUtilizations,
  viewerId,
  onClose,
  onSaved,
}: AssignmentFormModalProps) {
  if (!isOpen || !project) return null;
  return (
    <AssignmentFormModalInner
      key={`${project.id}-${initialAssignment ? `edit-${initialAssignment.id}` : "new"}`}
      isOpen={isOpen}
      project={project}
      initialAssignment={initialAssignment}
      memberUtilizations={memberUtilizations}
      viewerId={viewerId}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

interface AssignmentFormModalInnerProps extends Omit<AssignmentFormModalProps, "project"> {
  project: ProjectItem;
}

function AssignmentFormModalInner({
  isOpen,
  project,
  initialAssignment,
  memberUtilizations,
  viewerId,
  onClose,
  onSaved,
}: AssignmentFormModalInnerProps) {
  const isEdit = Boolean(initialAssignment);
  const idPrefix = useId();
  const userIdAttr = `${idPrefix}-user`;
  const statusId = `${idPrefix}-status`;
  const allocationId = `${idPrefix}-allocation`;
  const startDateId = `${idPrefix}-start-date`;
  const endDateId = `${idPrefix}-end-date`;
  const roleNameId = `${idPrefix}-role-name`;
  const roleListId = `${idPrefix}-role-options`;
  const phasesLabelId = `${idPrefix}-phases-label`;
  const billingPriceId = `${idPrefix}-billing-price`;
  const costPriceId = `${idPrefix}-cost-price`;
  const workMemoId = `${idPrefix}-work-memo`;

  const [userId, setUserId] = useState<string>(() =>
    initialAssignment
      ? String(initialAssignment.user_id)
      : memberUtilizations[0]
      ? String(memberUtilizations[0].user_id)
      : ""
  );
  const [status, setStatus] = useState(() => initialAssignment?.status || "active");
  const [allocationPct, setAllocationPct] = useState<number>(
    () => initialAssignment?.allocation_percentage ?? 100
  );
  const [roleName, setRoleName] = useState(() => initialAssignment?.role_name || "");
  const [phases, setPhases] = useState<string[]>(() =>
    initialAssignment ? initialAssignment.phases || [] : []
  );
  const [startDate, setStartDate] = useState(() =>
    initialAssignment
      ? initialAssignment.start_date || ""
      : project.start_date || new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    initialAssignment ? initialAssignment.end_date || "" : project.end_date || ""
  );
  const [billingPrice, setBillingPrice] = useState(() =>
    initialAssignment &&
    initialAssignment.billing_unit_price !== null &&
    initialAssignment.billing_unit_price !== undefined
      ? String(initialAssignment.billing_unit_price)
      : ""
  );
  const [costPrice, setCostPrice] = useState(() =>
    initialAssignment &&
    initialAssignment.cost_unit_price !== null &&
    initialAssignment.cost_unit_price !== undefined
      ? String(initialAssignment.cost_unit_price)
      : ""
  );
  const [workMemo, setWorkMemo] = useState(() => initialAssignment?.work_memo || "");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phaseOptions, setPhaseOptions] = useState<MasterOptionItem[]>([]);
  const [roleOptions, setRoleOptions] = useState<MasterOptionItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      fetchMasterOptions("project_phase"),
      fetchMasterOptions("project_role"),
    ]).then(([phaseRes, roleRes]) => {
      if (cancelled) return;
      if (phaseRes.status === "fulfilled") setPhaseOptions(phaseRes.value);
      if (roleRes.status === "fulfilled") setRoleOptions(roleRes.value);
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
  const extraSelectedPhases = useMemo(
    () => phases.filter((ph) => !knownPhases.has(ph)),
    [phases, knownPhases]
  );
  const roleSuggestions = useMemo(() => {
    const labels = new Set(roleOptions.map((o) => o.label).filter(Boolean));
    const current = roleName.trim();
    if (current) labels.add(current);
    return Array.from(labels);
  }, [roleOptions, roleName]);

  const selectedMember = useMemo(
    () => memberUtilizations.find((m) => String(m.user_id) === userId) || null,
    [memberUtilizations, userId]
  );

  const projectedTotalPct = useMemo(() => {
    if (!selectedMember) return 0;
    let base = selectedMember.total_allocation_pct;
    if (isEdit && initialAssignment && initialAssignment.status === "active") {
      base -= initialAssignment.allocation_percentage;
    }
    return base + (status === "active" ? Number(allocationPct || 0) : 0);
  }, [selectedMember, isEdit, initialAssignment, status, allocationPct]);

  const togglePhase = (phase: string) => {
    setPhases((prev) =>
      prev.includes(phase) ? prev.filter((p) => p !== phase) : [...prev, phase]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      setError("アサインするメンバーを選択してください。");
      return;
    }
    if (!startDate) {
      setError("参画開始日を入力してください。");
      return;
    }
    if (endDate && endDate < startDate) {
      setError("参画終了日は開始日以降を指定してください。");
      return;
    }

    const parsedBilling = billingPrice.trim() ? Number(billingPrice.trim()) : null;
    const parsedCost = costPrice.trim() ? Number(costPrice.trim()) : null;

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit && initialAssignment) {
        await updateProjectAssignmentApi(
          initialAssignment.id,
          {
            status,
            allocation_percentage: Number(allocationPct),
            role_name: roleName.trim() || null,
            phases,
            start_date: startDate,
            end_date: endDate || null,
            billing_unit_price: parsedBilling,
            cost_unit_price: parsedCost,
            work_memo: workMemo.trim() || null,
          },
          viewerId
        );
      } else {
        await createProjectAssignmentApi(
          project.id,
          {
            user_id: Number(userId),
            status,
            allocation_percentage: Number(allocationPct),
            role_name: roleName.trim() || null,
            phases,
            start_date: startDate,
            end_date: endDate || null,
            billing_unit_price: parsedBilling,
            cost_unit_price: parsedCost,
            work_memo: workMemo.trim() || null,
          },
          viewerId
        );
      }
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "アサイン情報の保存に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  const contractHint = CONTRACT_TYPE_META[project.contract_type]?.priceHint || "";

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="xl"
      title={isEdit ? "メンバーアサインの編集" : "現場・案件へメンバーをアサイン"}
      subtitle={
        <>
          対象案件:{" "}
          <span className="font-bold text-indigo-600 dark:text-indigo-400">
            {project.name}
          </span>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* メンバー選択 ＆ 稼働率試算 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={userIdAttr} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                メンバー <span className="text-rose-500">*</span>
              </label>
              <select
                id={userIdAttr}
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={isEdit}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                {memberUtilizations.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.user_name}（現在稼働 {m.total_allocation_pct}% / {m.department || m.role}）
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor={statusId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  参画ステータス
                </label>
                <select
                  id={statusId}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  {Object.entries(ASSIGNMENT_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={allocationId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  稼働率（%）
                </label>
                <input
                  id={allocationId}
                  type="number"
                  min={0}
                  max={200}
                  step={5}
                  value={allocationPct}
                  onChange={(e) => setAllocationPct(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {selectedMember && (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                projectedTotalPct > 100
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                  : "bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900 text-indigo-800 dark:text-indigo-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {projectedTotalPct > 100 && <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />}
                <span>
                  反映後の合算稼働率（{selectedMember.user_name}）:{" "}
                  <strong>{projectedTotalPct}%</strong>
                  {projectedTotalPct > 100 && "（※100%を超過する過負荷アサインになります）"}
                </span>
              </div>
              <span className="text-[11px] opacity-80">
                既存稼働: {selectedMember.total_allocation_pct}%
              </span>
            </div>
          )}

          {/* 期間・役割 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor={startDateId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                参画開始日 <span className="text-rose-500">*</span>
              </label>
              <input
                id={startDateId}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor={endDateId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                終了予定日
              </label>
              <input
                id={endDateId}
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor={roleNameId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                現場での役割
              </label>
              <input
                id={roleNameId}
                type="text"
                list={roleListId}
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="例: SE / PM / 営業担当 / 企画推進"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <datalist id={roleListId}>
                {roleSuggestions.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
            </div>
          </div>

          {/* 担当フェーズ */}
          <div>
            <p id={phasesLabelId} className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
              担当フェーズ（複数選択可）
            </p>
            <div role="group" aria-labelledby={phasesLabelId} className="space-y-2.5">
              {phaseGroups.map((group) => (
                <div key={group.key}>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {group.label}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.phases.map((ph) => {
                      const active = phases.includes(ph);
                      return (
                        <button
                          key={ph}
                          type="button"
                          onClick={() => togglePhase(ph)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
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
              {extraSelectedPhases.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    その他・既存設定
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {extraSelectedPhases.map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => togglePhase(ph)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer bg-indigo-600 text-white border-indigo-600"
                      >
                        {ph}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 金額（単価・原価） */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
              💡 {contractHint}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor={billingPriceId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  月額請求単価（100%換算・円・任意）
                </label>
                <input
                  id={billingPriceId}
                  type="number"
                  min={0}
                  step={10000}
                  value={billingPrice}
                  onChange={(e) => setBillingPrice(e.target.value)}
                  placeholder="SES/派遣時 例: 850000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor={costPriceId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  月額想定原価（100%換算・円・任意）
                </label>
                <input
                  id={costPriceId}
                  type="number"
                  min={0}
                  step={10000}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="例: 580000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* 業務メモ */}
          <div>
            <label htmlFor={workMemoId} className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              担当業務メモ（本人も編集可・業務経歴書取込に使用）
            </label>
            <textarea
              id={workMemoId}
              rows={2}
              value={workMemo}
              onChange={(e) => setWorkMemo(e.target.value)}
              placeholder="担当モジュールや成果の概要など"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isEdit ? <Save className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              <span>{submitting ? "保存中..." : isEdit ? "アサインを更新" : "アサインする"}</span>
            </button>
          </div>
      </form>
    </Modal>
  );
}
