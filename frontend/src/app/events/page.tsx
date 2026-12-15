"use client";

import React from "react";
import { Calendar as CalendarIcon, Users, Plus, AlertCircle } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  useEventsPage,
  EventsFilterBar,
  EventsCalendar,
  EventListPanel,
  StudyGroupsPanel,
  EventCreateModal,
  GroupCreateModal,
  EventCompletionModal,
} from "@/features/events";

export default function EventsPage() {
  const {
    activeTab,
    setActiveTab,
    events,
    groups,
    categories,
    loading,
    actionLoading,
    errorMessage,
    completingEventId,
    completionResultModal,
    setCompletionResultModal,
    year,
    month,
    selectedDate,
    setSelectedDate,
    selectedType,
    setSelectedType,
    myEventsOnly,
    setMyEventsOnly,
    selectedGroupId,
    setSelectedGroupId,
    isEventModalOpen,
    setIsEventModalOpen,
    isGroupModalOpen,
    setIsGroupModalOpen,
    eventForm,
    setEventForm,
    groupForm,
    setGroupForm,
    confirmState,
    confirmLoading,
    closeConfirm,
    executeConfirm,
    calendarDays,
    eventsByDate,
    filteredEvents,
    canCompleteEvent,
    handlePrevMonth,
    handleNextMonth,
    handleCurrentMonth,
    requestCompleteEvent,
    handleToggleParticipation,
    handleToggleGroupMembership,
    handleCreateEvent,
    handleCreateGroup,
  } = useEventsPage();

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#0a0e17] pb-16 transition-colors">
      {/* ヒーローヘッダー */}
      <div className="bg-white dark:bg-[#0f172a] border-b border-slate-200/80 dark:border-white/[0.08] shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 bg-indigo-600 text-white rounded-lg flex items-center justify-center shadow-2xs">
                  <CalendarIcon className="w-4 h-4" strokeWidth={1.5} />
                </span>
                <span className="text-xs font-mono font-bold text-slate-500 uppercase tracking-wider">
                  Community & Learning Schedule
                </span>
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                社内勉強会・イベントポータル
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                有志の技術勉強会・LT大会・ハンズオンへの参加や、チーム・分科会の立ち上げが全社員自由に行えます。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setIsGroupModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-750 transition-all cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>チーム立ち上げ</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEventModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs text-xs font-bold rounded-lg transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>イベントを企画・募集</span>
              </button>
            </div>
          </div>

          <div className="mt-8 flex gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl w-fit border border-slate-200/60 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setActiveTab("events")}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "events"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>イベントカレンダー ＆ 一覧 ({events.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("groups")}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "groups"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>勉強会チーム・分科会 ({groups.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* メインコンテンツ */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {errorMessage && (
          <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {activeTab === "events" && (
          <div className="space-y-8">
            <EventsFilterBar
              year={year}
              month={month}
              onPrevMonth={handlePrevMonth}
              onNextMonth={handleNextMonth}
              onCurrentMonth={handleCurrentMonth}
              selectedType={selectedType}
              onChangeType={setSelectedType}
              selectedGroupId={selectedGroupId}
              onChangeGroupId={setSelectedGroupId}
              groups={groups}
              myEventsOnly={myEventsOnly}
              onChangeMyEventsOnly={setMyEventsOnly}
              selectedDate={selectedDate}
              onClearSelectedDate={() => setSelectedDate(null)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <EventsCalendar
                calendarDays={calendarDays}
                eventsByDate={eventsByDate}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
              />

              <EventListPanel
                events={filteredEvents}
                loading={loading}
                selectedDate={selectedDate}
                onClearSelectedDate={() => setSelectedDate(null)}
                actionLoading={actionLoading}
                completingEventId={completingEventId}
                canCompleteEvent={canCompleteEvent}
                onRequestCompleteEvent={requestCompleteEvent}
                onToggleParticipation={handleToggleParticipation}
              />
            </div>
          </div>
        )}

        {activeTab === "groups" && (
          <StudyGroupsPanel
            groups={groups}
            loading={loading}
            actionLoading={actionLoading}
            onOpenGroupModal={() => setIsGroupModalOpen(true)}
            onToggleMembership={handleToggleGroupMembership}
          />
        )}
      </div>

      <EventCreateModal
        open={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        eventForm={eventForm}
        onChangeForm={setEventForm}
        groups={groups}
        categories={categories}
        submitting={actionLoading === "create-event"}
        onSubmit={handleCreateEvent}
      />

      <GroupCreateModal
        open={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        groupForm={groupForm}
        onChangeForm={setGroupForm}
        submitting={actionLoading === "create-group"}
        onSubmit={handleCreateGroup}
      />

      <EventCompletionModal
        result={completionResultModal}
        onClose={() => setCompletionResultModal(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={closeConfirm}
        onConfirm={executeConfirm}
        title={confirmState?.title || ""}
        description={
          confirmState ? (
            <span className="whitespace-pre-line">{confirmState.description}</span>
          ) : undefined
        }
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant || "danger"}
        loading={confirmLoading}
      />
    </div>
  );
}
