"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { useUrlQueryState } from "@/hooks/useUrlQueryState";
import { isAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchStudyEvents,
  fetchStudyGroups,
  createStudyEvent,
  createStudyGroup,
  toggleStudyEventParticipation,
  joinStudyGroup,
  leaveStudyGroup,
  fetchSkillCategories,
  completeStudyEvent,
  StudyEvent,
  StudyGroupSummary,
  StudyEventCreateInput,
  StudyGroupCreateInput,
  SkillCategory,
  StudyEventCompleteResult,
} from "@/lib/api";

export interface CalendarDayCell {
  dateStr: string;
  dayNum: number;
  isCurrentMonth: boolean;
}

export interface EventsConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: "primary" | "danger";
  onConfirm: () => Promise<void>;
}

const INITIAL_EVENT_FORM: StudyEventCreateInput = {
  title: "",
  description: "",
  event_type: "study",
  location_type: "online",
  location_url: "",
  start_time: "",
  end_time: "",
  capacity: 10,
  skill_id: undefined,
  group_id: undefined,
};

const INITIAL_GROUP_FORM: StudyGroupCreateInput = {
  name: "",
  description: "",
  icon: "code",
  activity_summary: "",
  chat_channel_url: "",
};

function isValidEventsTab(value: string): value is "events" | "groups" {
  return value === "events" || value === "groups";
}

export function useEventsPage() {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useUrlQueryState<"events" | "groups">(
    "tab",
    "events",
    isValidEventsTab
  );
  const [events, setEvents] = useState<StudyEvent[]>([]);
  const [groups, setGroups] = useState<StudyGroupSummary[]>([]);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [completingEventId, setCompletingEventId] = useState<number | null>(null);
  const [completionResultModal, setCompletionResultModal] =
    useState<StudyEventCompleteResult | null>(null);

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useUrlQueryState<string>("type", "all");
  const [myEventsOnly, setMyEventsOnly] = useState<boolean>(false);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [eventForm, setEventForm] = useState<StudyEventCreateInput>(INITIAL_EVENT_FORM);
  const [groupForm, setGroupForm] = useState<StudyGroupCreateInput>(INITIAL_GROUP_FORM);

  const [confirmState, setConfirmState] = useState<EventsConfirmState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1;

  const loadData = useCallback(async () => {
    try {
      await Promise.resolve();
      setLoading(true);
      const [evList, gpList, catList] = await Promise.all([
        fetchStudyEvents({
          year,
          month,
          my_events_only: myEventsOnly,
          group_id: selectedGroupId || undefined,
          viewer_id: currentUser?.id,
        }),
        fetchStudyGroups(currentUser?.id),
        fetchSkillCategories(),
      ]);
      setEvents(evList);
      setGroups(gpList);
      setCategories(catList);
      setErrorMessage(null);
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage(getErrorMessage(err, "データの取得に失敗しました"));
    } finally {
      setLoading(false);
    }
  }, [year, month, myEventsOnly, selectedGroupId, currentUser]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void loadData();
      }
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 2, 1));
    setSelectedDate(null);
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month, 1));
    setSelectedDate(null);
  };

  const handleCurrentMonth = () => {
    setCurrentDate(new Date());
    setSelectedDate(null);
  };

  const calendarDays = useMemo<CalendarDayCell[]>(() => {
    const firstDayIndex = new Date(year, month - 1, 1).getDay();
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    const days: CalendarDayCell[] = [];

    const prevMonthDays = new Date(year, month - 1, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const mStr = String(month - 1 === 0 ? 12 : month - 1).padStart(2, "0");
      const yVal = month - 1 === 0 ? year - 1 : year;
      days.push({
        dateStr: `${yVal}-${mStr}-${String(d).padStart(2, "0")}`,
        dayNum: d,
        isCurrentMonth: false,
      });
    }

    const currentMonthStr = String(month).padStart(2, "0");
    for (let d = 1; d <= totalDaysInMonth; d++) {
      days.push({
        dateStr: `${year}-${currentMonthStr}-${String(d).padStart(2, "0")}`,
        dayNum: d,
        isCurrentMonth: true,
      });
    }

    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      const nextMonthStr = String(month + 1 > 12 ? 1 : month + 1).padStart(2, "0");
      const yVal = month + 1 > 12 ? year + 1 : year;
      for (let d = 1; d <= remaining; d++) {
        days.push({
          dateStr: `${yVal}-${nextMonthStr}-${String(d).padStart(2, "0")}`,
          dayNum: d,
          isCurrentMonth: false,
        });
      }
    }

    return days;
  }, [year, month]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, StudyEvent[]> = {};
    events.forEach((ev) => {
      const dateKey = ev.start_time.split("T")[0];
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(ev);
    });
    return map;
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (selectedDate && ev.start_time.split("T")[0] !== selectedDate) {
        return false;
      }
      if (selectedType !== "all" && ev.event_type !== selectedType) {
        return false;
      }
      return true;
    });
  }, [events, selectedDate, selectedType]);

  const canCompleteEvent = useCallback(
    (ev: StudyEvent) =>
      ev.status !== "completed" && (ev.is_organizer || isAdmin(currentUser)),
    [currentUser]
  );

  const requestCompleteEvent = (eventId: number, eventTitle: string) => {
    if (!currentUser) {
      showToast("ログインが必要です", "error");
      return;
    }
    setConfirmState({
      title: "勉強会を開催完了にしますか？",
      description: `「${eventTitle}」を開催完了にします。\n・登壇者（主催者）: スキルポイント +2pt ＆「勉強会スピーカー」バッジ付与\n・全参加者: スキルポイント +1pt 付与\n※この操作は取り消せません。`,
      confirmLabel: "開催完了＆加点確定",
      variant: "primary",
      onConfirm: async () => {
        setCompletingEventId(eventId);
        try {
          const res = await completeStudyEvent(eventId, currentUser.id);
          setCompletionResultModal(res);
          await loadData();
        } catch (err: unknown) {
          showToast(getErrorMessage(err, "開催完了処理に失敗しました"), "error");
        } finally {
          setCompletingEventId(null);
        }
      },
    });
  };

  const handleToggleParticipation = async (eventId: number) => {
    if (!currentUser) {
      showToast("ログインが必要です", "error");
      return;
    }
    try {
      setActionLoading(`event-${eventId}`);
      const res = await toggleStudyEventParticipation(eventId, currentUser.id);
      setEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                is_participating: res.is_participating,
                participant_count: res.participant_count,
                is_full: res.is_full,
              }
            : e
        )
      );
      showToast(
        res.is_participating ? "イベントに参加登録しました" : "イベント参加をキャンセルしました",
        "success"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "処理に失敗しました"), "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleGroupMembership = async (groupId: number, isMember: boolean) => {
    if (!currentUser) {
      showToast("ログインが必要です", "error");
      return;
    }
    if (isMember) {
      setConfirmState({
        title: "チームからの脱退",
        description: "このチームから脱退しますか？",
        confirmLabel: "脱退する",
        variant: "danger",
        onConfirm: async () => {
          try {
            setActionLoading(`group-${groupId}`);
            await leaveStudyGroup(groupId, currentUser.id);
            const gpList = await fetchStudyGroups(currentUser.id);
            setGroups(gpList);
            showToast("チームから脱退しました", "info");
          } catch (err: unknown) {
            showToast(getErrorMessage(err, "処理に失敗しました"), "error");
          } finally {
            setActionLoading(null);
          }
        },
      });
      return;
    }

    try {
      setActionLoading(`group-${groupId}`);
      await joinStudyGroup(groupId, currentUser.id);
      const gpList = await fetchStudyGroups(currentUser.id);
      setGroups(gpList);
      showToast("チームに参加しました", "success");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "処理に失敗しました"), "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!eventForm.title || !eventForm.start_time || !eventForm.end_time) {
      showToast("タイトル、開始・終了日時は必須です。", "error");
      return;
    }
    try {
      setActionLoading("create-event");
      await createStudyEvent(eventForm, currentUser.id);
      setIsEventModalOpen(false);
      setEventForm(INITIAL_EVENT_FORM);
      await loadData();
      showToast("イベントを募集開始しました", "success");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "イベント作成に失敗しました"), "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!groupForm.name || !groupForm.description) {
      showToast("チーム名と説明文は必須です。", "error");
      return;
    }
    try {
      setActionLoading("create-group");
      await createStudyGroup(groupForm, currentUser.id);
      setIsGroupModalOpen(false);
      setGroupForm(INITIAL_GROUP_FORM);
      const gpList = await fetchStudyGroups(currentUser.id);
      setGroups(gpList);
      setActiveTab("groups");
      showToast("勉強会チームを立ち上げました", "success");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "グループ作成に失敗しました"), "error");
    } finally {
      setActionLoading(null);
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  return {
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
    closeConfirm: () => setConfirmState(null),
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
  };
}
