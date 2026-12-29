"use client";

import React, { useId, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Edit3,
  Filter,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  Modal,
  type BadgeVariant,
} from "@/components/ui";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import type {
  CourseDetail,
  GoalCategory,
  GoalKeyResultItem,
  GoalStatus,
  Skill,
  UserGoalCreatePayload,
  UserGoalResponse,
  UserGoalUpdatePayload,
} from "@/lib/api";

interface GoalsTabProps {
  goals: UserGoalResponse[];
  skills: Skill[];
  courses: CourseDetail[];
  loading?: boolean;
  memberName: string;
  onCreateGoal: (payload: UserGoalCreatePayload) => Promise<UserGoalResponse>;
  onUpdateGoal: (
    goalId: number,
    payload: UserGoalUpdatePayload,
    successMessage?: string
  ) => Promise<UserGoalResponse>;
  onDeleteGoal: (goalId: number) => Promise<void>;
}

const CATEGORY_META: Record<GoalCategory, { label: string; variant: BadgeVariant }> = {
  skill: { label: "スキル", variant: "info" },
  career: { label: "キャリア", variant: "purple" },
  project: { label: "案件・業務", variant: "success" },
  other: { label: "その他", variant: "default" },
};

const STATUS_META: Record<
  GoalStatus,
  { label: string; variant: BadgeVariant; selectClassName: string }
> = {
  not_started: {
    label: "未着手",
    variant: "default",
    selectClassName:
      "border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
  },
  in_progress: {
    label: "進行中",
    variant: "info",
    selectClassName:
      "border-sky-200/80 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300",
  },
  achieved: {
    label: "達成",
    variant: "success",
    selectClassName:
      "border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300",
  },
  paused: {
    label: "保留",
    variant: "warning",
    selectClassName:
      "border-amber-200/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300",
  },
};

const PERIOD_PRESETS = ["2026 Q4", "2027 Q1", "2026 下期", "2027 上期"];

interface GoalFormState {
  period_label: string;
  title: string;
  description: string;
  category: GoalCategory;
  status: GoalStatus;
  progress_pct: number;
  due_date: string;
  target_skill_id: string;
  target_course_id: string;
  key_results: GoalKeyResultItem[];
}

function createEmptyGoalForm(): GoalFormState {
  return {
    period_label: "2026 Q4",
    title: "",
    description: "",
    category: "skill",
    status: "in_progress",
    progress_pct: 0,
    due_date: "",
    target_skill_id: "",
    target_course_id: "",
    key_results: [],
  };
}

export function GoalsTab({
  goals,
  skills,
  courses,
  loading = false,
  memberName,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
}: GoalsTabProps) {
  const { showToast } = useToast();

  const periodLabelId = useId();
  const categoryId = useId();
  const statusId = useId();
  const titleId = useId();
  const descriptionId = useId();
  const dueDateId = useId();
  const targetSkillId = useId();
  const targetCourseId = useId();
  const progressPctId = useId();
  const krHeadingId = useId();

  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<UserGoalResponse | null>(null);
  const [form, setForm] = useState<GoalFormState>(createEmptyGoalForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserGoalResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [draftProgress, setDraftProgress] = useState<Record<number, number>>({});
  const [busyGoalId, setBusyGoalId] = useState<number | null>(null);

  const periodOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of goals) {
      if (g.period_label) set.add(g.period_label);
    }
    return Array.from(set);
  }, [goals]);

  const filteredGoals = useMemo(() => {
    return goals.filter((g) => {
      if (periodFilter !== "all" && g.period_label !== periodFilter) return false;
      if (statusFilter !== "all" && g.status !== statusFilter) return false;
      return true;
    });
  }, [goals, periodFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingGoal(null);
    setForm({
      ...createEmptyGoalForm(),
      period_label: periodFilter !== "all" ? periodFilter : "2026 Q4",
    });
    setModalOpen(true);
  };

  const openEditModal = (goal: UserGoalResponse) => {
    setEditingGoal(goal);
    setForm({
      period_label: goal.period_label,
      title: goal.title,
      description: goal.description ?? "",
      category: goal.category,
      status: goal.status,
      progress_pct: goal.progress_pct,
      due_date: goal.due_date ?? "",
      target_skill_id: goal.target_skill_id ? String(goal.target_skill_id) : "",
      target_course_id: goal.target_course_id ? String(goal.target_course_id) : "",
      key_results: goal.key_results.map((kr) => ({ ...kr })),
    });
    setModalOpen(true);
  };

  const handleAddKeyResult = () => {
    setForm((prev) => ({
      ...prev,
      key_results: [
        ...prev.key_results,
        { title: "", current: 0, target: 1, unit: "件", done: false },
      ],
    }));
  };

  const handleRemoveKeyResult = (index: number) => {
    setForm((prev) => ({
      ...prev,
      key_results: prev.key_results.filter((_, idx) => idx !== index),
    }));
  };

  const handleUpdateKeyResultField = <K extends keyof GoalKeyResultItem>(
    index: number,
    field: K,
    value: GoalKeyResultItem[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      key_results: prev.key_results.map((kr, idx) =>
        idx === index ? { ...kr, [field]: value } : kr
      ),
    }));
  };

  const handleApplyKrProgress = () => {
    const validKrs = form.key_results.filter((kr) => kr.title.trim().length > 0);
    if (validKrs.length === 0) return;
    const doneCount = validKrs.filter((kr) => kr.done).length;
    const pct = Math.round((doneCount / validKrs.length) * 100);
    setForm((prev) => ({
      ...prev,
      progress_pct: pct,
      status: pct === 100 ? "achieved" : prev.status === "not_started" && pct > 0 ? "in_progress" : prev.status,
    }));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.period_label.trim()) {
      showToast("対象期（例: 2026 Q4）を入力してください。", "error");
      return;
    }
    if (!form.title.trim()) {
      showToast("目標タイトルを入力してください。", "error");
      return;
    }

    const cleanedKrs = form.key_results
      .map((kr) => ({
        title: kr.title.trim(),
        current: Number.isFinite(kr.current) ? kr.current : 0,
        target: Number.isFinite(kr.target) && kr.target > 0 ? kr.target : 1,
        unit: kr.unit.trim() || "件",
        done: Boolean(kr.done),
      }))
      .filter((kr) => kr.title.length > 0);

    const payload: UserGoalCreatePayload = {
      period_label: form.period_label.trim(),
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      status: form.status,
      progress_pct: Math.min(100, Math.max(0, Math.round(form.progress_pct))),
      due_date: form.due_date || null,
      target_skill_id: form.target_skill_id ? Number(form.target_skill_id) : null,
      target_course_id: form.target_course_id ? Number(form.target_course_id) : null,
      key_results: cleanedKrs,
    };

    setSaving(true);
    try {
      if (editingGoal) {
        await onUpdateGoal(editingGoal.id, payload);
      } else {
        await onCreateGoal(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "目標の保存に失敗しました。"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleKrOnCard = async (goal: UserGoalResponse, krIndex: number) => {
    const updatedKrs = goal.key_results.map((kr, idx) =>
      idx === krIndex ? { ...kr, done: !kr.done } : kr
    );
    const doneCount = updatedKrs.filter((kr) => kr.done).length;
    const nextProgress =
      updatedKrs.length > 0
        ? Math.round((doneCount / updatedKrs.length) * 100)
        : goal.progress_pct;
    const nextStatus: GoalStatus =
      nextProgress === 100
        ? "achieved"
        : goal.status === "achieved"
        ? "in_progress"
        : goal.status === "not_started" && nextProgress > 0
        ? "in_progress"
        : goal.status;

    setBusyGoalId(goal.id);
    try {
      await onUpdateGoal(
        goal.id,
        {
          key_results: updatedKrs,
          progress_pct: nextProgress,
          status: nextStatus,
        },
        "KRチェックを更新しました"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "KRの更新に失敗しました。"), "error");
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleCommitProgressSlider = async (goal: UserGoalResponse) => {
    const nextProgress = draftProgress[goal.id];
    if (nextProgress === undefined || nextProgress === goal.progress_pct) {
      setDraftProgress((prev) => {
        const next = { ...prev };
        delete next[goal.id];
        return next;
      });
      return;
    }

    const nextStatus: GoalStatus =
      nextProgress === 100
        ? "achieved"
        : goal.status === "achieved" && nextProgress < 100
        ? "in_progress"
        : goal.status === "not_started" && nextProgress > 0
        ? "in_progress"
        : goal.status;

    setBusyGoalId(goal.id);
    try {
      await onUpdateGoal(
        goal.id,
        { progress_pct: nextProgress, status: nextStatus },
        "進捗率を更新しました"
      );
      setDraftProgress((prev) => {
        const next = { ...prev };
        delete next[goal.id];
        return next;
      });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "進捗率の更新に失敗しました。"), "error");
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleStatusChange = async (goal: UserGoalResponse, nextStatus: GoalStatus) => {
    if (nextStatus === goal.status) return;
    setBusyGoalId(goal.id);
    try {
      await onUpdateGoal(
        goal.id,
        {
          status: nextStatus,
          progress_pct: nextStatus === "achieved" ? 100 : goal.progress_pct,
        },
        "ステータスを更新しました"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "ステータスの更新に失敗しました。"), "error");
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteGoal(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "目標の削除に失敗しました。"), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* フィルタ & 新規作成バー */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-fg-secondary mr-1">
              <Filter className="w-3.5 h-3.5" />
              <span>絞り込み</span>
            </div>
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              aria-label="対象期フィルタ"
              className="px-3 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="all">すべての期 ({goals.length}件)</option>
              {periodOptions.map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="ステータスフィルタ"
              className="px-3 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="all">すべてのステータス</option>
              <option value="not_started">未着手</option>
              <option value="in_progress">進行中</option>
              <option value="achieved">達成</option>
              <option value="paused">保留</option>
            </select>
          </div>

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
          >
            新しい目標を追加
          </Button>
        </CardContent>
      </Card>

      {/* 目標一覧 */}
      {loading && goals.length === 0 ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <Card key={n}>
              <CardContent className="h-36 animate-pulse bg-canvas-subtle/40" />
            </Card>
          ))}
        </div>
      ) : filteredGoals.length === 0 ? (
        <EmptyState
          icon={<Target className="w-5 h-5" />}
          title={
            goals.length === 0
              ? `${memberName}さんの目標はまだ登録されていません`
              : "条件に一致する目標がありません"
          }
          description="OKR形式で目標（Objective）と成果指標（Key Results）、関連スキル・学習コースを設定できます。"
          action={
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              最初の目標を作成する
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredGoals.map((goal) => {
            const categoryMeta = CATEGORY_META[goal.category] ?? CATEGORY_META.other;
            const statusMeta = STATUS_META[goal.status] ?? STATUS_META.in_progress;
            const currentProgress = Math.min(
              100,
              Math.max(0, draftProgress[goal.id] ?? goal.progress_pct)
            );
            const isComplete = currentProgress >= 100;
            const fillColor = isComplete ? "#10b981" : "#6366f1";
            const hasDraftChange =
              draftProgress[goal.id] !== undefined &&
              draftProgress[goal.id] !== goal.progress_pct;
            const isBusy = busyGoalId === goal.id;
            const doneKrCount = goal.key_results.filter((kr) => kr.done).length;

            return (
              <Card key={goal.id}>
                <CardContent className="space-y-4">
                  {/* カードヘッダー */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" size="sm">
                          {goal.period_label}
                        </Badge>
                        <Badge variant={categoryMeta.variant} size="sm">
                          {categoryMeta.label}
                        </Badge>
                        {goal.due_date && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted">
                            <Calendar className="w-3 h-3" />
                            期限: {goal.due_date}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-foreground leading-snug">
                        {goal.title}
                      </h3>
                      {goal.description && (
                        <p className="text-xs text-fg-secondary whitespace-pre-wrap leading-relaxed">
                          {goal.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={goal.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleStatusChange(goal, e.target.value as GoalStatus)
                        }
                        aria-label="目標ステータス変更"
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer disabled:opacity-60 transition-colors ${statusMeta.selectClassName}`}
                      >
                        <option value="not_started">未着手</option>
                        <option value="in_progress">進行中</option>
                        <option value="achieved">達成</option>
                        <option value="paused">保留</option>
                      </select>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(goal)}
                        aria-label="目標を編集"
                        leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        編集
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(goal)}
                        aria-label="目標を削除"
                        className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* 紐付けスキル・コース */}
                  {(goal.target_skill_name || goal.target_course_id) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {goal.target_skill_name && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                          <Sparkles className="w-3 h-3" />
                          <span>紐付けスキル: {goal.target_skill_name}</span>
                        </span>
                      )}
                      {goal.target_course_id && (
                        <Link
                          href={`/courses/${goal.target_course_id}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>
                            紐付けコース:{" "}
                            {goal.target_course_title || `コース #${goal.target_course_id}`}
                          </span>
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  )}

                  {/* 進捗スライダー */}
                  <div className="p-3 rounded-xl bg-canvas-subtle border border-border-subtle space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-fg-secondary">進捗率</span>
                      <span
                        className={`font-extrabold tabular-nums ${
                          isComplete
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-indigo-600 dark:text-indigo-400"
                        }`}
                      >
                        {currentProgress}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        disabled={isBusy}
                        value={currentProgress}
                        aria-label={`${goal.title} の進捗率 (${currentProgress}%)`}
                        onChange={(e) =>
                          setDraftProgress((prev) => ({
                            ...prev,
                            [goal.id]: Number(e.target.value),
                          }))
                        }
                        onMouseUp={() => void handleCommitProgressSlider(goal)}
                        onTouchEnd={() => void handleCommitProgressSlider(goal)}
                        onKeyUp={() => void handleCommitProgressSlider(goal)}
                        style={{
                          background: `linear-gradient(to right, ${fillColor} 0%, ${fillColor} ${currentProgress}%, var(--border-highlight) ${currentProgress}%, var(--border-highlight) 100%)`,
                        }}
                        className={`flex-1 h-2.5 appearance-none rounded-full cursor-pointer disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:shadow-sm ${
                          isComplete
                            ? "[&::-webkit-slider-thumb]:border-emerald-500 [&::-moz-range-thumb]:border-emerald-500"
                            : "[&::-webkit-slider-thumb]:border-indigo-600 dark:[&::-webkit-slider-thumb]:border-indigo-400 [&::-moz-range-thumb]:border-indigo-600 dark:[&::-moz-range-thumb]:border-indigo-400"
                        }`}
                      />
                      {hasDraftChange && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={isBusy}
                          onClick={() => void handleCommitProgressSlider(goal)}
                        >
                          反映
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Key Results チェックリスト */}
                  {goal.key_results.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-fg-muted">
                        <span>Key Results (成果指標)</span>
                        <span>
                          {doneKrCount} / {goal.key_results.length} 完了
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {goal.key_results.map((kr, idx) => (
                          <button
                            key={`${goal.id}-kr-${idx}`}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleKrOnCard(goal, idx)}
                            className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-border-subtle bg-surface-card hover:bg-canvas-subtle transition-colors text-left cursor-pointer disabled:opacity-60"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              {kr.done ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-fg-muted shrink-0" />
                              )}
                              <span
                                className={`text-xs font-medium truncate ${
                                  kr.done
                                    ? "line-through text-fg-muted"
                                    : "text-foreground"
                                }`}
                              >
                                {kr.title}
                              </span>
                            </span>
                            <span className="text-[11px] font-mono font-semibold text-fg-secondary shrink-0">
                              {kr.current} / {kr.target} {kr.unit}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* メタ情報 */}
                  <div className="flex items-center justify-between text-[11px] text-fg-muted pt-1 border-t border-border-subtle">
                    <span>作成者: {goal.created_by_name || "-"}</span>
                    <span>更新: {goal.updated_at.slice(0, 10)}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* 目標 作成・編集モーダル */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="xl"
        title={editingGoal ? "目標 (OKR) を編集" : "新しい目標 (OKR) を追加"}
        subtitle={`${memberName}さんの成長目標・成果指標・学習連携を設定します`}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              キャンセル
            </Button>
            <Button
              type="submit"
              form="goal-form"
              variant="primary"
              size="sm"
              loading={saving}
            >
              {editingGoal ? "変更を保存" : "目標を作成"}
            </Button>
          </>
        }
      >
        <form id="goal-form" onSubmit={(e) => void handleSubmitForm(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={periodLabelId} className="block text-xs font-bold text-foreground">
                対象期 <span className="text-rose-500">*</span>
              </label>
              <input
                id={periodLabelId}
                type="text"
                required
                value={form.period_label}
                onChange={(e) => setForm((p) => ({ ...p, period_label: e.target.value }))}
                placeholder="例: 2026 Q4"
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <div className="flex flex-wrap gap-1">
                {PERIOD_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, period_label: preset }))}
                    className="px-2 py-0.5 rounded-md bg-canvas-subtle hover:bg-border-subtle text-[10px] font-semibold text-fg-secondary cursor-pointer transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label htmlFor={categoryId} className="block text-xs font-bold text-foreground">カテゴリ</label>
                <select
                  id={categoryId}
                  value={form.category}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, category: e.target.value as GoalCategory }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                >
                  <option value="skill">スキル</option>
                  <option value="career">キャリア</option>
                  <option value="project">案件・業務</option>
                  <option value="other">その他</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor={statusId} className="block text-xs font-bold text-foreground">ステータス</label>
                <select
                  id={statusId}
                  value={form.status}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, status: e.target.value as GoalStatus }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                >
                  <option value="not_started">未着手</option>
                  <option value="in_progress">進行中</option>
                  <option value="achieved">達成</option>
                  <option value="paused">保留</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={titleId} className="block text-xs font-bold text-foreground">
              目標タイトル (Objective) <span className="text-rose-500">*</span>
            </label>
            <input
              id={titleId}
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="例: Cloud Run 本番運用の標準化 / 提案書テンプレート整備による営業効率化"
              className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={descriptionId} className="block text-xs font-bold text-foreground">詳細メモ</label>
            <textarea
              id={descriptionId}
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="背景・達成イメージ・期待値などを記入（例: 月次締め工数削減・顧客フォロー標準化・技術習得など）"
              className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={dueDateId} className="block text-xs font-bold text-foreground">目標期限</label>
              <input
                id={dueDateId}
                type="date"
                value={form.due_date}
                onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={targetSkillId} className="block text-xs font-bold text-foreground">紐付けスキル</label>
              <select
                id={targetSkillId}
                value={form.target_skill_id}
                onChange={(e) =>
                  setForm((p) => ({ ...p, target_skill_id: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="">指定なし</option>
                {skills.map((skill) => (
                  <option key={skill.id} value={skill.id}>
                    {skill.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={targetCourseId} className="block text-xs font-bold text-foreground">
                紐付け学習コース
              </label>
              <select
                id={targetCourseId}
                value={form.target_course_id}
                onChange={(e) =>
                  setForm((p) => ({ ...p, target_course_id: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="">指定なし</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 進捗率 */}
          <div className="p-3 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <label htmlFor={progressPctId} className="text-foreground">進捗率</label>
              <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">
                {form.progress_pct}%
              </span>
            </div>
            <input
              id={progressPctId}
              type="range"
              min={0}
              max={100}
              step={5}
              value={form.progress_pct}
              onChange={(e) =>
                setForm((p) => ({ ...p, progress_pct: Number(e.target.value) }))
              }
              className="w-full accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
            />
          </div>

          {/* Key Results エディタ */}
          <div role="group" aria-labelledby={krHeadingId} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span id={krHeadingId} className="text-xs font-bold text-foreground">
                Key Results (成果指標)
              </span>
              <div className="flex items-center gap-2">
                {form.key_results.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleApplyKrProgress}
                  >
                    KR完了率を進捗へ反映
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={handleAddKeyResult}
                >
                  KR追加
                </Button>
              </div>
            </div>

            {form.key_results.length === 0 ? (
              <div className="p-3 rounded-xl border border-dashed border-border-highlight text-xs text-fg-muted text-center">
                「KR追加」から定量的な成果指標を追加できます
              </div>
            ) : (
              <div className="space-y-2">
                {form.key_results.map((kr, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-canvas-subtle border border-border-subtle grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <label
                      htmlFor={`${krHeadingId}-done-${idx}`}
                      className="sm:col-span-1 flex items-center justify-center cursor-pointer"
                    >
                      <input
                        id={`${krHeadingId}-done-${idx}`}
                        type="checkbox"
                        checked={kr.done}
                        onChange={(e) =>
                          handleUpdateKeyResultField(idx, "done", e.target.checked)
                        }
                        aria-label={`KR ${idx + 1} 完了`}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                    <input
                      type="text"
                      value={kr.title}
                      onChange={(e) =>
                        handleUpdateKeyResultField(idx, "title", e.target.value)
                      }
                      placeholder="例: 提案書テンプレート整備・月次締め手順書化 / 構築コース修了"
                      className="sm:col-span-6 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <input
                      type="number"
                      min={0}
                      value={kr.current}
                      onChange={(e) =>
                        handleUpdateKeyResultField(idx, "current", Number(e.target.value))
                      }
                      aria-label="現在値"
                      className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <input
                      type="number"
                      min={1}
                      value={kr.target}
                      onChange={(e) =>
                        handleUpdateKeyResultField(idx, "target", Number(e.target.value))
                      }
                      aria-label="目標値"
                      className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <input
                      type="text"
                      value={kr.unit}
                      onChange={(e) =>
                        handleUpdateKeyResultField(idx, "unit", e.target.value)
                      }
                      placeholder="単位"
                      aria-label="単位"
                      className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyResult(idx)}
                      aria-label="KRを削除"
                      className="sm:col-span-1 p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* 削除確認ダイアログ */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="目標を削除しますか？"
        description={
          deleteTarget
            ? `「${deleteTarget.title}」を削除します。この操作は元に戻せません。`
            : undefined
        }
        confirmLabel="削除する"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
