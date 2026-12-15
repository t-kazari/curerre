"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Tabs, TabItem } from "@/components/ui/Tabs";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { isManagerOrAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchSkillEndorsementsApi,
  reviewSkillEndorsementApi,
  SkillEndorsementResponse,
  SkillEndorsementStatus,
} from "@/lib/api";
import { SkillEndorseRequestModal } from "./SkillEndorseRequestModal";
import {
  AlertCircle,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Inbox,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";

export interface SkillEndorsementTabProps {
  selectedUserId: number;
  isOwnView: boolean;
  onUpdated?: () => Promise<void> | void;
}

type EndorsementSubTab = "history" | "reviewable";
type StatusFilter = "all" | SkillEndorsementStatus;

const STATUS_META: Record<
  SkillEndorsementStatus,
  {
    label: string;
    badgeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pending: {
    label: "公認申請中",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    Icon: Clock,
  },
  approved: {
    label: "公認済み",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
    Icon: CheckCircle2,
  },
  rejected: {
    label: "差し戻し",
    badgeClass:
      "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
    Icon: XCircle,
  },
};

function formatDateTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isSafeHttpUrl(url?: string | null): url is string {
  if (!url) return false;
  return /^https?:\/\/\S+$/i.test(url.trim());
}

export function SkillEndorsementTab({
  selectedUserId,
  isOwnView,
  onUpdated,
}: SkillEndorsementTabProps) {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<EndorsementSubTab>("history");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [showReviewedInQueue, setShowReviewedInQueue] = useState(false);

  const [memberItems, setMemberItems] = useState<SkillEndorsementResponse[]>([]);
  const [reviewableItems, setReviewableItems] = useState<SkillEndorsementResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);

  // 承認 / 差し戻しモーダル状態
  const [reviewTarget, setReviewTarget] = useState<SkillEndorsementResponse | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"approved" | "rejected">("approved");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const fetchEndorsements = useCallback(async () => {
    setError(null);
    try {
      const [userRes, reviewableRes] = await Promise.all([
        fetchSkillEndorsementsApi({
          scope: "user",
          user_id: selectedUserId,
        }),
        fetchSkillEndorsementsApi({
          scope: "reviewable",
        }).catch(() => [] as SkillEndorsementResponse[]),
      ]);
      setMemberItems(userRes);
      setReviewableItems(reviewableRes);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "スキル公認データの読み込みに失敗しました");
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedUserId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        setLoading(true);
        void fetchEndorsements();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchEndorsements]);

  const handleManualRefresh = async () => {
    setLoading(true);
    await fetchEndorsements();
  };

  const pendingReviewableItems = useMemo(
    () => reviewableItems.filter((item) => item.status === "pending"),
    [reviewableItems]
  );

  const reviewableIdSet = useMemo(
    () => new Set(reviewableItems.map((item) => item.id)),
    [reviewableItems]
  );

  const canSeeReviewQueue = useMemo(() => {
    return (
      isManagerOrAdmin(currentUser) ||
      Boolean(currentUser?.is_mentor) ||
      reviewableItems.length > 0
    );
  }, [currentUser, reviewableItems.length]);

  const effectiveSubTab: EndorsementSubTab =
    subTab === "reviewable" && !canSeeReviewQueue ? "history" : subTab;

  const subTabItems: TabItem<EndorsementSubTab>[] = useMemo(() => {
    const items: TabItem<EndorsementSubTab>[] = [
      {
        id: "history",
        label: isOwnView ? "自分の申請・公認履歴" : "申請・公認履歴（選択メンバー）",
        icon: <History className="w-3.5 h-3.5" />,
        count: memberItems.length,
      },
    ];
    if (canSeeReviewQueue) {
      items.push({
        id: "reviewable",
        label: "承認待ちレビューキュー",
        icon: <Inbox className="w-3.5 h-3.5" />,
        count: pendingReviewableItems.length,
      });
    }
    return items;
  }, [isOwnView, memberItems.length, canSeeReviewQueue, pendingReviewableItems.length]);

  const filteredMemberItems = useMemo(() => {
    if (statusFilter === "all") return memberItems;
    return memberItems.filter((item) => item.status === statusFilter);
  }, [memberItems, statusFilter]);

  const displayedReviewableItems = useMemo(() => {
    if (showReviewedInQueue) return reviewableItems;
    return pendingReviewableItems;
  }, [reviewableItems, pendingReviewableItems, showReviewedInQueue]);

  const canReviewItem = (item: SkillEndorsementResponse): boolean => {
    if (item.status !== "pending") return false;
    if (!currentUser || item.user_id === currentUser.id) return false;
    if (effectiveSubTab === "reviewable") return true;
    return (
      isManagerOrAdmin(currentUser) ||
      Boolean(currentUser.is_mentor) ||
      reviewableIdSet.has(item.id)
    );
  };

  const openReviewModal = (
    item: SkillEndorsementResponse,
    decision: "approved" | "rejected"
  ) => {
    setReviewTarget(item);
    setReviewDecision(decision);
    setReviewComment("");
    setReviewError(null);
  };

  const closeReviewModal = () => {
    if (reviewSubmitting) return;
    setReviewTarget(null);
    setReviewComment("");
    setReviewError(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;

    if (reviewDecision === "rejected" && !reviewComment.trim()) {
      setReviewError("差し戻しの場合は理由・コメントを入力してください。");
      return;
    }

    setReviewSubmitting(true);
    setReviewError(null);
    try {
      const updated = await reviewSkillEndorsementApi(reviewTarget.id, {
        decision: reviewDecision,
        review_comment: reviewComment.trim() || null,
      });
      showToast(
        reviewDecision === "approved"
          ? `${updated.user_name} さんの「${updated.skill_name} (Lv.${updated.requested_level})」を公認しました`
          : `${updated.user_name} さんの「${updated.skill_name}」の公認申請を差し戻しました`,
        reviewDecision === "approved" ? "success" : "info"
      );
      setReviewTarget(null);
      setReviewComment("");
      await fetchEndorsements();
      await onUpdated?.();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "審査処理に失敗しました");
      setReviewError(msg);
      showToast(msg, "error");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const renderCard = (item: SkillEndorsementResponse, showApplicant: boolean) => {
    const meta = STATUS_META[item.status] ?? STATUS_META.pending;
    const StatusIcon = meta.Icon;
    const reviewable = canReviewItem(item);

    return (
      <div
        key={item.id}
        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#121824] p-4 sm:p-5 shadow-xs space-y-3 transition-colors"
      >
        {/* カードヘッダー */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}
              >
                <StatusIcon className="w-3 h-3" />
                <span>{meta.label}</span>
              </span>

              {item.category_name && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                  {item.category_name}
                </span>
              )}

              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {item.skill_name}
              </h3>
            </div>

            {showApplicant && (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <UserCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {item.user_name}
                </span>
                {item.user_department && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    ({item.user_department})
                  </span>
                )}
              </div>
            )}
          </div>

          {/* レベル表示バッジ群 */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              自己評価 Lv.{item.self_level}
            </span>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 text-white shadow-xs">
              申請 Lv.{item.requested_level}
            </span>
            {item.current_endorsed_level != null && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <Award className="w-3 h-3" />
                <span>現公認 Lv.{item.current_endorsed_level}</span>
              </span>
            )}
          </div>
        </div>

        {/* 証跡・関連案件 */}
        {(item.assignment_project_name || item.evidence_note || item.evidence_url) && (
          <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2 text-xs">
            {item.assignment_project_name && (
              <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-semibold">
                <Briefcase className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span>関連案件: {item.assignment_project_name}</span>
              </div>
            )}
            {item.evidence_note && (
              <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {item.evidence_note}
              </p>
            )}
            {isSafeHttpUrl(item.evidence_url) && (
              <div>
                <a
                  href={item.evidence_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.evidence_url}</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* 審査結果コメント（審査済みの場合） */}
        {(item.reviewer_name || item.review_comment || item.reviewed_at) && (
          <div
            className={`p-3 rounded-xl border text-xs space-y-1 ${
              item.status === "approved"
                ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200"
                : item.status === "rejected"
                ? "bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/70 text-rose-900 dark:text-rose-200"
                : "bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>審査者: {item.reviewer_name || "担当者"}</span>
              </span>
              {item.reviewed_at && (
                <span className="text-[11px] opacity-80 font-mono">
                  {formatDateTime(item.reviewed_at)}
                </span>
              )}
            </div>
            {item.review_comment && (
              <p className="whitespace-pre-wrap leading-relaxed pl-5">{item.review_comment}</p>
            )}
          </div>
        )}

        {/* フッター（申請日時・審査ボタン） */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono">申請日時: {formatDateTime(item.created_at)}</span>

          {reviewable && (
            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => openReviewModal(item, "rejected")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition-colors cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>差し戻す</span>
              </button>
              <button
                type="button"
                onClick={() => openReviewModal(item, "approved")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>承認・公認する</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 上部ツールバー */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>スキル公認ワークフロー</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              自己評価スキルに上長・メンターの公認を付与できます（公認は自己チェックのレベル計算を阻害しない併用型です）。
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>更新</span>
            </button>

            {isOwnView && (
              <button
                type="button"
                onClick={() => setIsRequestModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>新規公認を申請</span>
              </button>
            )}
          </div>
        </div>

        {/* サブタブ + フィルタ */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <Tabs
            items={subTabItems}
            value={effectiveSubTab}
            onChange={(next) => setSubTab(next)}
          />

          {effectiveSubTab === "history" ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: "all", label: "すべて" },
                  { id: "pending", label: "申請中" },
                  { id: "approved", label: "公認済み" },
                  { id: "rejected", label: "差し戻し" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    statusFilter === opt.id
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showReviewedInQueue}
                onChange={(e) => setShowReviewedInQueue(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span>審査済みの履歴も表示する</span>
            </label>
          )}
        </div>
      </div>

      {/* エラー表示 */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer shrink-0"
          >
            再試行
          </button>
        </div>
      )}

      {/* ローディング */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            スキル公認データを読み込んでいます...
          </p>
        </div>
      ) : effectiveSubTab === "history" ? (
        filteredMemberItems.length > 0 ? (
          <div className="space-y-3">
            {filteredMemberItems.map((item) => renderCard(item, false))}
          </div>
        ) : (
          <div className="p-10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] text-center space-y-2">
            <Award className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              {statusFilter === "all"
                ? "スキル公認の申請履歴はまだありません"
                : "該当ステータスの申請はありません"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isOwnView
                ? "右上の「新規公認を申請」またはダッシュボードのスキルチェックリストから公認申請を行えます。"
                : "対象メンバーがスキル公認を申請するとここに表示されます。"}
            </p>
          </div>
        )
      ) : displayedReviewableItems.length > 0 ? (
        <div className="space-y-3">
          {displayedReviewableItems.map((item) => renderCard(item, true))}
        </div>
      ) : (
        <div className="p-10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] text-center space-y-2">
          <Inbox className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            承認待ちのスキル公認申請はありません
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            部下やメンティーから公認申請が届くとこのレビューキューに表示されます。
          </p>
        </div>
      )}

      {/* 新規公認申請モーダル */}
      <SkillEndorseRequestModal
        open={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        onSubmitted={async () => {
          await fetchEndorsements();
          await onUpdated?.();
        }}
      />

      {/* 承認 / 差し戻しモーダル */}
      <Modal
        open={reviewTarget !== null}
        onClose={closeReviewModal}
        title={
          <span className="inline-flex items-center gap-2">
            {reviewDecision === "approved" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            )}
            <span>
              {reviewDecision === "approved"
                ? "スキル公認申請を承認する"
                : "スキル公認申請を差し戻す"}
            </span>
          </span>
        }
        subtitle={
          reviewTarget
            ? `${reviewTarget.user_name} さん / ${reviewTarget.skill_name} (申請 Lv.${reviewTarget.requested_level})`
            : undefined
        }
        size="md"
      >
        {reviewTarget && (
          <form onSubmit={handleSubmitReview} className="space-y-4 text-xs">
            {reviewError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{reviewError}</span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {reviewTarget.skill_name}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                    自己 Lv.{reviewTarget.self_level}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-bold">
                    申請 Lv.{reviewTarget.requested_level}
                  </span>
                </div>
              </div>
              {reviewTarget.evidence_note && (
                <p className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                  {reviewTarget.evidence_note}
                </p>
              )}
            </div>

            {/* 判定切替 */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                審査結果
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReviewDecision("approved");
                    setReviewError(null);
                  }}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    reviewDecision === "approved"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>承認（公認する）</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReviewDecision("rejected");
                    setReviewError(null);
                  }}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    reviewDecision === "rejected"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <XCircle className="w-4 h-4" />
                  <span>差し戻し</span>
                </button>
              </div>
            </div>

            {/* コメント */}
            <div>
              <label
                htmlFor="endorsement-review-comment"
                className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                審査コメント{" "}
                {reviewDecision === "rejected" ? (
                  <span className="text-rose-500">*</span>
                ) : (
                  <span className="text-slate-400 font-normal">（任意）</span>
                )}
              </label>
              <textarea
                id="endorsement-review-comment"
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={
                  reviewDecision === "approved"
                    ? "評価ポイントや今後の期待など（ダッシュボードの公認バッジにも表示されます）"
                    : "不足している証跡や再申請に向けたフィードバックを記載してください"
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={closeReviewModal}
                disabled={reviewSubmitting}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={reviewSubmitting}
                className={`px-5 py-2 rounded-xl text-white font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
                  reviewDecision === "approved"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {reviewSubmitting
                  ? "送信中..."
                  : reviewDecision === "approved"
                  ? "公認を確定する"
                  : "差し戻しを確定する"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default SkillEndorsementTab;
