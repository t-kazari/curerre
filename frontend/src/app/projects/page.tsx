"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  FileText,
  Plus,
} from "lucide-react";
import AccountFormModal from "@/components/projects/AccountFormModal";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import AssignmentFormModal from "@/components/projects/AssignmentFormModal";
import {
  ConfirmDialog,
  ErrorState,
  LoadingState,
  Tabs,
  type TabItem,
} from "@/components/ui";
import { AccountTreeTab } from "@/features/projects/components/AccountTreeTab";
import { CandidateMatchModal } from "@/features/projects/components/CandidateMatchModal";
import { CrossProjectTab } from "@/features/projects/components/CrossProjectTab";
import { MyProjectsView } from "@/features/projects/components/MyProjectsView";
import { ProjectsKpiGrid } from "@/features/projects/components/ProjectsKpiGrid";
import { ReleaseAlertTab } from "@/features/projects/components/ReleaseAlertTab";
import { WorkloadTab } from "@/features/projects/components/WorkloadTab";
import type { ManagerTabKey } from "@/features/projects/constants";
import { useProjectsPage } from "@/features/projects/hooks/useProjectsPage";

export default function ProjectsPage() {
  const vm = useProjectsPage();

  if (vm.isAuthLoading || (!vm.isAuthenticated && !vm.currentUser)) {
    return <LoadingState message="認証状態を確認しています..." fullHeight />;
  }

  const projectTabs: TabItem<ManagerTabKey>[] = [
    {
      id: "accounts",
      label: "アカウント一覧（配下案件ツリー）",
      count: vm.dashboard ? (vm.dashboard.accounts?.length ?? 0) : undefined,
    },
    {
      id: "projects",
      label: "案件一覧（横断）",
      count: vm.dashboard ? vm.dashboard.projects.length : undefined,
    },
    {
      id: "members",
      label: "メンバー稼働状況",
      count: vm.dashboard ? vm.dashboard.member_utilizations.length : undefined,
    },
    {
      id: "releasing",
      label: "リリース予定アラート",
      count:
        vm.dashboard && vm.dashboard.releasing_soon.length > 0
          ? vm.dashboard.releasing_soon.length
          : undefined,
    },
  ];

  return (
    <div className="space-y-6 pb-16">
      {/* ヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>マイダッシュボードへ戻る</span>
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2.5 tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Briefcase className="w-5 h-5" />
            </span>
            <span>{vm.isManagerRole ? "アカウント・案件管理" : "マイ参画現場・プロジェクト"}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {vm.isManagerRole
              ? "アカウント（顧客・自社区分）配下の案件・参画体制（N:N兼務）・重要度・稼働率・リリース予定・契約金額を一元管理できます。"
              : "現在あなたが参画している現場・プロジェクトの確認、業務メモ更新、業務経歴書への安全なワンクリック転記を行えます。"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/?tab=career"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <FileText className="w-4 h-4 text-indigo-500" />
            <span>業務経歴書を開く</span>
          </Link>

          {vm.isManagerRole && (
            <>
              <button
                type="button"
                onClick={vm.openNewAccountModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer"
              >
                <Building2 className="w-4 h-4" />
                <span>新規アカウント登録</span>
              </button>
              <button
                type="button"
                onClick={() => vm.openNewProjectModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>新規案件登録</span>
              </button>
            </>
          )}
        </div>
      </div>

      {vm.error && (
        <ErrorState
          title="案件データの読み込みに失敗しました"
          description={vm.error}
          onRetry={() => void vm.loadData()}
        />
      )}

      {vm.isManagerRole ? (
        <>
          {vm.dashboard && (
            <ProjectsKpiGrid
              kpis={vm.dashboard.kpis}
              onSelectKpi={(target) => {
                switch (target) {
                  case "accounts":
                    vm.jumpFromKpi("accounts");
                    break;
                  case "active_projects":
                    vm.jumpFromKpi("projects", { status: "active" });
                    break;
                  case "high_importance":
                    vm.jumpFromKpi("projects", { importance: "S" });
                    break;
                  case "bench":
                    vm.jumpFromKpi("members", { avail: "bench" });
                    break;
                  case "releasing":
                    vm.jumpFromKpi("releasing");
                    break;
                  case "overloaded":
                    vm.jumpFromKpi("members", { avail: "overloaded" });
                    break;
                  case "revenue":
                    vm.jumpFromKpi("projects");
                    break;
                }
              }}
            />
          )}

          {/* 4タブ切り替え */}
          <Tabs
            variant="underline"
            items={projectTabs}
            value={vm.activeTab}
            onChange={vm.setActiveTab}
          />

          {vm.activeTab === "accounts" && (
            <AccountTreeTab
              accounts={vm.dashboard?.accounts || []}
              loading={vm.loading}
              keyword={vm.keyword}
              onChangeKeyword={vm.setKeyword}
              filterAccountImportance={vm.filterAccountImportance}
              onChangeFilterAccountImportance={vm.setFilterAccountImportance}
              expandedAccounts={vm.expandedAccounts}
              expandedProjects={vm.expandedProjects}
              onToggleAccountExpanded={vm.toggleAccountExpanded}
              onToggleProjectExpanded={vm.toggleProjectExpanded}
              onExpandAllAccounts={vm.expandAllAccounts}
              onCollapseAllAccounts={vm.collapseAllAccounts}
              onNewAccount={vm.openNewAccountModal}
              onEditAccount={vm.openEditAccountModal}
              onDeleteAccount={(acc) => void vm.handleDeleteAccount(acc)}
              onNewProjectForAccount={(accId) => vm.openNewProjectModal(accId)}
              onOpenMatching={vm.openMatchingModal}
              onAddAssignment={vm.openNewAssignmentModal}
              onEditProject={vm.openEditProjectModal}
              onDeleteProject={(proj) => void vm.handleDeleteProject(proj)}
              onEditAssignment={vm.openEditAssignmentModal}
              onDeleteAssignment={(assign) => void vm.handleDeleteAssignment(assign)}
            />
          )}

          {vm.activeTab === "projects" && (
            <CrossProjectTab
              projects={vm.dashboard?.projects || []}
              accounts={vm.allAccounts}
              skills={vm.skills}
              loading={vm.loading}
              keyword={vm.keyword}
              onChangeKeyword={vm.setKeyword}
              filterAccountId={vm.filterAccountId}
              onChangeFilterAccountId={vm.setFilterAccountId}
              filterAccountImportance={vm.filterAccountImportance}
              onChangeFilterAccountImportance={vm.setFilterAccountImportance}
              filterImportance={vm.filterImportance}
              onChangeFilterImportance={vm.setFilterImportance}
              filterStatus={vm.filterStatus}
              onChangeFilterStatus={vm.setFilterStatus}
              filterContractType={vm.filterContractType}
              onChangeFilterContractType={vm.setFilterContractType}
              filterSkillId={vm.filterSkillId}
              onChangeFilterSkillId={vm.setFilterSkillId}
              onClearFilters={vm.clearProjectFilters}
              expandedProjects={vm.expandedProjects}
              onToggleProjectExpanded={vm.toggleProjectExpanded}
              onOpenMatching={vm.openMatchingModal}
              onAddAssignment={vm.openNewAssignmentModal}
              onEditProject={vm.openEditProjectModal}
              onDeleteProject={(proj) => void vm.handleDeleteProject(proj)}
              onEditAssignment={vm.openEditAssignmentModal}
              onDeleteAssignment={(assign) => void vm.handleDeleteAssignment(assign)}
            />
          )}

          {vm.activeTab === "members" && (
            <WorkloadTab
              memberUtilizations={vm.filteredMemberUtilizations}
              memberFilterAvail={vm.memberFilterAvail}
              onChangeMemberFilterAvail={vm.setMemberFilterAvail}
            />
          )}

          {vm.activeTab === "releasing" && (
            <ReleaseAlertTab releasingSoon={vm.dashboard?.releasing_soon || []} />
          )}

          <AccountFormModal
            isOpen={vm.accountModalOpen}
            initialAccount={vm.editingAccount}
            users={vm.users}
            viewerId={vm.currentUser?.id || 0}
            onClose={() => vm.setAccountModalOpen(false)}
            onSaved={async (saved) => {
              await vm.loadData();
              if (saved) {
                vm.setExpandedAccounts((prev) => ({ ...prev, [saved.id]: true }));
              }
            }}
          />
          <ProjectFormModal
            isOpen={vm.projectModalOpen}
            initialProject={vm.editingProject}
            accounts={vm.allAccounts}
            defaultAccountId={vm.defaultAccountIdForProject}
            skills={vm.skills}
            users={vm.users}
            viewerId={vm.currentUser?.id || 0}
            onClose={() => {
              vm.setProjectModalOpen(false);
              vm.setDefaultAccountIdForProject(null);
            }}
            onSaved={vm.loadData}
          />
          <AssignmentFormModal
            isOpen={vm.assignmentModalOpen}
            project={vm.assignmentProject}
            initialAssignment={vm.editingAssignment}
            memberUtilizations={vm.assignmentMemberUtilizations}
            viewerId={vm.currentUser?.id || 0}
            onClose={vm.closeAssignmentModal}
            onSaved={vm.loadData}
          />
          <CandidateMatchModal
            open={vm.matchingModalOpen}
            project={vm.matchingProject}
            onClose={vm.closeMatchingModal}
            onAssignCandidate={vm.openAssignmentFromMatching}
          />
        </>
      ) : (
        <MyProjectsView
          myProjects={vm.myProjects}
          loading={vm.loading}
          editingSelfId={vm.editingSelfId}
          selfMemo={vm.selfMemo}
          selfPhases={vm.selfPhases}
          savingSelf={vm.savingSelf}
          importingId={vm.importingId}
          onChangeSelfMemo={vm.setSelfMemo}
          onToggleSelfPhase={vm.toggleSelfPhase}
          onStartEditSelf={vm.startEditSelf}
          onCancelEditSelf={vm.cancelEditSelf}
          onSaveSelfNote={(id) => void vm.handleSaveSelfNote(id)}
          onImportToCareer={(a) => void vm.handleImportToCareer(a)}
        />
      )}

      <ConfirmDialog
        open={vm.confirmDialog !== null}
        onClose={() => vm.setConfirmDialog(null)}
        onConfirm={vm.executeConfirmDialog}
        title={vm.confirmDialog?.title || ""}
        description={vm.confirmDialog?.description}
        confirmLabel={vm.confirmDialog?.confirmLabel}
        variant="danger"
        loading={vm.confirmLoading}
      />
    </div>
  );
}
