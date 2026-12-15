"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CareerProjectItem, MasterOptionItem, fetchMasterOptions } from "@/lib/api";
import {
  calculateMonthsInclusive,
  formatMonthsJa,
} from "@/lib/careerCalc";
import { PROJECT_PHASE_GROUPS } from "@/components/projects/projectConstants";

interface PhaseGroupView {
  key: string;
  label: string;
  phases: string[];
}

const GROUP_PILL_STYLES = [
  {
    active: "bg-indigo-600 text-white border-indigo-600",
    inactive:
      "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300",
  },
  {
    active: "bg-sky-600 text-white border-sky-600",
    inactive:
      "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-300",
  },
  {
    active: "bg-purple-600 text-white border-purple-600",
    inactive:
      "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-300",
  },
] as const;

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
import {
  Briefcase,
  Plus,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  Link2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

interface ProjectHistoryEditorProps {
  projects: CareerProjectItem[];
  onChange: (next: CareerProjectItem[]) => void;
}

function getCurrentYm(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function ProjectHistoryEditor({
  projects,
  onChange,
}: ProjectHistoryEditorProps) {
  const [customPhaseInputs, setCustomPhaseInputs] = useState<Record<number, string>>({});
  const [deleteTargetIndex, setDeleteTargetIndex] = useState<number | null>(null);
  const [phaseOptions, setPhaseOptions] = useState<MasterOptionItem[]>([]);
  const [industryOptions, setIndustryOptions] = useState<MasterOptionItem[]>([]);
  const [roleOptions, setRoleOptions] = useState<MasterOptionItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      fetchMasterOptions("project_phase"),
      fetchMasterOptions("industry"),
      fetchMasterOptions("project_role"),
    ]).then(([phaseRes, industryRes, roleRes]) => {
      if (cancelled) return;
      if (phaseRes.status === "fulfilled") setPhaseOptions(phaseRes.value);
      if (industryRes.status === "fulfilled") setIndustryOptions(industryRes.value);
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

  const reindex = (list: CareerProjectItem[]): CareerProjectItem[] =>
    list.map((p, idx) => ({ ...p, sort_order: idx }));

  const handleAddProject = () => {
    const newItem: CareerProjectItem = {
      sort_order: 0,
      start_ym: getCurrentYm(),
      end_ym: null,
      industry: "",
      project_title: "",
      project_summary: "",
      environment: "",
      languages_tools: "",
      role_name: "",
      team_size: "",
      phases: [],
    };
    setCustomPhaseInputs({});
    // 最新が上（先頭追加）
    onChange(reindex([newItem, ...projects]));
  };

  const handleDuplicate = (index: number) => {
    const source = projects[index];
    const copied: CareerProjectItem = {
      ...source,
      id: undefined,
      source_assignment_id: null,
      phases: [...(source.phases || [])],
    };
    const next = [...projects];
    next.splice(index + 1, 0, copied);
    setCustomPhaseInputs({});
    onChange(reindex(next));
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= projects.length) return;
    const next = [...projects];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCustomPhaseInputs({});
    onChange(reindex(next));
  };

  const handleRemove = (index: number) => {
    setDeleteTargetIndex(index);
  };

  const confirmRemove = () => {
    if (deleteTargetIndex === null) return;
    setCustomPhaseInputs({});
    onChange(reindex(projects.filter((_, i) => i !== deleteTargetIndex)));
    setDeleteTargetIndex(null);
  };

  const updateProject = (index: number, patch: Partial<CareerProjectItem>) => {
    onChange(projects.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const togglePhase = (index: number, phase: string) => {
    const current = projects[index].phases || [];
    const exists = current.includes(phase);
    const nextPhases = exists
      ? current.filter((p) => p !== phase)
      : [...current, phase];
    updateProject(index, { phases: nextPhases });
  };

  const handleAddCustomPhase = (index: number) => {
    const val = (customPhaseInputs[index] || "").trim();
    if (!val) return;
    const current = projects[index].phases || [];
    if (!current.includes(val)) {
      updateProject(index, { phases: [...current, val] });
    }
    setCustomPhaseInputs((prev) => ({ ...prev, [index]: "" }));
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>業務経歴明細（シート2・最新が上）</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            直近の業務から順に表示されます。技術欄はすべて任意のため、営業・企画・バックオフィス等の経歴もそのまま記載できます。
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddProject}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>経歴を追加</span>
        </button>
      </div>

      {/* 機密保護の注意書き */}
      <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>
          客先提出を想定し、業務内容欄には<strong>具体的な顧客企業名・機密プロジェクト固有名称は伏せて</strong>（「大手製造業向け基幹システム刷新」など）記載してください。
        </span>
      </div>

      {projects.length === 0 ? (
        <div className="text-center py-10 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-3">
          <Briefcase className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            まだ業務経歴が登録されていません。「経歴を追加」ボタンから最新の担当業務を登録しましょう。
          </p>
          <button
            type="button"
            onClick={handleAddProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>最初の経歴を追加する</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {projects.map((proj, index) => {
            const isOngoing = !proj.end_ym;
            const isDateReversed = Boolean(
              proj.start_ym && proj.end_ym && proj.end_ym < proj.start_ym
            );
            const durationMonths = isDateReversed
              ? null
              : calculateMonthsInclusive(proj.start_ym, proj.end_ym);
            const customPhases = (proj.phases || []).filter((p) => !knownPhases.has(p));

            return (
              <div
                key={proj.id ?? `new-${index}`}
                className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                  isDateReversed
                    ? "border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/15"
                    : "border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"
                }`}
              >
                {/* カードヘッダー */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white text-xs font-mono font-bold">
                      No.{index + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {proj.project_title?.trim() || proj.industry?.trim() || "新規業務経歴"}
                    </span>
                    {proj.source_assignment_id != null && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md"
                        title="参画案件と連携済み（再取り込み時は重複せず差分更新されます）"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>案件連携済み</span>
                      </span>
                    )}
                    {isDateReversed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2 py-0.5 rounded-md">
                        <AlertTriangle className="w-3 h-3" />
                        <span>終了年月は開始年月以降を指定してください</span>
                      </span>
                    ) : (
                      durationMonths !== null &&
                      durationMonths > 0 && (
                        <span className="text-[11px] font-mono font-bold bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md">
                          稼働 {formatMonthsJa(durationMonths)}
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(index, -1)}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      title="上へ移動"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(index, 1)}
                      disabled={index === projects.length - 1}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      title="下へ移動"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(index)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                      title="この経歴を複製"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(index)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="この経歴を削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 期間・業種・案件名 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      開始年月 <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="month"
                      required
                      value={proj.start_ym || ""}
                      onChange={(e) => updateProject(index, { start_ym: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        終了年月
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isOngoing}
                          onChange={(e) =>
                            updateProject(index, {
                              end_ym: e.target.checked ? null : proj.start_ym || getCurrentYm(),
                            })
                          }
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>現在参画中</span>
                      </label>
                    </div>
                    <input
                      type="month"
                      disabled={isOngoing}
                      value={proj.end_ym || ""}
                      onChange={(e) => updateProject(index, { end_ym: e.target.value || null })}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      業種・領域
                    </label>
                    <input
                      type="text"
                      list="career-industry-options"
                      value={proj.industry || ""}
                      onChange={(e) => updateProject(index, { industry: e.target.value })}
                      placeholder="例: 金融 / 製造 / SaaS / 人事"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      案件名・プロジェクト名（任意）
                    </label>
                    <input
                      type="text"
                      value={proj.project_title || ""}
                      onChange={(e) => updateProject(index, { project_title: e.target.value })}
                      placeholder="例: EC基盤クラウド移行"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* 業務内容 */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    業務内容・実績 <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={proj.project_summary || ""}
                    onChange={(e) => updateProject(index, { project_summary: e.target.value })}
                    placeholder="担当した役割・課題・具体的な取り組み・定量的な成果などを記載してください..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* 役割・規模・技術環境（すべて任意・全職種対応） */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      ポジション・役割（任意）
                    </label>
                    <input
                      type="text"
                      list="career-role-options"
                      value={proj.role_name || ""}
                      onChange={(e) => updateProject(index, { role_name: e.target.value })}
                      placeholder="例: PL / リードエンジニア / 営業主担当"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      チーム規模（任意）
                    </label>
                    <input
                      type="text"
                      value={proj.team_size || ""}
                      onChange={(e) => updateProject(index, { team_size: e.target.value })}
                      placeholder="例: 8名（うち自チーム4名）"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      環境・プラットフォーム・DB（任意）
                    </label>
                    <input
                      type="text"
                      value={proj.environment || ""}
                      onChange={(e) => updateProject(index, { environment: e.target.value })}
                      placeholder="例: GCP / Cloud Run / PostgreSQL"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      言語・ツール・手法（任意）
                    </label>
                    <input
                      type="text"
                      value={proj.languages_tools || ""}
                      onChange={(e) => updateProject(index, { languages_tools: e.target.value })}
                      placeholder="例: TypeScript, Python / Salesforce, Excel"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* 担当工程・役割チップ（IT / 非IT プリセット＋自由入力） */}
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    担当工程・役割（任意・複数選択可）
                  </div>

                  <div className="space-y-2">
                    {phaseGroups.map((group, groupIdx) => {
                      const style = GROUP_PILL_STYLES[groupIdx % GROUP_PILL_STYLES.length];
                      return (
                        <div key={group.key} className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400 mr-1">
                            {group.label}:
                          </span>
                          {group.phases.map((phase) => {
                            const active = (proj.phases || []).includes(phase);
                            return (
                              <button
                                key={phase}
                                type="button"
                                onClick={() => togglePhase(index, phase)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  active ? style.active : style.inactive
                                }`}
                              >
                                {phase}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}

                    {/* 自由追加・既存設定チップ */}
                    {customPhases.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-400 mr-1">
                          自由追加・既存設定:
                        </span>
                        {customPhases.map((phase) => (
                          <span
                            key={phase}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-600 text-white"
                          >
                            <span>{phase}</span>
                            <button
                              type="button"
                              onClick={() => togglePhase(index, phase)}
                              className="hover:opacity-80 cursor-pointer"
                              aria-label={`${phase}を削除`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* 自由工程入力 */}
                    <div className="flex items-center gap-2 max-w-xs pt-0.5">
                      <input
                        type="text"
                        value={customPhaseInputs[index] || ""}
                        onChange={(e) =>
                          setCustomPhaseInputs((prev) => ({ ...prev, [index]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomPhase(index);
                          }
                        }}
                        placeholder="その他の担当役割を自由追加..."
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomPhase(index)}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        追加
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteTargetIndex !== null}
        onClose={() => setDeleteTargetIndex(null)}
        onConfirm={confirmRemove}
        title="業務経歴を削除しますか？"
        description={
          deleteTargetIndex !== null
            ? `No.${deleteTargetIndex + 1} の業務経歴を削除します。この操作は保存前であれば画面更新で戻せますが、現在の編集リストからは除外されます。`
            : undefined
        }
        confirmLabel="削除する"
        variant="danger"
      />

      <datalist id="career-industry-options">
        {industryOptions.map((opt) => (
          <option key={opt.id} value={opt.label} />
        ))}
      </datalist>
      <datalist id="career-role-options">
        {roleOptions.map((opt) => (
          <option key={opt.id} value={opt.label} />
        ))}
      </datalist>
    </div>
  );
}
