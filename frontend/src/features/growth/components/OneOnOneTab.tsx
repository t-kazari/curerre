"use client";

import React, { useState } from "react";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Circle,
  Edit3,
  FilePlus2,
  ListChecks,
  MessageSquareText,
  Plus,
  Trash2,
  UserCheck,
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
  OneOnOneActionItem,
  OneOnOneCreatePayload,
  OneOnOneLogResponse,
  OneOnOneUpdatePayload,
  SupervisorSimple,
} from "@/lib/api";

interface OneOnOneTabProps {
  logs: OneOnOneLogResponse[];
  allUsers: SupervisorSimple[];
  currentUserId: number | null;
  selectedUserId: number;
  memberName: string;
  isOwnView: boolean;
  loading?: boolean;
  onCreateLog: (payload: OneOnOneCreatePayload) => Promise<OneOnOneLogResponse>;
  onUpdateLog: (
    logId: number,
    payload: OneOnOneUpdatePayload,
    successMessage?: string
  ) => Promise<OneOnOneLogResponse>;
  onDeleteLog: (logId: number) => Promise<void>;
}

interface OneOnOneTemplate {
  id: string;
  label: string;
  agenda: string;
  summary: string;
}

const ONE_ON_ONE_TEMPLATES: OneOnOneTemplate[] = [
  {
    id: "regular",
    label: "定期1on1標準",
    agenda:
      "1. 最近の業務・コンディション共有\n2. 参画案件での課題・相談事項\n3. 目標・スキル成長の進捗確認\n4. 次回までのアクション合意",
    summary:
      "【コンディション・近況】\n・\n\n【業務・案件の振り返り】\n・\n\n【相談事項・気づき】\n・",
  },
  {
    id: "okr",
    label: "目標・キャリア振り返り",
    agenda:
      "1. 今期OKR・Key Results の達成状況\n2. 目標職種に対するスキルギャップ対策\n3. 受講中の学習コース・資格計画",
    summary:
      "【OKR進捗振り返り】\n・\n\n【強化スキル・学習計画】\n・\n\n【中長期キャリアに向けた方針】\n・",
  },
  {
    id: "project",
    label: "参画案件フォロー",
    agenda:
      "1. 現案件での稼働負荷・働き方\n2. チーム内コミュニケーション・技術課題\n3. 今後のアサイン希望・スキル公認申請",
    summary:
      "【稼働・負荷状況】\n・\n\n【現場での成果・課題】\n・\n\n【次のステップ・サポート内容】\n・",
  },
];

const CONDITION_OPTIONS: Array<{
  score: number;
  label: string;
  variant: BadgeVariant;
}> = [
  { score: 1, label: "1 不調", variant: "danger" },
  { score: 2, label: "2 やや疲れ", variant: "warning" },
  { score: 3, label: "3 普通", variant: "default" },
  { score: 4, label: "4 良好", variant: "info" },
  { score: 5, label: "5 絶好調", variant: "success" },
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface OneOnOneFormState {
  meeting_date: string;
  supervisor_id: string;
  condition_score: number | null;
  agenda: string;
  summary: string;
  next_meeting_date: string;
  action_items: OneOnOneActionItem[];
}

export function OneOnOneTab({
  logs,
  allUsers,
  currentUserId,
  selectedUserId,
  memberName,
  isOwnView,
  loading = false,
  onCreateLog,
  onUpdateLog,
  onDeleteLog,
}: OneOnOneTabProps) {
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<OneOnOneLogResponse | null>(null);
  const [form, setForm] = useState<OneOnOneFormState>(() => ({
    meeting_date: getTodayDateString(),
    supervisor_id: "",
    condition_score: 4,
    agenda: "",
    summary: "",
    next_meeting_date: "",
    action_items: [],
  }));
  const [pendingTemplate, setPendingTemplate] = useState<OneOnOneTemplate | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<OneOnOneLogResponse | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyLogId, setBusyLogId] = useState<number | null>(null);

  const openCreateModal = () => {
    setEditingLog(null);
    setPendingTemplate(null);
    const defaultSupervisor =
      !isOwnView && currentUserId && currentUserId !== selectedUserId
        ? String(currentUserId)
        : "";
    setForm({
      meeting_date: getTodayDateString(),
      supervisor_id: defaultSupervisor,
      condition_score: 4,
      agenda: "",
      summary: "",
      next_meeting_date: "",
      action_items: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (log: OneOnOneLogResponse) => {
    setEditingLog(log);
    setPendingTemplate(null);
    setForm({
      meeting_date: log.meeting_date,
      supervisor_id: log.supervisor_id ? String(log.supervisor_id) : "",
      condition_score: log.condition_score ?? null,
      agenda: log.agenda ?? "",
      summary: log.summary,
      next_meeting_date: log.next_meeting_date ?? "",
      action_items: log.action_items.map((item) => ({ ...item })),
    });
    setModalOpen(true);
  };

  const applyTemplate = (tpl: OneOnOneTemplate) => {
    setForm((prev) => ({
      ...prev,
      agenda: tpl.agenda,
      summary: tpl.summary,
    }));
    setPendingTemplate(null);
    showToast(`テンプレート「${tpl.label}」を挿入しました`, "info");
  };

  const handleSelectTemplate = (tpl: OneOnOneTemplate) => {
    if (form.agenda.trim().length > 0 || form.summary.trim().length > 0) {
      setPendingTemplate(tpl);
      return;
    }
    applyTemplate(tpl);
  };

  const handleAddActionItem = () => {
    setForm((prev) => ({
      ...prev,
      action_items: [
        ...prev.action_items,
        { title: "", owner: memberName, due_date: "", done: false },
      ],
    }));
  };

  const handleRemoveActionItem = (index: number) => {
    setForm((prev) => ({
      ...prev,
      action_items: prev.action_items.filter((_, idx) => idx !== index),
    }));
  };

  const handleUpdateActionItemField = <K extends keyof OneOnOneActionItem>(
    index: number,
    field: K,
    value: OneOnOneActionItem[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      action_items: prev.action_items.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.meeting_date) {
      showToast("面談日を入力してください。", "error");
      return;
    }
    if (!form.summary.trim()) {
      showToast("面談サマリーを入力してください。", "error");
      return;
    }

    const cleanedActions = form.action_items
      .map((item) => ({
        title: item.title.trim(),
        owner: item.owner?.trim() || null,
        due_date: item.due_date || null,
        done: Boolean(item.done),
      }))
      .filter((item) => item.title.length > 0);

    const payload: OneOnOneCreatePayload = {
      meeting_date: form.meeting_date,
      supervisor_id: form.supervisor_id ? Number(form.supervisor_id) : null,
      condition_score: form.condition_score,
      agenda: form.agenda.trim() || null,
      summary: form.summary.trim(),
      next_meeting_date: form.next_meeting_date || null,
      action_items: cleanedActions,
    };

    setSaving(true);
    try {
      if (editingLog) {
        await onUpdateLog(editingLog.id, payload);
      } else {
        await onCreateLog(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "1on1ログの保存に失敗しました。"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActionOnCard = async (log: OneOnOneLogResponse, index: number) => {
    const updatedActions = log.action_items.map((item, idx) =>
      idx === index ? { ...item, done: !item.done } : item
    );
    setBusyLogId(log.id);
    try {
      await onUpdateLog(
        log.id,
        { action_items: updatedActions },
        "合意アクションを更新しました"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "アクション項目の更新に失敗しました。"), "error");
    } finally {
      setBusyLogId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteLog(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "1on1ログの削除に失敗しました。"), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* ヘッダーバー */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-foreground">
              {memberName}さんの1on1ログ ({logs.length}件)
            </div>
            <p className="text-[11px] text-fg-secondary">
              面談サマリー・コンディション推移・合意アクションの完了状況を時系列で管理できます。
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
          >
            1on1ログを記録
          </Button>
        </CardContent>
      </Card>

      {/* ログタイムライン */}
      {loading && logs.length === 0 ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <Card key={n}>
              <CardContent className="h-40 animate-pulse bg-canvas-subtle/40" />
            </Card>
          ))}
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="w-5 h-5" />}
          title={`${memberName}さんの1on1ログはまだありません`}
          description="テンプレートを活用して、面談議題・サマリー・コンディション・合意アクションを記録しましょう。"
          action={
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              最初の1on1を記録する
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {logs.map((log) => {
            const condMeta = CONDITION_OPTIONS.find(
              (c) => c.score === log.condition_score
            );
            const isBusy = busyLogId === log.id;
            const pendingCount = log.action_items.filter((a) => !a.done).length;

            return (
              <Card key={log.id}>
                <CardContent className="space-y-4">
                  {/* カードヘッダー */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary" size="sm">
                        <Calendar className="w-3 h-3" />
                        {log.meeting_date}
                      </Badge>

                      {condMeta ? (
                        <Badge variant={condMeta.variant} size="sm">
                          コンディション: {condMeta.label}
                        </Badge>
                      ) : (
                        <Badge variant="outline" size="sm">
                          コンディション未記録
                        </Badge>
                      )}

                      {log.supervisor_name && (
                        <span className="inline-flex items-center gap-1 text-xs text-fg-secondary font-medium">
                          <UserCheck className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                          担当上長: {log.supervisor_name}
                        </span>
                      )}

                      {log.next_meeting_date && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted">
                          <CalendarClock className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                          次回予定: {log.next_meeting_date}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(log)}
                        leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        編集
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(log)}
                        aria-label="1on1ログを削除"
                        className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* 議題 */}
                  {log.agenda && (
                    <div className="p-3 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1">
                      <div className="text-[11px] font-bold text-fg-muted">議題・アジェンダ</div>
                      <p className="text-xs text-fg-secondary whitespace-pre-wrap leading-relaxed">
                        {log.agenda}
                      </p>
                    </div>
                  )}

                  {/* サマリー */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-fg-muted">面談サマリー</div>
                    <p className="text-xs sm:text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                      {log.summary}
                    </p>
                  </div>

                  {/* 合意アクション */}
                  {log.action_items.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-fg-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <ListChecks className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                          <span>合意アクション</span>
                        </span>
                        <span>
                          {pendingCount === 0
                            ? "すべて完了"
                            : `未完了 ${pendingCount} / ${log.action_items.length}件`}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {log.action_items.map((item, idx) => (
                          <button
                            key={`${log.id}-action-${idx}`}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActionOnCard(log, idx)}
                            className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-xl border border-border-subtle bg-surface-card hover:bg-canvas-subtle transition-colors text-left cursor-pointer disabled:opacity-60"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              {item.done ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-fg-muted shrink-0" />
                              )}
                              <span
                                className={`text-xs font-medium ${
                                  item.done
                                    ? "line-through text-fg-muted"
                                    : "text-foreground"
                                }`}
                              >
                                {item.title}
                              </span>
                            </span>
                            <span className="flex items-center gap-2 shrink-0 text-[11px] text-fg-muted pl-6 sm:pl-0">
                              {item.owner && (
                                <Badge variant="outline" size="sm">
                                  担当: {item.owner}
                                </Badge>
                              )}
                              {item.due_date && (
                                <span className="font-mono">期限: {item.due_date}</span>
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-fg-muted pt-1 border-t border-border-subtle">
                    <span>記録者: {log.created_by_name || "-"}</span>
                    <span>更新: {log.updated_at.slice(0, 10)}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* 1on1 作成・編集モーダル */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="xl"
        title={editingLog ? "1on1ログを編集" : "1on1ログを記録"}
        subtitle={`${memberName}さんとの面談記録`}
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
              form="one-on-one-form"
              variant="primary"
              size="sm"
              loading={saving}
            >
              {editingLog ? "変更を保存" : "ログを保存"}
            </Button>
          </>
        }
      >
        <form
          id="one-on-one-form"
          onSubmit={(e) => void handleSubmitForm(e)}
          className="space-y-4"
        >
          {/* テンプレート挿入 */}
          <div className="p-3 rounded-xl bg-canvas-subtle border border-border-subtle space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
              <FilePlus2 className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>テンプレート挿入</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {ONE_ON_ONE_TEMPLATES.map((tpl) => (
                <Button
                  key={tpl.id}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleSelectTemplate(tpl)}
                >
                  {tpl.label}
                </Button>
              ))}
            </div>
            {pendingTemplate && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border-subtle text-xs">
                <span className="text-amber-700 dark:text-amber-300 font-medium">
                  入力済みの議題・サマリーを「{pendingTemplate.label}」で上書きしますか？
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPendingTemplate(null)}
                  >
                    キャンセル
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => applyTemplate(pendingTemplate)}
                  >
                    上書き挿入
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-foreground">
                面談日 <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={form.meeting_date}
                onChange={(e) =>
                  setForm((p) => ({ ...p, meeting_date: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-foreground">担当上長</label>
              <select
                value={form.supervisor_id}
                onChange={(e) =>
                  setForm((p) => ({ ...p, supervisor_id: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="">指定なし</option>
                {allUsers
                  .filter((u) => u.id !== selectedUserId)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.department || u.role})
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-foreground">次回予定日</label>
              <input
                type="date"
                value={form.next_meeting_date}
                onChange={(e) =>
                  setForm((p) => ({ ...p, next_meeting_date: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          {/* コンディション 1..5 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-foreground">
              コンディション (1〜5)
            </label>
            <div className="flex flex-wrap gap-2">
              {CONDITION_OPTIONS.map((opt) => {
                const selected = form.condition_score === opt.score;
                return (
                  <button
                    key={opt.score}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        condition_score: selected ? null : opt.score,
                      }))
                    }
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      selected
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-surface-card text-fg-secondary border-border-subtle hover:bg-canvas-subtle"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-foreground">議題・アジェンダ</label>
            <textarea
              rows={3}
              value={form.agenda}
              onChange={(e) => setForm((p) => ({ ...p, agenda: e.target.value }))}
              placeholder="例: 提案書テンプレート整備や月次締め・顧客フォロー等の業務改善、参画案件での課題や相談事項"
              className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-foreground">
              面談サマリー <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={4}
              required
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
              placeholder="面談で話した内容、所感、共有事項を記入"
              className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {/* 合意アクションアイテム */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                合意アクションアイテム
              </label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleAddActionItem}
              >
                アクション追加
              </Button>
            </div>

            {form.action_items.length === 0 ? (
              <div className="p-3 rounded-xl border border-dashed border-border-highlight text-xs text-fg-muted text-center">
                次回までのネクストアクションを追加できます
              </div>
            ) : (
              <div className="space-y-2">
                {form.action_items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-canvas-subtle border border-border-subtle grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <label className="sm:col-span-1 flex items-center justify-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) =>
                          handleUpdateActionItemField(idx, "done", e.target.checked)
                        }
                        aria-label={`アクション ${idx + 1} 完了`}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        handleUpdateActionItemField(idx, "title", e.target.value)
                      }
                      placeholder="例: 顧客フォロー手順を整理 / 検証メモをナレッジに投稿する"
                      className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <input
                      type="text"
                      value={item.owner ?? ""}
                      onChange={(e) =>
                        handleUpdateActionItemField(idx, "owner", e.target.value)
                      }
                      placeholder="担当者"
                      aria-label="担当者"
                      className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <input
                      type="date"
                      value={item.due_date ?? ""}
                      onChange={(e) =>
                        handleUpdateActionItemField(idx, "due_date", e.target.value)
                      }
                      aria-label="期限"
                      className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveActionItem(idx)}
                      aria-label="アクションを削除"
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
        title="1on1ログを削除しますか？"
        description={
          deleteTarget
            ? `${deleteTarget.meeting_date} の1on1ログを削除します。この操作は元に戻せません。`
            : undefined
        }
        confirmLabel="削除する"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
