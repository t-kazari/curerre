"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  Target,
  Users,
} from "lucide-react";
import { Button, LoadingState, PageHeader, Tabs, type TabItem } from "@/components/ui";
import { GoalsTab } from "@/features/growth/components/GoalsTab";
import { MemberContextSidebar } from "@/features/growth/components/MemberContextSidebar";
import { OneOnOneTab } from "@/features/growth/components/OneOnOneTab";
import { SkillEndorsementTab } from "@/features/growth/components/SkillEndorsementTab";
import {
  type GrowthTabKey,
  isValidGrowthTab,
  useGrowthHub,
} from "@/features/growth/hooks/useGrowthHub";

function GrowthHubContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const userIdParam = searchParams.get("userId");

  const initialTab: GrowthTabKey = isValidGrowthTab(tabParam) ? tabParam : "goals";
  const parsedUserId = userIdParam ? Number(userIdParam) : null;
  const initialUserId =
    parsedUserId !== null && Number.isFinite(parsedUserId) && parsedUserId > 0
      ? parsedUserId
      : null;

  const vm = useGrowthHub(initialTab, initialUserId);

  if (vm.isAuthLoading || (!vm.isAuthenticated && !vm.currentUser)) {
    return <LoadingState message="認証状態を確認しています..." fullHeight />;
  }

  if (vm.initialLoading && vm.members.length === 0) {
    return <LoadingState message="1on1・目標データを読み込んでいます..." fullHeight />;
  }

  const memberName =
    vm.selectedMember?.name ?? vm.summary?.user_name ?? vm.currentUser?.name ?? "メンバー";

  const tabItems: TabItem<GrowthTabKey>[] = [
    {
      id: "goals",
      label: "目標・OKR",
      icon: <Target className="w-3.5 h-3.5" />,
      count: vm.goals.length,
    },
    {
      id: "one_on_ones",
      label: "1on1ログ",
      icon: <MessageSquareText className="w-3.5 h-3.5" />,
      count: vm.oneOnOneLogs.length,
    },
    {
      id: "endorsements",
      label: "スキル承認",
      icon: <Award className="w-3.5 h-3.5" />,
      count:
        vm.summary && vm.summary.pending_endorsements_count > 0
          ? vm.summary.pending_endorsements_count
          : undefined,
    },
  ];

  return (
    <div className="space-y-6 pb-16">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs font-semibold text-fg-secondary hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>マイダッシュボードへ戻る</span>
        </Link>

        <PageHeader
          eyebrow={
            <>
              <Target className="w-3.5 h-3.5" />
              <span>1on1・目標設定・スキル公認</span>
            </>
          }
          title="1on1・目標・承認ハブ"
          description={
            vm.isOwnView
              ? "自身のOKR目標・1on1面談ログ・上長によるスキル公認状況を一元管理できます。"
              : `${memberName}さんの目標進捗・1on1ログ・スキル公認を確認・サポートしています。`
          }
          actions={
            <>
              {vm.canSwitchMembers && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border-subtle bg-surface-card shadow-xs">
                  <Users className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                  <select
                    value={vm.selectedUserId ?? ""}
                    onChange={(e) => vm.selectMember(Number(e.target.value))}
                    aria-label="対象メンバー切替"
                    className="bg-transparent text-xs font-bold text-foreground focus:outline-none cursor-pointer pr-1"
                  >
                    {vm.members.map((m) => {
                      const hints: string[] = [];
                      if ((m.pending_endorsements_count ?? 0) > 0) {
                        hints.push(`承認待ち ${m.pending_endorsements_count}件`);
                      }
                      if ((m.goals_in_progress_count ?? 0) > 0) {
                        hints.push(`進行中目標 ${m.goals_in_progress_count}件`);
                      }
                      const hintText = hints.length > 0 ? ` — ${hints.join(" / ")}` : "";
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.relation_label}
                          {m.department ? ` / ${m.department}` : ""}){hintText}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <Button
                variant="secondary"
                size="sm"
                leftIcon={
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${vm.memberLoading ? "animate-spin" : ""}`}
                  />
                }
                disabled={vm.memberLoading}
                onClick={() => void vm.refreshMemberData()}
              >
                最新化
              </Button>
            </>
          }
        />
      </div>

      {vm.error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{vm.error}</span>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => void vm.refreshMemberData()}
          >
            再読込
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* メイン領域 (8カラム) */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs
              items={tabItems}
              value={vm.activeTab}
              onChange={vm.setActiveTab}
            />
            <span
              title="OKR（目標と成果指標）"
              className="text-[11px] font-medium text-fg-muted cursor-help px-1"
            >
              ※ OKR = 目標と成果指標
            </span>
          </div>

          {vm.activeTab === "goals" && (
            <GoalsTab
              goals={vm.goals}
              skills={vm.skills}
              courses={vm.courses}
              loading={vm.memberLoading}
              memberName={memberName}
              onCreateGoal={vm.handleCreateGoal}
              onUpdateGoal={vm.handleUpdateGoal}
              onDeleteGoal={vm.handleDeleteGoal}
            />
          )}

          {vm.activeTab === "one_on_ones" && vm.selectedUserId !== null && (
            <OneOnOneTab
              logs={vm.oneOnOneLogs}
              allUsers={vm.allUsers}
              currentUserId={vm.currentUser?.id ?? null}
              selectedUserId={vm.selectedUserId}
              memberName={memberName}
              isOwnView={vm.isOwnView}
              loading={vm.memberLoading}
              onCreateLog={vm.handleCreateOneOnOne}
              onUpdateLog={vm.handleUpdateOneOnOne}
              onDeleteLog={vm.handleDeleteOneOnOne}
            />
          )}

          {vm.activeTab === "endorsements" && vm.selectedUserId !== null && (
            <SkillEndorsementTab
              selectedUserId={vm.selectedUserId}
              isOwnView={vm.isOwnView}
              onUpdated={vm.refreshSummaryOnly}
            />
          )}
        </div>

        {/* 右サイドバー (4カラム): メンバー統合コンテキスト */}
        <div className="lg:col-span-4 lg:sticky lg:top-20 min-w-0">
          <MemberContextSidebar
            summary={vm.summary}
            loading={vm.memberLoading}
            isOwnView={vm.isOwnView}
          />
        </div>
      </div>
    </div>
  );
}

export default function GrowthHubPage() {
  return (
    <Suspense
      fallback={
        <LoadingState message="1on1・目標ハブを読み込んでいます..." fullHeight />
      }
    >
      <GrowthHubContent />
    </Suspense>
  );
}
