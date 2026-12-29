"use client";

import React, { Suspense } from "react";
import { Search } from "lucide-react";
import {
  useTalentSearch,
  TalentFilterBar,
  TalentCard,
  TalentDetailModal,
  GratitudeModal,
  ProposalCartBar,
} from "@/features/talent";

function TalentSearchContent() {
  const vm = useTalentSearch();

  return (
    <div className="space-y-8 pb-24">
      {/* ページタイトル */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Search className="w-7 h-7 text-blue-600" />
          <span>社内タレント・スキル検索</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          全社のスキル保持者、保有資格、メンター受付中の社員を横断検索できます。
          （※一般社員同士の閲覧時はプライバシーに配慮し、素点などの機密情報は自動的に非公開となります）
        </p>
      </div>

      <TalentFilterBar
        keyword={vm.keyword}
        onChangeKeyword={vm.setKeyword}
        selectedDepartment={vm.selectedDepartment}
        onChangeDepartment={vm.setSelectedDepartment}
        departments={vm.departments}
        selectedCertId={vm.selectedCertId}
        onChangeCertId={vm.setSelectedCertId}
        certifications={vm.certifications}
        selectedSkillId={vm.selectedSkillId}
        onChangeSkillId={vm.setSelectedSkillId}
        allSkills={vm.allSkills}
        selectedMinLevel={vm.selectedMinLevel}
        onChangeMinLevel={vm.setSelectedMinLevel}
        isMentorOnly={vm.isMentorOnly}
        onChangeMentorOnly={vm.setIsMentorOnly}
        isManagerRole={vm.isManagerRole}
        selectedAvailability={vm.selectedAvailability}
        onChangeAvailability={vm.setSelectedAvailability}
        resultCount={vm.talents.length}
      />

      {/* 社員カードグリッド */}
      {vm.isLoading ? (
        <div className="text-center py-20 text-slate-400">検索中...</div>
      ) : vm.talents.length === 0 ? (
        <div className="text-center py-20 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400">
          該当する社員は見つかりませんでした。条件を変更してお試しください。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {vm.talents.map((user) => (
            <TalentCard
              key={user.id}
              user={user}
              onSelect={vm.setActiveUser}
              selectable={vm.isManagerRole}
              isSelected={vm.selectedUserIds.includes(user.id)}
              onToggleSelect={vm.toggleSelectUser}
            />
          ))}
        </div>
      )}

      <TalentDetailModal
        activeUser={vm.activeUser}
        currentUserId={vm.currentUser?.id}
        isManagerRole={vm.isManagerRole}
        categories={vm.categories}
        onClose={() => vm.setActiveUser(null)}
        onOpenGratitudeModal={() => vm.setIsGratitudeModalOpen(true)}
      />

      <GratitudeModal
        open={vm.isGratitudeModalOpen}
        activeUser={vm.activeUser}
        selectedBadgeType={vm.selectedBadgeType}
        onChangeBadgeType={vm.setSelectedBadgeType}
        gratitudeMessage={vm.gratitudeMessage}
        onChangeGratitudeMessage={vm.setGratitudeMessage}
        gratitudeSuccess={vm.gratitudeSuccess}
        isSending={vm.isSendingGratitude}
        onClose={() => vm.setIsGratitudeModalOpen(false)}
        onSubmit={vm.handleSendGratitude}
      />

      {vm.isManagerRole && (
        <ProposalCartBar
          selectedCount={vm.selectedUserIds.length}
          format={vm.bundleFormat}
          masked={vm.bundleMasked}
          isExporting={vm.isExportingBundle}
          activeProjects={vm.activeProjects}
          targetProjectId={vm.targetProjectId}
          onChangeTargetProjectId={vm.setTargetProjectId}
          onClear={vm.clearSelectedUsers}
          onChangeFormat={vm.setBundleFormat}
          onToggleMasked={() => vm.setBundleMasked((prev) => !prev)}
          onExport={() => void vm.handleExportProposalBundle()}
        />
      )}
    </div>
  );
}

export default function TalentSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="text-center py-20 text-slate-400">
          検索画面を読み込み中...
        </div>
      }
    >
      <TalentSearchContent />
    </Suspense>
  );
}
