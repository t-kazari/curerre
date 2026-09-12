"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  fetchCmsDashboard,
  toggleCmsCoursePublish,
  archiveCmsCourse,
  createCmsCourse,
  fetchSkillCategories,
  fetchCmsTracks,
  unarchiveCmsCourse,
  CourseAdminSummary,
  CmsDashboardResponse,
  SkillCategory,
  LearningTrack,
} from "@/lib/api";
import {
  Layers,
  Plus,
  Search,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Award,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Edit3,
  Archive,
  RotateCcw,
  Lock,
  Sparkles,
  FileText,
  Clock,
  X,
  Info,
} from "lucide-react";

export default function AdminCoursesPage() {
  const router = useRouter();
  const { currentUser } = useCurrentUser();

  const [dashboard, setDashboard] = useState<CmsDashboardResponse | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [loading, setLoading] = useState(true);

  // フィルタ状態
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft" | "archived">("all");
  const [expandedCourseIds, setExpandedCourseIds] = useState<number[]>([]);

  // 新規コースモーダル
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newSkillId, setNewSkillId] = useState<number | undefined>(undefined);
  const [newTrackId, setNewTrackId] = useState<number | undefined>(undefined);
  const [newDifficulty, setNewDifficulty] = useState<string>("intermediate");
  const [newEstimatedMinutes, setNewEstimatedMinutes] = useState<number>(45);
  const [creating, setCreating] = useState(false);

  // トースト通知
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isAuthorized =
    currentUser?.role === "admin" ||
    currentUser?.role === "manager" ||
    currentUser?.role === "creator" ||
    Boolean(currentUser?.is_mentor);

  const loadData = async () => {
    if (!currentUser || !isAuthorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dashData, catData, trackData] = await Promise.all([
        fetchCmsDashboard(currentUser.id),
        fetchSkillCategories(),
        fetchCmsTracks(currentUser.id),
      ]);
      setDashboard(dashData);
      setCategories(catData);
      setTracks(trackData);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id, isAuthorized]);

  // 公開トグル
  const handleTogglePublish = async (courseId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    try {
      const res = await toggleCmsCoursePublish(courseId, currentUser.id);
      showToast(res.is_published ? "コースを全体公開しました" : "コースを下書き状態にしました");
      loadData();
    } catch (err: any) {
      alert(err.message || "ステータス変更に失敗しました");
    }
  };

  // アーカイブ
  const handleArchive = async (course: CourseAdminSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    if (!confirm(`コース「${course.title}」をアーカイブ（非公開化）しますか？\n※受講履歴や獲得済みバッジは保持されます。`)) {
      return;
    }
    try {
      await archiveCmsCourse(course.id, currentUser.id);
      showToast("コースをアーカイブ（非公開化）しました");
      loadData();
    } catch (err: any) {
      alert(err.message || "アーカイブに失敗しました");
    }
  };

  // アーカイブ解除（復元）
  const handleUnarchive = async (course: CourseAdminSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    try {
      await unarchiveCmsCourse(course.id, currentUser.id);
      showToast("コースのアーカイブを解除し、下書き状態に復元しました");
      loadData();
    } catch (err: any) {
      alert(err.message || "アーカイブ解除に失敗しました");
    }
  };

  // 新規コース作成モーダルを開く（第1トラックを初期選択）
  const openCreateModal = () => {
    setNewTitle("");
    setNewDescription("");
    setNewTrackId(tracks.length > 0 ? tracks[0].id : undefined);
    setNewSkillId(undefined);
    setNewDifficulty("intermediate");
    setNewEstimatedMinutes(45);
    setIsCreateModalOpen(true);
  };

  // 新規コース作成
  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !newTitle.trim()) return;
    setCreating(true);
    try {
      const created = await createCmsCourse(
        {
          title: newTitle.trim(),
          description: newDescription.trim() || undefined,
          skill_id: newSkillId || undefined,
          track_id: newTrackId || undefined,
          difficulty_level: newDifficulty,
          estimated_minutes: Number(newEstimatedMinutes) || 30,
          is_published: false,
        },
        currentUser.id
      );
      setIsCreateModalOpen(false);
      setNewTitle("");
      setNewDescription("");
      router.push(`/admin/courses/${created.id}/edit`);
    } catch (err: any) {
      alert(err.message || "作成に失敗しました");
    } finally {
      setCreating(false);
    }
  };

  const toggleExpand = (courseId: number) => {
    setExpandedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  // 編集可否判定
  const canEditCourse = (course: CourseAdminSummary) => {
    if (!currentUser) return false;
    if (currentUser.role === "admin" || currentUser.role === "manager") return true;
    if (course.author_id === currentUser.id || course.author_id === null) return true;
    return false;
  };

  // フィルタ処理
  const filteredCourses = (dashboard?.courses || []).filter((c) => {
    if (statusFilter === "published" && (!c.is_published || c.is_archived)) return false;
    if (statusFilter === "draft" && (c.is_published || c.is_archived)) return false;
    if (statusFilter === "archived" && !c.is_archived) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = c.title.toLowerCase().includes(q);
      const matchDesc = (c.description || "").toLowerCase().includes(q);
      const matchSkill = (c.skill_name || "").toLowerCase().includes(q);
      const matchAuthor = (c.author_name || "").toLowerCase().includes(q);
      return matchTitle || matchDesc || matchSkill || matchAuthor;
    }
    return true;
  });

  if (!currentUser || !isAuthorized) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0b0f17] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-[#121824] rounded-2xl p-8 shadow-sm border border-slate-200 dark:border-slate-800 text-center">
          <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">アクセス権限がありません</h2>
          <p className="text-slate-600 text-sm mb-6">
            コース作成・管理（CMS）は、管理者、管理職、または教材作成権限を持つクリエイター・メンターのみアクセス可能です。
          </p>
          <Link
            href="/"
            className="inline-block bg-blue-600 text-white font-semibold px-6 py-2.5 rounded-xl hover:bg-blue-700 transition"
          >
            ダッシュボードへ戻る
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-[#0b0f17] py-8 px-4 sm:px-6 lg:px-8">
      {/* トースト通知 */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 border border-slate-700">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-8">
        {/* ヘッダーエリア */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#121824] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 tracking-wider uppercase mb-1">
              <Layers className="w-4 h-4" />
              <span>Currere Curriculum Management System</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              コース・カリキュラム管理 (CMS)
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              自律学習教材の執筆、理解度チェッククイズ、認定バッジのオーサリングと公開ステータスを一元管理します。
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-3 px-5 rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>新規コース作成</span>
          </button>
        </div>

        {/* KPI サマリーカード（4連） */}
        {dashboard && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold mb-2">
                <span>全コース総計</span>
                <BookOpen className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">{dashboard.total_courses}</div>
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">社内に登録された全カリキュラム</div>
            </div>

            <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-xs font-semibold mb-2">
                <span>公開中コース</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">{dashboard.published_courses}</div>
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">全社受講生が受講可能な本番コース</div>
            </div>

            <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-xs font-semibold mb-2">
                <span>下書きコース</span>
                <AlertCircle className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-3xl font-extrabold text-amber-600 dark:text-amber-400">{dashboard.draft_courses}</div>
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">執筆中・受講生から隠蔽中</div>
            </div>

            <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 text-xs font-semibold mb-2">
                <span>総単元数 / バッジ</span>
                <Award className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
                {dashboard.total_lessons} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">単元</span>
              </div>
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">{dashboard.badge_courses} コースに認定バッジ付与</div>
            </div>
          </div>
        )}

        {/* コントロールバー（検索・フィルタ） */}
        <div className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="コース名、スキル、作成者で検索..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            <button
              onClick={() => setStatusFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                statusFilter === "all"
                  ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              すべて ({dashboard?.courses.length || 0})
            </button>
            <button
              onClick={() => setStatusFilter("published")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                statusFilter === "published"
                  ? "bg-emerald-600 dark:bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              公開中 ({dashboard?.published_courses || 0})
            </button>
            <button
              onClick={() => setStatusFilter("draft")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                statusFilter === "draft"
                  ? "bg-amber-600 dark:bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              下書き ({dashboard?.draft_courses || 0})
            </button>
            <button
              onClick={() => setStatusFilter("archived")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                statusFilter === "archived"
                  ? "bg-slate-600 dark:bg-slate-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              アーカイブ
            </button>
          </div>
        </div>

        {/* コース一覧テーブル */}
        {loading ? (
          <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
            読み込み中...
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">対象のコースが見つかりません</h3>
            <p className="text-xs text-slate-500 mb-4">検索条件を変更するか、新しいコースを作成してください。</p>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> 新規コース作成
            </button>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="divide-y divide-slate-100">
              {filteredCourses.map((course) => {
                const isExpanded = expandedCourseIds.includes(course.id);
                const canEdit = canEditCourse(course);

                return (
                  <div key={course.id} className="transition hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <div
                      onClick={() => toggleExpand(course.id)}
                      className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer select-none"
                    >
                      {/* 左側: コース基本情報 */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          className="mt-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition"
                        >
                          {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                        </button>

                        <div className="min-w-0 space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {course.is_archived ? (
                              <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-slate-300 dark:border-slate-700">
                                アーカイブ済み
                              </span>
                            ) : course.is_published ? (
                              <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                公開中
                              </span>
                            ) : (
                              <span className="bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/60 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                下書き
                              </span>
                            )}

                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                course.difficulty_level === "beginner"
                                  ? "bg-green-50 dark:bg-emerald-950/60 text-green-700 dark:text-emerald-300 border border-green-200 dark:border-emerald-800/60"
                                  : course.difficulty_level === "intermediate"
                                  ? "bg-blue-50 dark:bg-indigo-950/60 text-blue-700 dark:text-indigo-300 border border-blue-200 dark:border-indigo-800/60"
                                  : "bg-red-50 dark:bg-rose-950/60 text-red-700 dark:text-rose-300 border border-red-200 dark:border-rose-800/60"
                              }`}
                            >
                              {course.difficulty_level === "beginner"
                                ? "初級"
                                : course.difficulty_level === "intermediate"
                                ? "中級"
                                : "上級"}
                            </span>

                            {course.track_title && (
                              <span className="text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium px-2 py-0.5 rounded-md border border-transparent dark:border-slate-700">
                                {course.track_title}
                              </span>
                            )}

                            {course.skill_name && (
                              <span className="text-[11px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold px-2 py-0.5 rounded-md border border-indigo-100 dark:border-indigo-800/60">
                                {course.skill_name}
                              </span>
                            )}

                            {course.has_badge && (
                              <span className="text-[11px] bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800/60 flex items-center gap-1">
                                <Award className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                {course.badge_name || "認定バッジ"} ({course.badge_tier})
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <span>{course.title}</span>
                            {!canEdit && (
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                <Lock className="w-3 h-3" /> 閲覧のみ (作成者: {course.author_name || "別担当者"})
                              </span>
                            )}
                          </h3>

                          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-slate-400" />
                              {course.lessons_count} 単元
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              約 {course.estimated_minutes} 分
                            </span>
                            <span className="flex items-center gap-1">
                              <Award className="w-3.5 h-3.5 text-slate-400" />
                              {course.has_quiz ? "修了クイズあり" : "クイズ未設定"}
                            </span>
                            {course.linked_skill_item_title && (
                              <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                修了連動: {course.linked_skill_item_title}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 右側: ステータストグル ＆ アクション */}
                      <div className="flex items-center gap-3 shrink-0 self-end md:self-center" onClick={(e) => e.stopPropagation()}>
                        {course.is_archived && canEdit && (
                          <button
                            type="button"
                            onClick={(e) => handleUnarchive(course, e)}
                            className="bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition border border-amber-300 dark:border-amber-800/60 cursor-pointer shadow-xs"
                            title="アーカイブを解除して下書きに復元"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>アーカイブ解除（復元）</span>
                          </button>
                        )}

                        {!course.is_archived && canEdit && (
                          <div className="flex items-center gap-2 pr-2 border-r border-slate-200 dark:border-slate-800">
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                              {course.is_published ? "公開" : "下書き"}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleTogglePublish(course.id, e)}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                                course.is_published ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                  course.is_published ? "translate-x-5" : "translate-x-0"
                                }`}
                              />
                            </button>
                          </div>
                        )}

                        {canEdit ? (
                          <Link
                            href={`/admin/courses/${course.id}/edit`}
                            className="bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition border border-indigo-200 dark:border-indigo-800/60"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>編集</span>
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-xl flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5" /> 編集不可
                          </span>
                        )}

                        <Link
                          href={`/courses/${course.id}`}
                          target="_blank"
                          className="text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          title="受講生画面プレビュー"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>

                        {!course.is_archived && canEdit && (
                          <button
                            type="button"
                            onClick={(e) => handleArchive(course, e)}
                            className="text-slate-400 hover:text-red-600 dark:hover:text-rose-400 p-2 rounded-xl hover:bg-red-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="コースをアーカイブ（非公開化）"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-12 pb-5 pt-1 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                            カリキュラム構成 ({course.lessons_count} 単元)
                          </h4>
                          {canEdit && (
                            <Link
                              href={`/admin/courses/${course.id}/edit?tab=lessons`}
                              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" /> 単元を追加・執筆する
                            </Link>
                          )}
                        </div>

                        {course.lessons_count === 0 ? (
                          <div className="text-xs text-slate-400 py-2 italic">
                            単元教材がまだ登録されていません。「単元を追加・執筆する」からMarkdownや動画教材を作成してください。
                          </div>
                        ) : (
                          <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
                            <p className="text-slate-500 dark:text-slate-400">
                              単元教材の編集、Markdownリアルタイム執筆、動画URL設定、およびクイズ設問ビルダーは「編集」ボタンから開く統合エディタにて行えます。
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 新規コース作成モーダル */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-3xl max-w-lg w-full p-7 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5 text-indigo-600 font-bold text-lg">
                <Plus className="w-5 h-5" />
                <span>新規学習コース作成</span>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  コースタイトル <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: Next.js 16 App Router 完全マスター"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  学習目標・コース概要
                </label>
                <textarea
                  rows={3}
                  placeholder="このコースで習得できるスキルや前提知識を入力..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">所属ラーニングトラック</label>
                  <select
                    value={newTrackId || ""}
                    onChange={(e) => setNewTrackId(e.target.value ? Number(e.target.value) : undefined)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">トラック所属なし（単体スキルコースとして公開）</option>
                    {tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">関連スキル (Skill)</label>
                  <select
                    value={newSkillId || ""}
                    onChange={(e) => setNewSkillId(e.target.value ? Number(e.target.value) : undefined)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">未選択</option>
                    {categories.map((cat) => (
                      <optgroup key={cat.id} label={cat.name}>
                        {cat.skills.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">難易度</label>
                  <select
                    value={newDifficulty}
                    onChange={(e) => setNewDifficulty(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="beginner">初級 (Beginner)</option>
                    <option value="intermediate">中級 (Intermediate)</option>
                    <option value="advanced">上級 (Advanced)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">想定時間 (分)</label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    step={5}
                    value={newEstimatedMinutes}
                    onChange={(e) => setNewEstimatedMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>作成直後は「下書き」として保存されます。単元教材やクイズの入力完了後に全体公開できます。</span>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={creating || !newTitle.trim()}
                  className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold px-5 py-2.5 text-xs rounded-xl shadow transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {creating ? "作成中..." : "コースを作成して単元編集へ →"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
