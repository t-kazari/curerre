"use client";

import React, { useMemo } from "react";
import {
  Award,
  Building2,
  Compass,
  Database,
  RefreshCw,
  Tags,
  Users,
} from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import {
  Button,
  ConfirmDialog,
  LoadingState,
  PageHeader,
  Tabs,
  type TabItem,
} from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import {
  useAdminMasters,
  DepartmentsPanel,
  DepartmentModal,
  CertificationsPanel,
  CertificationModal,
  TracksPanel,
  TrackModal,
  TrackCoursesModal,
  StudyGroupsPanel,
  StudyGroupModal,
  OptionsPanel,
  MasterOptionModal,
  type AdminMastersTab,
} from "@/features/admin-masters";

function AdminMastersContent() {
  const vm = useAdminMasters();

  const tabItems: TabItem<AdminMastersTab>[] = [
    {
      id: "departments",
      label: "部署",
      icon: <Building2 className="w-3.5 h-3.5" />,
      count: vm.departments.length,
    },
    {
      id: "certifications",
      label: "保有資格",
      icon: <Award className="w-3.5 h-3.5" />,
      count: vm.certifications.length,
    },
    {
      id: "tracks",
      label: "ラーニングトラック",
      icon: <Compass className="w-3.5 h-3.5" />,
      count: vm.tracks.length,
    },
    {
      id: "study-groups",
      label: "勉強会グループ",
      icon: <Users className="w-3.5 h-3.5" />,
      count: vm.studyGroups.length,
    },
    {
      id: "options",
      label: "担当工程・業種・役割",
      icon: <Tags className="w-3.5 h-3.5" />,
      count: vm.options.length,
    },
  ];

  const existingPhaseGroups = useMemo(() => {
    return Array.from(
      new Set(
        vm.options
          .filter((o) => o.category_key === "project_phase" && o.group_name)
          .map((o) => o.group_name as string)
      )
    );
  }, [vm.options]);

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6 pb-16">
      <PageHeader
        eyebrow={
          <>
            <Database className="w-3.5 h-3.5" />
            <span>管理職・管理者向けマスタ設定</span>
          </>
        }
        title="マスタ管理"
        description="組織の部署・保有資格・ラーニングトラック・勉強会グループ・担当工程/業種/役割の各種選択肢を一元管理します。"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void vm.loadData()}
            disabled={vm.loading}
            leftIcon={
              <RefreshCw
                className={`w-3.5 h-3.5 ${vm.loading ? "animate-spin" : ""}`}
              />
            }
          >
            更新
          </Button>
        }
      />

      <Tabs
        items={tabItems}
        value={vm.activeTab}
        onChange={vm.setActiveTab}
      />

      {vm.loading ? (
        <LoadingState message="マスタデータを読み込んでいます..." />
      ) : (
        <div className="bg-white/50 dark:bg-slate-900/20 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-6">
          {vm.activeTab === "departments" && (
            <DepartmentsPanel
              departments={vm.departments}
              onCreate={vm.openCreateDepartment}
              onEdit={vm.openEditDepartment}
              onDelete={vm.handleDeleteDepartment}
            />
          )}

          {vm.activeTab === "certifications" && (
            <CertificationsPanel
              certifications={vm.certifications}
              onCreate={vm.openCreateCertification}
              onEdit={vm.openEditCertification}
              onDelete={vm.handleDeleteCertification}
            />
          )}

          {vm.activeTab === "tracks" && (
            <TracksPanel
              tracks={vm.tracks}
              onCreate={vm.openCreateTrack}
              onEdit={vm.openEditTrack}
              onEditCourses={vm.openTrackCoursesModal}
              onDelete={vm.handleDeleteTrack}
            />
          )}

          {vm.activeTab === "study-groups" && (
            <StudyGroupsPanel
              studyGroups={vm.studyGroups}
              onEdit={vm.openEditStudyGroup}
              onDelete={vm.handleDeleteStudyGroup}
            />
          )}

          {vm.activeTab === "options" && (
            <OptionsPanel
              selectedCategory={vm.optionCategory}
              options={vm.options}
              onSelectCategory={vm.setOptionCategory}
              onCreate={vm.openCreateOption}
              onEdit={vm.openEditOption}
              onDelete={vm.handleDeleteOption}
            />
          )}
        </div>
      )}

      <DepartmentModal
        modal={vm.departmentModal}
        saving={vm.saving}
        onChange={vm.setDepartmentModal}
        onClose={() =>
          vm.setDepartmentModal((prev) => ({ ...prev, open: false }))
        }
        onSave={() => void vm.handleSaveDepartment()}
      />

      <CertificationModal
        modal={vm.certificationModal}
        saving={vm.saving}
        onChange={vm.setCertificationModal}
        onClose={() =>
          vm.setCertificationModal((prev) => ({ ...prev, open: false }))
        }
        onSave={() => void vm.handleSaveCertification()}
      />

      <TrackModal
        modal={vm.trackModal}
        jobTypes={vm.jobTypes}
        saving={vm.saving}
        onChange={vm.setTrackModal}
        onClose={() => vm.setTrackModal((prev) => ({ ...prev, open: false }))}
        onSave={() => void vm.handleSaveTrack()}
      />

      <TrackCoursesModal
        modal={vm.trackCoursesModal}
        allCourses={vm.allCourses}
        saving={vm.saving}
        onChange={vm.setTrackCoursesModal}
        onClose={() =>
          vm.setTrackCoursesModal({
            open: false,
            track: null,
            selectedCourseIds: [],
          })
        }
        onSave={() => void vm.handleSaveTrackCourses()}
      />

      <StudyGroupModal
        modal={vm.studyGroupModal}
        skillCategories={vm.skillCategories}
        saving={vm.saving}
        onChange={vm.setStudyGroupModal}
        onClose={() =>
          vm.setStudyGroupModal((prev) => ({ ...prev, open: false }))
        }
        onSave={() => void vm.handleSaveStudyGroup()}
      />

      <MasterOptionModal
        modal={vm.optionModal}
        existingGroups={existingPhaseGroups}
        saving={vm.saving}
        onChange={vm.setOptionModal}
        onClose={() => vm.setOptionModal((prev) => ({ ...prev, open: false }))}
        onSave={() => void vm.handleSaveOption()}
      />

      <ConfirmDialog
        open={vm.confirmDialog !== null}
        onClose={() => vm.setConfirmDialog(null)}
        onConfirm={vm.executeConfirmDialog}
        title={vm.confirmDialog?.title || ""}
        description={vm.confirmDialog?.description}
        confirmLabel={vm.confirmDialog?.confirmLabel}
        variant={vm.confirmDialog?.variant || "danger"}
        loading={vm.confirmLoading}
      />
    </div>
  );
}

export default function AdminMastersPage() {
  return (
    <RoleGuard
      allow={ROLE_GROUPS.MANAGERS}
      description="マスタ管理画面は、管理者（admin）または管理職（manager）のみが利用可能です。"
    >
      <AdminMastersContent />
    </RoleGuard>
  );
}
