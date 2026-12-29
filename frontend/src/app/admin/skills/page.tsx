"use client";

import React from "react";
import { Briefcase, Layers, RefreshCw, Sliders } from "lucide-react";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ConfirmDialog, LoadingState } from "@/components/ui";
import { ROLE_GROUPS } from "@/lib/auth/rbac";
import { CategoryModal } from "@/features/admin-skills/components/CategoryModal";
import { JobBenchmarkPanel } from "@/features/admin-skills/components/JobBenchmarkPanel";
import { JobTypeModal } from "@/features/admin-skills/components/JobTypeModal";
import { SkillCategoryTree } from "@/features/admin-skills/components/SkillCategoryTree";
import { SkillModal } from "@/features/admin-skills/components/SkillModal";
import { ThresholdModal } from "@/features/admin-skills/components/ThresholdModal";
import { useAdminSkills } from "@/features/admin-skills/hooks/useAdminSkills";

function AdminSkillsContent() {
  const vm = useAdminSkills();

  return (
    <div className="space-y-6">
      {/* ヘッダー */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                スキル体系 &amp; 職種要件 マスタ管理 (CMS)
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                自社の人材要件に合わせて、スキル項目・配点・レベル判定閾値および職種目標ベンチマークを直感的に設定します。
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void vm.loadData()}
            disabled={vm.loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition"
            title="再読み込み"
          >
            <RefreshCw className={`w-4 h-4 ${vm.loading ? "animate-spin" : ""}`} />
            <span>更新</span>
          </button>
        </div>
      </div>

      {/* 2大タブ切り替え */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-8">
        <button
          type="button"
          onClick={() => vm.setActiveTab("skills")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
            vm.activeTab === "skills"
              ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>
            スキル項目・マスタ管理 ({vm.categories.reduce((acc, c) => acc + c.skills.length, 0)} スキル)
          </span>
        </button>

        <button
          type="button"
          onClick={() => vm.setActiveTab("job-types")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
            vm.activeTab === "job-types"
              ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>職種・ベンチマーク要件管理 ({vm.jobTypes.length} 職種)</span>
        </button>
      </div>

      {vm.loading ? (
        <LoadingState message="マスタデータを読み込んでいます..." />
      ) : vm.activeTab === "skills" ? (
        <SkillCategoryTree
          categories={vm.categories}
          expandedCategoryIds={vm.expandedCategoryIds}
          newItemsInput={vm.newItemsInput}
          editingItemId={vm.editingItemId}
          editingItemData={vm.editingItemData}
          onToggleCategory={vm.toggleCategory}
          onOpenCreateCategory={() =>
            vm.setCategoryModal({
              isOpen: true,
              mode: "create",
              name: "",
              sort_order: vm.categories.length + 1,
            })
          }
          onOpenEditCategory={(cat) =>
            vm.setCategoryModal({
              isOpen: true,
              mode: "edit",
              id: cat.id,
              name: cat.name,
              sort_order: cat.sort_order,
            })
          }
          onDeleteCategory={(cat) => void vm.handleDeleteCategory(cat)}
          onOpenCreateSkill={(categoryId) =>
            vm.setSkillModal({
              isOpen: true,
              mode: "create",
              categoryId,
              name: "",
              description: "",
            })
          }
          onOpenEditSkill={(skill) =>
            vm.setSkillModal({
              isOpen: true,
              mode: "edit",
              id: skill.id,
              categoryId: skill.category_id,
              name: skill.name,
              description: skill.description || "",
            })
          }
          onDeleteSkill={(skill) => void vm.handleDeleteSkill(skill)}
          onOpenThresholdModal={vm.handleOpenThresholdModal}
          onChangeNewItemInput={(skillId, value) =>
            vm.setNewItemsInput((prev) => ({ ...prev, [skillId]: value }))
          }
          onCreateItem={(skillId) => void vm.handleCreateItem(skillId)}
          onStartEditItem={(itemId, title, point) => {
            vm.setEditingItemId(itemId);
            vm.setEditingItemData({ title, point });
          }}
          onCancelEditItem={() => vm.setEditingItemId(null)}
          onChangeEditingItemData={vm.setEditingItemData}
          onUpdateItem={(itemId) => void vm.handleUpdateItem(itemId)}
          onDeleteItem={(itemId, title) => void vm.handleDeleteItem(itemId, title)}
        />
      ) : (
        <JobBenchmarkPanel
          jobTypes={vm.jobTypes}
          categories={vm.categories}
          selectedJobTypeId={vm.selectedJobTypeId}
          selectedJobType={vm.selectedJobType}
          benchmarkBuffer={vm.benchmarkBuffer}
          isBenchmarkDirty={vm.isBenchmarkDirty}
          onSelectJobType={vm.handleSelectJobType}
          onOpenCreateJobType={() =>
            vm.setJobTypeModal({
              isOpen: true,
              mode: "create",
              name: "",
              description: "",
            })
          }
          onOpenEditJobType={(jt) =>
            vm.setJobTypeModal({
              isOpen: true,
              mode: "edit",
              id: jt.id,
              name: jt.name,
              description: jt.description || "",
            })
          }
          onDeleteJobType={(jt) => void vm.handleDeleteJobType(jt)}
          onBenchmarkChange={vm.handleBenchmarkChange}
          onSaveBenchmarks={() => void vm.handleSaveBenchmarks()}
        />
      )}

      <CategoryModal
        modal={vm.categoryModal}
        onChange={vm.setCategoryModal}
        onSave={() => void vm.handleSaveCategory()}
      />
      <SkillModal
        modal={vm.skillModal}
        categories={vm.categories}
        onChange={vm.setSkillModal}
        onSave={() => void vm.handleSaveSkill()}
      />
      <ThresholdModal
        modal={vm.thresholdModal}
        onChange={vm.setThresholdModal}
        onSave={() => void vm.handleSaveThresholds()}
      />
      <JobTypeModal
        modal={vm.jobTypeModal}
        onChange={vm.setJobTypeModal}
        onSave={() => void vm.handleSaveJobType()}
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

export default function AdminSkillsCMSPage() {
  return (
    <RoleGuard
      allow={ROLE_GROUPS.MANAGERS}
      description="スキル項目・配点・判定閾値および職種ベンチマークの管理（CMS）は、管理者（admin）または管理職（manager）のみが利用可能です。"
    >
      <AdminSkillsContent />
    </RoleGuard>
  );
}
