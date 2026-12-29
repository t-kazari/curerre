"use client";

import React, { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { LearningTrack, fetchLearningTracks } from "@/lib/api";
import { ErrorState, LoadingState } from "@/components/ui";
import {
  BookOpen,
  Award,
  CheckCircle2,
  Clock,
  Play,
  Code,
  Cloud,
  Layers,
  Sparkles,
  ArrowRight,
  Filter,
  Search,
  X,
} from "lucide-react";

function CoursesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useCurrentUser();

  const skillIdParam = searchParams.get("skill_id");
  const skillId = skillIdParam && !Number.isNaN(Number(skillIdParam)) ? Number(skillIdParam) : undefined;

  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // クライアントサイドフィルタ
  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedSkillId, setSelectedSkillId] = useState<string>("all");
  const activeSkillFilter = skillId !== undefined ? String(skillId) : selectedSkillId;

  const loadTracks = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLearningTracks(currentUser.id, skillId);
      setTracks(data);
    } catch (e: unknown) {
      console.error("Failed to fetch tracks", e);
      const message = e instanceof Error ? e.message : "コース情報の取得に失敗しました";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [currentUser, skillId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadTracks();
    });
    return () => {
      active = false;
    };
  }, [loadTracks]);

  const handleClearSkillFilter = () => {
    router.push("/courses");
  };

  const handleClearAllFilters = () => {
    setSearchQuery("");
    setDifficultyFilter("all");
    setStatusFilter("all");
    setSelectedSkillId("all");
    if (skillId !== undefined) {
      router.push("/courses");
    }
  };

  // ロード済みコースからスキル一覧を抽出
  const skillOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const track of tracks) {
      for (const course of track.courses) {
        if (course.skill_id != null && course.skill_name) {
          map.set(course.skill_id, course.skill_name);
        }
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "ja"));
  }, [tracks]);

  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    difficultyFilter !== "all" ||
    statusFilter !== "all" ||
    activeSkillFilter !== "all" ||
    skillId !== undefined;

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks
      .map((track) => {
        const matchedCourses = track.courses.filter((course) => {
          if (difficultyFilter !== "all" && course.difficulty_level !== difficultyFilter) {
            return false;
          }
          if (statusFilter !== "all" && course.user_status !== statusFilter) {
            return false;
          }
          if (
            activeSkillFilter !== "all" &&
            String(course.skill_id ?? "") !== activeSkillFilter
          ) {
            return false;
          }
          if (q) {
            const haystack = [
              course.title,
              course.description ?? "",
              course.skill_name ?? "",
              track.title,
            ]
              .join(" ")
              .toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          return true;
        });
        return { ...track, courses: matchedCourses };
      })
      .filter((track) => track.courses.length > 0);
  }, [tracks, searchQuery, difficultyFilter, statusFilter, activeSkillFilter]);

  const totalFilteredCourses = useMemo(
    () => filteredTracks.reduce((acc, t) => acc + t.courses.length, 0),
    [filteredTracks]
  );

  // 絞り込み中のスキル名をコース情報から解決
  const activeSkillName =
    skillId !== undefined
      ? tracks
          .flatMap((t) => t.courses)
          .find((c) => c.skill_id === skillId)?.skill_name || `スキル #${skillId}`
      : null;

  const getDifficultyBadge = (diff: string) => {
    switch (diff) {
      case "beginner":
        return (
          <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold px-2 py-0.5 rounded">
            初級
          </span>
        );
      case "advanced":
        return (
          <span className="bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-bold px-2 py-0.5 rounded">
            上級
          </span>
        );
      default:
        return (
          <span className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 text-xs font-bold px-2 py-0.5 rounded">
            中級
          </span>
        );
    }
  };

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case "gold":
        return (
          <span className="bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-bold px-1.5 py-0.5 rounded">
            ゴールド認定
          </span>
        );
      case "silver":
        return (
          <span className="bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold px-1.5 py-0.5 rounded">
            シルバー認定
          </span>
        );
      default:
        return (
          <span className="bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800/60 text-xs font-bold px-1.5 py-0.5 rounded">
            ブロンズ認定
          </span>
        );
    }
  };

  const getTrackIcon = (iconName: string) => {
    switch (iconName) {
      case "cloud":
        return <Cloud className="w-6 h-6 text-sky-600 dark:text-sky-400" />;
      case "server":
        return <Layers className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />;
      case "sparkles":
        return <Sparkles className="w-6 h-6 text-amber-500" />;
      default:
        return <Code className="w-6 h-6 text-blue-600 dark:text-blue-400" />;
    }
  };

  return (
    <div className="space-y-6 pb-12 text-slate-900 dark:text-slate-100 transition-colors">
      {/* ヒーローヘッダー */}
      <div className="bg-white dark:bg-[#0e131f] border border-slate-200/80 dark:border-slate-800 py-7 px-6 transition-colors rounded-2xl shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                自律成長カリキュラム
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Currere LMS</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
              学習コース ＆ キャリアトラック
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              自社の職種要件やスキルギャップに合わせて体系化された学習プログラムです。
              単元読了やクイズ合格によって、スキルチェック項目が自動連動し、社内認定バッジが授与されます。
            </p>
          </div>

          {/* 現在の受講サマリ */}
          <div className="bg-indigo-50/60 dark:bg-slate-900/60 border border-indigo-100 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex items-center gap-6 shrink-0">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">公開トラック数</div>
              <div className="text-2xl font-black text-slate-900 dark:text-slate-100">{tracks.length}</div>
            </div>
            <div className="w-px h-10 bg-indigo-200/60 dark:bg-slate-700" />
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">全コース数</div>
              <div className="text-2xl font-black text-blue-700 dark:text-blue-400">
                {tracks.reduce((acc, t) => acc + t.total_courses_count, 0)}
              </div>
            </div>
            <div className="w-px h-10 bg-indigo-200/60 dark:bg-slate-700" />
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">修了コース</div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {tracks.reduce((acc, t) => acc + t.completed_courses_count, 0)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* スキルフィルタ適用中バナー */}
      {skillId !== undefined && (
        <div className="bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
            <Filter className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>
              スキル「{activeSkillName}」に関連する学習コースで絞り込み中
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearSkillFilter}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>フィルタを解除してすべて表示</span>
          </button>
        </div>
      )}

      {/* 検索・絞り込みバー & トラッククイックジャンプ */}
      {!loading && !error && tracks.length > 0 && (
        <div className="bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="コース名・説明・スキル名で検索..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="難易度で絞り込み"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">難易度: すべて</option>
                <option value="beginner">初級</option>
                <option value="intermediate">中級</option>
                <option value="advanced">上級</option>
              </select>

              <select
                aria-label="受講状況で絞り込み"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">進捗: すべて</option>
                <option value="not_started">未受講</option>
                <option value="in_progress">受講中</option>
                <option value="completed">修了</option>
              </select>

              <select
                aria-label="スキルで絞り込み"
                value={activeSkillFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  if (skillId !== undefined) {
                    setSelectedSkillId("all");
                    router.push(val === "all" ? "/courses" : `/courses?skill_id=${encodeURIComponent(val)}`);
                  } else {
                    setSelectedSkillId(val);
                  }
                }}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">スキル: すべて</option>
                {skillOptions.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>条件クリア</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              表示中: <strong className="text-slate-800 dark:text-slate-200">{filteredTracks.length}</strong> トラック /{" "}
              <strong className="text-slate-800 dark:text-slate-200">{totalFilteredCourses}</strong> コース
            </span>

            {filteredTracks.length >= 2 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mr-1">
                  トラックへ移動:
                </span>
                {filteredTracks.map((track) => (
                  <a
                    key={track.id}
                    href={`#track-${track.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-colors"
                  >
                    <span>{track.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* メインコンテンツ */}
      <div className="space-y-8">
        {loading ? (
          <LoadingState variant="skeleton" message="コース情報を読み込み中..." />
        ) : error ? (
          <ErrorState
            title="コース情報の読み込みに失敗しました"
            description={error}
            onRetry={() => void loadTracks()}
          />
        ) : tracks.length === 0 ? (
          <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-3">
            <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
              {skillId !== undefined
                ? "このスキルに紐づく公開コースはまだありません"
                : "受講可能なコースがまだありません"}
            </p>
            {skillId !== undefined && (
              <button
                type="button"
                onClick={handleClearSkillFilter}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <span>すべての学習コースを見る</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-3">
            <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
              指定した条件に一致するコースが見つかりませんでした
            </p>
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>条件クリアしてすべて表示</span>
            </button>
          </div>
        ) : (
          filteredTracks.map((track) => (
            <div
              key={track.id}
              id={`track-${track.id}`}
              className="scroll-mt-24 bg-white dark:bg-[#121824] shadow-xs border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              {/* トラックヘッダー */}
              <div className="p-6 sm:p-7 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#161d2d]/70 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800/80 flex items-center justify-center shrink-0 shadow-2xs">
                    {getTrackIcon(track.icon_name)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{track.title}</h2>
                      {track.target_job_type_name && (
                        <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700">
                          対象: {track.target_job_type_name}
                        </span>
                      )}
                    </div>
                    {track.description && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                        {track.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* トラック進捗バー */}
                <div className="md:w-64 shrink-0 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700 shadow-2xs">
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span className="text-slate-600 dark:text-slate-400">トラック修了度</span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-mono font-bold">
                      {track.completed_courses_count} / {track.total_courses_count} 完了 ({track.progress_percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${track.progress_percentage}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* トラック配下のコースカードグリッド */}
              <div className="p-6 sm:p-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {track.courses.map((course) => {
                  const isCompleted = course.user_status === "completed";
                  const isInProgress = course.user_status === "in_progress";

                  return (
                    <div
                      key={course.id}
                      className={`rounded-2xl border transition-all duration-200 flex flex-col justify-between overflow-hidden group hover:shadow-md ${
                        isCompleted
                          ? "border-green-200 dark:border-emerald-800/70 bg-green-50/20 dark:bg-emerald-950/15"
                          : isInProgress
                          ? "border-blue-200 dark:border-blue-800/70 bg-blue-50/10 dark:bg-blue-950/15 shadow-xs"
                          : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      {/* カード上部 */}
                      <div className="p-5">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {getDifficultyBadge(course.difficulty_level)}
                            {course.skill_name && (
                              <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold px-2 py-0.5 rounded">
                                {course.skill_name}
                              </span>
                            )}
                          </div>

                          {isCompleted ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-green-700 dark:text-emerald-300 bg-green-100 dark:bg-emerald-950/60 border border-green-200 dark:border-emerald-800/50 px-2.5 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              修了
                            </span>
                          ) : isInProgress ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/50 px-2.5 py-0.5 rounded-full">
                              受講中
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">未受講</span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                          {course.title}
                        </h3>

                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                          {course.description || "このコースで必要な基礎と実践手法を学びます。"}
                        </p>

                        {/* バッジプレビュー */}
                        {course.badge && (
                          <div className="mt-4 p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-950/80 flex items-center justify-center text-amber-700 dark:text-amber-400 border border-amber-200/50 dark:border-amber-700/50 shadow-2xs">
                                <Award className="w-4 h-4" />
                              </div>
                              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                                {course.badge.name}
                              </div>
                            </div>
                            {getTierBadge(course.badge.badge_tier)}
                          </div>
                        )}
                      </div>

                      {/* カード下部 */}
                      <div className="p-5 pt-0 mt-auto">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            約 {course.estimated_minutes} 分
                          </span>
                          <span>
                            {course.completed_lessons_count} / {course.total_lessons_count} 単元完了
                          </span>
                        </div>

                        {/* プログレスバー */}
                        <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mb-4 overflow-hidden">
                          <div
                            className={`h-1.5 rounded-full transition-all ${
                              isCompleted ? "bg-green-500" : "bg-blue-600"
                            }`}
                            style={{ width: `${course.progress_percentage}%` }}
                          />
                        </div>

                        <Link
                          href={`/courses/${course.id}`}
                          className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                            isCompleted
                              ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
                              : isInProgress
                              ? "bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                              : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <span>復習する</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          ) : isInProgress ? (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>続きから受講</span>
                            </>
                          ) : (
                            <>
                              <span>受講を開始する</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function CoursesPage() {
  return (
    <Suspense
      fallback={
        <LoadingState variant="skeleton" message="コース情報を読み込み中..." />
      }
    >
      <CoursesPageContent />
    </Suspense>
  );
}
