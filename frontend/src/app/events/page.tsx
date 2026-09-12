"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useCurrentUser } from "@/context/UserContext";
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
import {
  Calendar as CalendarIcon,
  Users,
  Plus,
  Video,
  Building2,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Filter,
  Sparkles,
  Tag,
  MessageSquare,
  BookOpen,
  Terminal,
  Zap,
  Coffee,
  Award,
  Layers,
  MapPin,
  X,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { IconBox } from "@/components/ui/IconBox";
import { DynamicIcon } from "@/components/ui/DynamicIcon";
import { IconPicker } from "@/components/ui/IconPicker";

export default function EventsPage() {
  const { currentUser } = useCurrentUser();

  // タブ状態
  const [activeTab, setActiveTab] = useState<"events" | "groups">("events");

  // データ状態
  const [events, setEvents] = useState<StudyEvent[]>([]);
  const [groups, setGroups] = useState<StudyGroupSummary[]>([]);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 開催完了処理 ＆ 結果モーダル状態
  const [completingEventId, setCompletingEventId] = useState<number | null>(null);
  const [completionResultModal, setCompletionResultModal] = useState<StudyEventCompleteResult | null>(null);

  // カレンダー・年月
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // フィルター
  const [selectedType, setSelectedType] = useState<string>("all");
  const [myEventsOnly, setMyEventsOnly] = useState<boolean>(false);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);

  // モーダル状態
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);

  // イベントフォーム
  const [eventForm, setEventForm] = useState<StudyEventCreateInput>({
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
  });

  // グループフォーム (絵文字ではなくキー文字列をデフォルトに)
  const [groupForm, setGroupForm] = useState<StudyGroupCreateInput>({
    name: "",
    description: "",
    icon: "code",
    activity_summary: "",
    chat_channel_url: "",
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1;

  // データ読み込み
  const loadData = async () => {
    try {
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
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "データの取得に失敗しました");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [year, month, myEventsOnly, selectedGroupId, currentUser]);

  // 前月・翌月・今月切り替え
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

  // カレンダーの日付セル生成
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(year, month - 1, 1).getDay(); // 0: 日曜
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    const days: { dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

    // 前月のパディング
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

    // 当月の日付
    const currentMonthStr = String(month).padStart(2, "0");
    for (let d = 1; d <= totalDaysInMonth; d++) {
      days.push({
        dateStr: `${year}-${currentMonthStr}-${String(d).padStart(2, "0")}`,
        dayNum: d,
        isCurrentMonth: true,
      });
    }

    // 翌月のパディング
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

  // 日付ごとのイベントマッピング
  const eventsByDate = useMemo(() => {
    const map: Record<string, StudyEvent[]> = {};
    events.forEach((ev) => {
      const dateKey = ev.start_time.split("T")[0];
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(ev);
    });
    return map;
  }, [events]);

  // フィルタ済みイベントリスト
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (selectedDate) {
        const evDate = ev.start_time.split("T")[0];
        if (evDate !== selectedDate) return false;
      }
      if (selectedType !== "all" && ev.event_type !== selectedType) {
        return false;
      }
      return true;
    });
  }, [events, selectedDate, selectedType]);

  // 勉強会開催完了 ＆ スキル加点確定
  const handleCompleteEvent = async (eventId: number, eventTitle: string) => {
    if (!currentUser) {
      alert("ログインが必要です");
      return;
    }
    if (
      !confirm(
        `「${eventTitle}」を開催完了にしますか？\n\n【付与内容】\n・登壇者（主催者）: スキルポイント +2pt ＆「勉強会スピーカー」バッジ付与\n・全参加者: スキルポイント +1pt 付与\n\n※この操作は取り消せません。`
      )
    ) {
      return;
    }

    setCompletingEventId(eventId);
    try {
      const res = await completeStudyEvent(eventId, currentUser.id);
      setCompletionResultModal(res);
      await loadData();
    } catch (err: any) {
      alert(err.message || "開催完了処理に失敗しました");
    } finally {
      setCompletingEventId(null);
    }
  };

  // イベント参加・キャンセル
  const handleToggleParticipation = async (eventId: number) => {
    if (!currentUser) {
      alert("ログインが必要です");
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
    } catch (err: any) {
      alert(err.message || "処理に失敗しました");
    } finally {
      setActionLoading(null);
    }
  };

  // チーム参加・脱退
  const handleToggleGroupMembership = async (groupId: number, isMember: boolean) => {
    if (!currentUser) {
      alert("ログインが必要です");
      return;
    }
    try {
      setActionLoading(`group-${groupId}`);
      if (isMember) {
        if (!confirm("このチームから脱退しますか？")) return;
        await leaveStudyGroup(groupId, currentUser.id);
      } else {
        await joinStudyGroup(groupId, currentUser.id);
      }
      const gpList = await fetchStudyGroups(currentUser.id);
      setGroups(gpList);
    } catch (err: any) {
      alert(err.message || "処理に失敗しました");
    } finally {
      setActionLoading(null);
    }
  };

  // イベント作成
  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!eventForm.title || !eventForm.start_time || !eventForm.end_time) {
      alert("タイトル、開始・終了日時は必須です。");
      return;
    }
    try {
      setActionLoading("create-event");
      await createStudyEvent(eventForm, currentUser.id);
      setIsEventModalOpen(false);
      setEventForm({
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
      });
      await loadData();
    } catch (err: any) {
      alert(err.message || "イベント作成に失敗しました");
    } finally {
      setActionLoading(null);
    }
  };

  // グループ作成
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!groupForm.name || !groupForm.description) {
      alert("チーム名と説明文は必須です。");
      return;
    }
    try {
      setActionLoading("create-group");
      await createStudyGroup(groupForm, currentUser.id);
      setIsGroupModalOpen(false);
      setGroupForm({
        name: "",
        description: "",
        icon: "code",
        activity_summary: "",
        chat_channel_url: "",
      });
      const gpList = await fetchStudyGroups(currentUser.id);
      setGroups(gpList);
      setActiveTab("groups");
    } catch (err: any) {
      alert(err.message || "グループ作成に失敗しました");
    } finally {
      setActionLoading(null);
    }
  };

  // 絵文字なしの洗練された種別バッジ
  const getEventTypeBadge = (type: string) => {
    switch (type) {
      case "handson":
        return (
          <Badge variant="purple" size="sm">
            <Terminal className="w-3 h-3 text-purple-600" />
            <span>実践ハンズオン</span>
          </Badge>
        );
      case "lt":
        return (
          <Badge variant="warning" size="sm">
            <Zap className="w-3 h-3 text-amber-600" />
            <span>LT・成果発表</span>
          </Badge>
        );
      case "mokumoku":
        return (
          <Badge variant="success" size="sm">
            <Coffee className="w-3 h-3 text-emerald-600" />
            <span>もくもく自習会</span>
          </Badge>
        );
      case "cert_prep":
        return (
          <Badge variant="info" size="sm">
            <Award className="w-3 h-3 text-sky-600" />
            <span>資格対策</span>
          </Badge>
        );
      default:
        return (
          <Badge variant="default" size="sm">
            <BookOpen className="w-3 h-3 text-slate-600" />
            <span>技術勉強会</span>
          </Badge>
        );
    }
  };

  // 絵文字なしの洗練された開催形式バッジ
  const getLocationBadge = (locType: string) => {
    switch (locType) {
      case "offline":
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <span>対面会議室</span>
          </span>
        );
      case "hybrid":
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>ハイブリッド</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
            <Video className="w-3.5 h-3.5 text-slate-400" />
            <span>オンライン (Teams)</span>
          </span>
        );
    }
  };

  const formatEventTime = (startStr: string, endStr: string) => {
    const s = new Date(startStr);
    const e = new Date(endStr);
    const sMonth = s.getMonth() + 1;
    const sDate = s.getDate();
    const sDay = ["日", "月", "火", "水", "木", "金", "土"][s.getDay()];
    const sTime = `${String(s.getHours()).padStart(2, "0")}:${String(s.getMinutes()).padStart(2, "0")}`;
    const eTime = `${String(e.getHours()).padStart(2, "0")}:${String(e.getMinutes()).padStart(2, "0")}`;
    return `${sMonth}/${sDate}(${sDay}) ${sTime} 〜 ${eTime}`;
  };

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

            {/* アクションボタン */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setIsGroupModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-750 transition-all cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>チーム立ち上げ</span>
              </button>
              <button
                onClick={() => setIsEventModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs text-xs font-bold rounded-lg shadow-2xs hover:shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>イベントを企画・募集</span>
              </button>
            </div>
          </div>

          {/* セグメントコントロール・タブ */}
          <div className="mt-8 flex gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl w-fit border border-slate-200/60 dark:border-slate-700/60">
            <button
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

        {/* タブ1: イベントカレンダー ＆ 一覧 */}
        {activeTab === "events" && (
          <div className="space-y-8">
            {/* コントロール・フィルターバー */}
            <div className="bg-white dark:bg-[#131d31] p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] shadow-2xs flex flex-wrap items-center justify-between gap-4">
              {/* 月ナビゲーション */}
              <div className="flex items-center gap-2.5">
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                  <button
                    onClick={handlePrevMonth}
                    className="p-1.5 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition-all cursor-pointer"
                    title="前月"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-3 text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                    {year}年 {month}月
                  </span>
                  <button
                    onClick={handleNextMonth}
                    className="p-1.5 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition-all cursor-pointer"
                    title="翌月"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={handleCurrentMonth}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-lg transition-all cursor-pointer"
                >
                  今月
                </button>
              </div>

              {/* フィルター群 (絵文字を完全排除) */}
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10"
                >
                  <option value="all">すべての種別</option>
                  <option value="study">技術勉強会</option>
                  <option value="handson">実践ハンズオン</option>
                  <option value="lt">LT・成果発表</option>
                  <option value="mokumoku">もくもく自習会</option>
                  <option value="cert_prep">資格対策セッション</option>
                </select>

                <select
                  value={selectedGroupId || ""}
                  onChange={(e) => setSelectedGroupId(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 max-w-[180px] truncate"
                >
                  <option value="">すべてのチーム</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>

                <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300 select-none">
                  <input
                    type="checkbox"
                    checked={myEventsOnly}
                    onChange={(e) => setMyEventsOnly(e.target.checked)}
                    className="w-3.5 h-3.5 rounded-xs text-slate-900 focus:ring-slate-900"
                  />
                  <span>参加予定のみ</span>
                </label>

                {selectedDate && (
                  <button
                    onClick={() => setSelectedDate(null)}
                    className="px-2.5 py-1 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <span>{selectedDate.replace(/-/g, "/")} 絞り込み中</span>
                    <X className="w-3 h-3 text-slate-400 hover:text-slate-700" />
                  </button>
                )}
              </div>
            </div>

            {/* 2カラムレイアウト: カレンダーグリッド + イベントカード一覧 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* 左側: 月間カレンダー (5カラム分) */}
              <div className="lg:col-span-5 bg-white dark:bg-[#131d31] p-5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] shadow-xs">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
                    <span>月間スケジュール</span>
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">日付クリックで絞込</span>
                </div>

                {/* 曜日ヘッダー */}
                <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-400 dark:text-slate-500 mb-2">
                  <div className="text-rose-500 font-medium">日</div>
                  <div>月</div>
                  <div>火</div>
                  <div>水</div>
                  <div>木</div>
                  <div>金</div>
                  <div className="text-blue-500 font-medium">土</div>
                </div>

                {/* 日付グリッド */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((d, idx) => {
                    const dayEvents = eventsByDate[d.dateStr] || [];
                    const isSelected = selectedDate === d.dateStr;
                    const isToday =
                      new Date().toISOString().split("T")[0] === d.dateStr;

                    return (
                      <button
                        key={idx}
                        onClick={() => {
                          if (selectedDate === d.dateStr) {
                            setSelectedDate(null);
                          } else {
                            setSelectedDate(d.dateStr);
                          }
                        }}
                        className={`min-h-[64px] p-1.5 rounded-lg border flex flex-col items-start justify-between text-left transition-all cursor-pointer relative ${
                          isSelected
                            ? "bg-slate-100 dark:bg-indigo-950/60 border-slate-900 dark:border-indigo-400 shadow-2xs ring-1 ring-slate-900 dark:ring-indigo-400"
                            : isToday
                            ? "bg-amber-50/40 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/80"
                            : d.isCurrentMonth
                            ? "bg-white dark:bg-slate-800/40 border-slate-100 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-600 hover:dark:bg-slate-800/70"
                            : "bg-slate-50/40 dark:bg-slate-900/20 border-transparent text-slate-300 dark:text-slate-700 opacity-40"
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span
                            className={`text-xs font-mono font-bold ${
                              isSelected
                                ? "text-slate-900 dark:text-white"
                                : isToday
                                ? "text-amber-700 dark:text-amber-400"
                                : d.isCurrentMonth
                                ? "text-slate-700 dark:text-slate-300"
                                : "text-slate-400"
                            }`}
                          >
                            {d.dayNum}
                          </span>
                          {isToday && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          )}
                        </div>

                        {/* イベントインジケーター */}
                        <div className="w-full space-y-1 mt-1">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <div
                              key={ev.id}
                              className={`text-[10px] px-1 py-0.5 rounded-sm truncate font-medium ${
                                ev.is_participating
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              }`}
                              title={ev.title}
                            >
                              {ev.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 && (
                            <div className="text-[10px] text-slate-400 font-mono font-bold px-1">
                              +{dayEvents.length - 2}件
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 右側: 直近イベントカード一覧 (7カラム分) */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-500" />
                    <span>
                      {selectedDate
                        ? `${selectedDate.replace(/-/g, "/")} のイベント (${filteredEvents.length}件)`
                        : `直近の勉強会・イベント (${filteredEvents.length}件)`}
                    </span>
                  </h3>
                  {selectedDate && (
                    <button
                      onClick={() => setSelectedDate(null)}
                      className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                    >
                      すべて表示
                    </button>
                  )}
                </div>

                {loading ? (
                  <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center text-slate-400">
                    <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-300 border-t-slate-900 mb-2"></div>
                    <p className="text-xs font-medium">読み込み中...</p>
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center">
                    <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg flex items-center justify-center mx-auto mb-3">
                      <CalendarIcon className="w-5 h-5" />
                    </div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      該当するイベントがありません
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">
                      条件を変更するか、右上の「＋ イベントを企画・募集」から新しいイベントを開催してみましょう。
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredEvents.map((ev) => {
                      const isFull = ev.is_full && !ev.is_participating;
                      const isCompleted = ev.status === "completed";
                      const canComplete = !isCompleted && (ev.is_organizer || currentUser?.role === "admin");

                      return (
                        <div
                          key={ev.id}
                          className={`bg-white dark:bg-[#131d31] rounded-xl border transition-all p-5 shadow-xs ${
                            isCompleted
                              ? "border-slate-200/80 dark:border-white/[0.08] opacity-95"
                              : ev.is_participating
                              ? "border-emerald-300 dark:border-emerald-800/80 ring-1 ring-emerald-400/20"
                              : "border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18]"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-2 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {isCompleted ? (
                                  <Badge variant="success" size="sm">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>開催完了・実績確定</span>
                                  </Badge>
                                ) : (
                                  <Badge variant="info" size="sm">
                                    <Clock className="w-3 h-3 text-sky-600" />
                                    <span>参加募集中</span>
                                  </Badge>
                                )}
                                {getEventTypeBadge(ev.event_type)}
                                {getLocationBadge(ev.location_type)}
                                {ev.group_name && (
                                  <Badge variant="default" size="sm">
                                    <Users className="w-3 h-3 text-slate-500" />
                                    <span>{ev.group_name}</span>
                                  </Badge>
                                )}
                                {ev.skill_name && (
                                  <Badge variant="purple" size="sm">
                                    <Sparkles className="w-3 h-3 text-purple-600" />
                                    <span>登壇+2pt / 参加+1pt 対象</span>
                                  </Badge>
                                )}
                              </div>
                              <h4 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                {ev.title}
                              </h4>
                            </div>

                            {/* 参加状態バッジ */}
                            {!isCompleted && ev.is_participating && (
                              <Badge variant="success" size="sm">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>参加登録済</span>
                              </Badge>
                            )}
                          </div>

                          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {ev.description}
                          </p>

                          {/* 日時 ＆ 主催者 ＆ スキル */}
                          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>{formatEventTime(ev.start_time, ev.end_time)}</span>
                              </div>
                              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                <span>主催: {ev.organizer_name}</span>
                                {ev.skill_name && (
                                  <span className="inline-flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded font-medium border border-slate-200 dark:border-slate-700">
                                    <Tag className="w-2.5 h-2.5" /> {ev.skill_name}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* 参加人数・ボタン */}
                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 font-mono">
                                  {ev.participant_count}
                                  {ev.capacity ? ` / ${ev.capacity}名` : "名"}
                                </div>
                                {!isCompleted && ev.capacity && (
                                  <div className="text-[11px] text-slate-400 font-mono">
                                    {ev.capacity - ev.participant_count > 0
                                      ? `残り ${ev.capacity - ev.participant_count} 枠`
                                      : "満席"}
                                  </div>
                                )}
                              </div>

                              {/* ボタン群 */}
                              {isCompleted ? (
                                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>実績確定済</span>
                                </span>
                              ) : canComplete ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => handleCompleteEvent(ev.id, ev.title)}
                                    disabled={completingEventId === ev.id}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg shadow-2xs bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer disabled:opacity-50"
                                  >
                                    <Trophy className="w-3.5 h-3.5 text-amber-300" />
                                    <span>
                                      {completingEventId === ev.id ? "加点処理中..." : "開催完了＆加点確定"}
                                    </span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleToggleParticipation(ev.id)}
                                  disabled={
                                    actionLoading === `event-${ev.id}` ||
                                    (isFull && !ev.is_participating) ||
                                    ev.is_organizer
                                  }
                                  className={`px-4 py-2 text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer ${
                                    ev.is_organizer
                                      ? "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                                      : ev.is_participating
                                      ? "bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50"
                                      : isFull
                                      ? "bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed"
                                      : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs shadow-2xs"
                                  }`}
                                >
                                  {actionLoading === `event-${ev.id}`
                                    ? "処理中..."
                                    : ev.is_organizer
                                    ? "主催者"
                                    : ev.is_participating
                                    ? "参加をキャンセル"
                                    : isFull
                                    ? "満席"
                                    : "参加登録する"}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* 参加者アバターリスト */}
                          {ev.participants && ev.participants.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-slate-50 dark:border-white/[0.04] flex items-center gap-2">
                              <span className="text-xs text-slate-400 font-medium">
                                {isCompleted ? "参加実績（加点者）:" : "参加予定者:"}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {ev.participants.slice(0, 6).map((p) => (
                                  <span
                                    key={p.id}
                                    className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md font-medium border border-slate-200 dark:border-slate-700"
                                  >
                                    {p.user_name}
                                  </span>
                                ))}
                                {ev.participants.length > 6 && (
                                  <span className="text-xs text-slate-400 font-mono">
                                    他 {ev.participants.length - 6}名
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* タブ2: 勉強会チーム・分科会一覧 */}
        {activeTab === "groups" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  社内コミュニティ・分科会一覧
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  興味のある技術テーマや資格対策のギルドに参加して、仲間と一緒にスキルアップしましょう。
                </p>
              </div>
              <button
                onClick={() => setIsGroupModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新しいチームを作る</span>
              </button>
            </div>

            {loading ? (
              <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center text-slate-400">
                <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-300 border-t-slate-900 mb-2"></div>
                <p className="text-xs font-medium">チームを読み込み中...</p>
              </div>
            ) : groups.length === 0 ? (
              <div className="bg-white dark:bg-[#131d31] p-12 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center">
                <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <Users className="w-5 h-5" />
                </div>
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  立ち上がっているチームはまだありません
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  あなたが最初のリーダーになって、興味のある分科会を立ち上げてみませんか？
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {groups.map((g) => (
                  <div
                    key={g.id}
                    className="bg-white dark:bg-[#131d31] rounded-xl border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18] p-5 shadow-xs transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* アイコン ＆ チーム名 (DynamicIcon で絵文字から脱却) */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-2xs">
                            <DynamicIcon iconKey={g.icon} className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                              {g.name}
                            </h4>
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              リーダー: {g.leader_name}
                            </span>
                          </div>
                        </div>

                        {/* 所属バッジ */}
                        {g.is_member && (
                          <Badge variant="success" size="sm">
                            参加中
                          </Badge>
                        )}
                      </div>

                      {/* 説明 */}
                      <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                        {g.description}
                      </p>

                      {/* 活動サマリ */}
                      {g.activity_summary && (
                        <div className="mt-3 p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-100 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-bold text-slate-700 dark:text-slate-300">主な活動: </span>
                          <span>{g.activity_summary}</span>
                        </div>
                      )}
                    </div>

                    {/* フッター情報 ＆ ボタン */}
                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
                      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-medium">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <strong className="text-slate-700 dark:text-slate-200 font-mono">{g.member_count}</strong> 名
                        </span>
                        {g.chat_channel_url && (
                          <a
                            href={g.chat_channel_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 font-semibold"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> Teams
                          </a>
                        )}
                      </div>

                      {/* 参加・脱退ボタン */}
                      <button
                        onClick={() => handleToggleGroupMembership(g.id, g.is_member)}
                        disabled={actionLoading === `group-${g.id}` || g.is_leader}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                          g.is_leader
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                            : g.is_member
                            ? "bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50"
                            : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {actionLoading === `group-${g.id}`
                          ? "処理中..."
                          : g.is_leader
                          ? "リーダー"
                          : g.is_member
                          ? "脱退"
                          : "参加する"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================== */}
      {/* モーダル: イベント新規企画・募集 */}
      {/* ========================================== */}
      {isEventModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#131d31] rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-white/[0.08] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-white/[0.06]">
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span>新しい勉強会・イベントを企画</span>
              </h3>
              <button
                onClick={() => setIsEventModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="mt-4 space-y-4">
              {/* タイトル */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  イベントタイトル <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: Next.js 16 App Router ハンズオン勉強会"
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                />
              </div>

              {/* 種別 ＆ 開催形式 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">イベント種別</label>
                  <select
                    value={eventForm.event_type}
                    onChange={(e) => setEventForm({ ...eventForm, event_type: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  >
                    <option value="study">技術勉強会</option>
                    <option value="handson">実践ハンズオン</option>
                    <option value="lt">LT・成果発表</option>
                    <option value="mokumoku">もくもく自習会</option>
                    <option value="cert_prep">資格対策セッション</option>
                    <option value="other">交流会・その他</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">開催形式</label>
                  <select
                    value={eventForm.location_type}
                    onChange={(e) => setEventForm({ ...eventForm, location_type: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  >
                    <option value="online">オンライン (Teams)</option>
                    <option value="offline">対面（会議室）</option>
                    <option value="hybrid">ハイブリッド</option>
                  </select>
                </div>
              </div>

              {/* 日時設定 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    開始日時 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={eventForm.start_time}
                    onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    終了日時 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={eventForm.end_time}
                    onChange={(e) => setEventForm({ ...eventForm, end_time: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* 会議URL / 場所 ＆ 定員 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">会議URL / 会議室</label>
                  <input
                    type="text"
                    placeholder="TeamsのURLや会議室名"
                    value={eventForm.location_url || ""}
                    onChange={(e) => setEventForm({ ...eventForm, location_url: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">定員（名）</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="無制限の場合は空欄"
                    value={eventForm.capacity || ""}
                    onChange={(e) =>
                      setEventForm({
                        ...eventForm,
                        capacity: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* 紐づける勉強会チーム ＆ 関連スキル */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">主催チーム (任意)</label>
                  <select
                    value={eventForm.group_id || ""}
                    onChange={(e) =>
                      setEventForm({
                        ...eventForm,
                        group_id: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  >
                    <option value="">個人主催（指定なし）</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">関連スキル (任意)</label>
                  <select
                    value={eventForm.skill_id || ""}
                    onChange={(e) =>
                      setEventForm({
                        ...eventForm,
                        skill_id: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                  >
                    <option value="">指定なし</option>
                    {categories.flatMap((c) =>
                      c.skills.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({c.name})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* 概要・説明 */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  イベント内容・アジェンダ <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="勉強会の目的、事前準備、タイムテーブルなどを記載してください"
                  value={eventForm.description}
                  onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden leading-relaxed"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEventModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "create-event"}
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs rounded-lg shadow-2xs transition-all cursor-pointer"
                >
                  {actionLoading === "create-event" ? "企画中..." : "イベントを募集開始"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* モーダル: 勉強会チーム立ち上げ (IconPicker 組み込み) */}
      {/* ========================================== */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#131d31] rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-white/[0.08] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-white/[0.06]">
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span>新しい勉強会チーム・分科会を立ち上げる</span>
              </h3>
              <button
                onClick={() => setIsGroupModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="mt-4 space-y-4">
              {/* アイコン選択パレット (選択肢1) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  チームのシンボルアイコンを選択
                </label>
                <IconPicker
                  value={groupForm.icon || "code"}
                  onChange={(key) => setGroupForm({ ...groupForm, icon: key })}
                />
              </div>

              {/* チーム名 */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  チーム・分科会名 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: フロントエンド最新技術研究会"
                  value={groupForm.name}
                  onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                />
              </div>

              {/* 活動サマリ */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">主な活動内容・頻度</label>
                <input
                  type="text"
                  placeholder="例: 月1回のLT大会ともくもく会を定期開催"
                  value={groupForm.activity_summary || ""}
                  onChange={(e) => setGroupForm({ ...groupForm, activity_summary: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                />
              </div>

              {/* TeamsチャネルURL */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Teams / Slack リンク (任意)</label>
                <input
                  type="url"
                  placeholder="https://teams.microsoft.com/..."
                  value={groupForm.chat_channel_url || ""}
                  onChange={(e) => setGroupForm({ ...groupForm, chat_channel_url: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden"
                />
              </div>

              {/* 詳細説明 */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  チームの目的・紹介文 <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="どんなメンバーを募集しているか、何を目指すグループかを記載してください"
                  value={groupForm.description}
                  onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-slate-900/10 focus:outline-hidden leading-relaxed"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsGroupModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "create-group"}
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs rounded-lg shadow-2xs transition-all cursor-pointer"
                >
                  {actionLoading === "create-group" ? "立ち上げ中..." : "チームを立ち上げる"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 開催完了＆加点結果 モーダル */}
      {completionResultModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#131d31] rounded-2xl max-w-md w-full p-6 border border-slate-200/80 dark:border-white/[0.08] shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="text-center">
              <div className="w-14 h-14 mx-auto mb-4 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center shadow-inner">
                <Trophy className="w-7 h-7 text-amber-500 animate-bounce" />
              </div>

              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                勉強会の開催が完了しました！
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                登壇者および参加者へのスキルポイント加算・バッジ付与が正常に確定しました。
              </p>

              {/* 加点サマリボックス */}
              <div className="mt-5 space-y-2.5 bg-slate-50 dark:bg-[#0b0f17] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 text-left">
                {/* 登壇者 */}
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    登壇者 ({completionResultModal.organizer_name})
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +{completionResultModal.organizer_points_added} pt 加算
                  </span>
                </div>

                {/* 登壇バッジ付与 */}
                {completionResultModal.badge_awarded_to_organizer && (
                  <div className="p-2 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <Award className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>
                      バッジ「<strong>{completionResultModal.badge_awarded_to_organizer}</strong>」を獲得しました！
                    </span>
                  </div>
                )}

                {/* 参加者 */}
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200/60 dark:border-slate-800">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    参加者（{completionResultModal.participants_updated_count}名）
                  </span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    各自 +{completionResultModal.participant_points_added} pt 加算
                  </span>
                </div>
              </div>

              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={() => setCompletionResultModal(null)}
                  className="w-full py-2.5 px-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-100 transition cursor-pointer shadow-xs"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
