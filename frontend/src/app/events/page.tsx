"use client";

import React, { useState } from "react";
import {
  Calendar as CalendarIcon,
  Users,
  Plus,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Tabs, type TabItem } from "@/components/ui";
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

  // null = 自動判定（対象月にイベントが0件ならデフォルト折りたたみ）
  const [calendarOverride, setCalendarOverride] = useState<boolean | null>(null);
  const isCalendarExpanded =
    calendarOverride !== null ? calendarOverride : !loading && events.length > 0;

  const eventTabs: TabItem<"events" | "groups">[] = [
    {
      id: "events",
      label: "イベントカレンダー ＆ 一覧",
      icon: <CalendarIcon className="w-3.5 h-3.5" />,
      count: loading && events.length === 0 ? undefined : events.length,
    },
    {
      id: "groups",
      label: "勉強会チーム・分科会",
      icon: <Users className="w-3.5 h-3.5" />,
      count: loading && groups.length === 0 ? undefined : groups.length,
    },
  ];

  return (
    <div className="space-y-6 pb-12 transition-colors">
      {/* ヒーローヘッダー */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl shadow-2xs p-6">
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

        <Tabs
          variant="pill"
          items={eventTabs}
          value={activeTab}
          onChange={setActiveTab}
          className="mt-6"
        />
      </div>

      {/* メインコンテンツ */}
      <div>
        {errorMessage && (
          <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {activeTab === "events" && (
          <div className="space-y-5">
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

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setCalendarOverride(!isCalendarExpanded)}
                aria-expanded={isCalendarExpanded}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-2xs"
              >
                <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
                <span>{isCalendarExpanded ? "カレンダーを折りたたむ" : "カレンダーを表示"}</span>
                {isCalendarExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {isCalendarExpanded && (
                <EventsCalendar
                  calendarDays={calendarDays}
                  eventsByDate={eventsByDate}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onCollapse={() => setCalendarOverride(false)}
                />
              )}

              <div className={isCalendarExpanded ? "lg:col-span-7" : "lg:col-span-12"}>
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
