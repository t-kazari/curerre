"use client";

import React from "react";
import { CourseDetail, LessonSummary } from "@/lib/api";
import { MarkdownRenderer } from "@/components/shared/MarkdownRenderer";
import { DynamicIcon } from "@/components/ui/DynamicIcon";
import {
  Award,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  HelpCircle,
  Play,
  PlayCircle,
  Presentation,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
  ChevronRight,
  ListChecks,
} from "lucide-react";

interface CourseOverviewProps {
  course: CourseDetail;
  badgeEarned?: boolean;
  onSelectLesson: (lessonId: number) => void;
  onSelectQuiz: () => void;
}

const getDifficultyMeta = (diff: string) => {
  switch (diff) {
    case "beginner":
      return {
        label: "初級",
        className:
          "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
      };
    case "advanced":
      return {
        label: "上級",
        className:
          "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
      };
    default:
      return {
        label: "中級",
        className:
          "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
      };
  }
};

const getStatusMeta = (status: CourseDetail["user_status"]) => {
  switch (status) {
    case "completed":
      return {
        label: "修了",
        className:
          "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
      };
    case "in_progress":
      return {
        label: "受講中",
        className:
          "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
      };
    default:
      return {
        label: "未受講",
        className:
          "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
      };
  }
};

const getTierMeta = (tier: string) => {
  switch (tier) {
    case "gold":
      return {
        label: "Gold",
        badgeClass:
          "bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700/70",
        iconWrapClass:
          "from-amber-400 via-yellow-300 to-amber-500 text-amber-950 border-amber-300 dark:border-amber-500/70",
        cardAccentClass:
          "from-amber-50/90 to-yellow-50/50 dark:from-amber-950/35 dark:to-yellow-950/20 border-amber-200/80 dark:border-amber-800/60",
      };
    case "silver":
      return {
        label: "Silver",
        badgeClass:
          "bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600",
        iconWrapClass:
          "from-slate-200 via-slate-100 to-slate-300 text-slate-800 border-slate-300 dark:border-slate-500",
        cardAccentClass:
          "from-slate-50 to-slate-100/60 dark:from-slate-800/50 dark:to-slate-900/50 border-slate-200/90 dark:border-slate-700",
      };
    default:
      return {
        label: "Bronze",
        badgeClass:
          "bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-800/70",
        iconWrapClass:
          "from-amber-600 via-orange-500 to-amber-700 text-white border-orange-400/80 dark:border-orange-600/80",
        cardAccentClass:
          "from-orange-50/80 to-amber-50/40 dark:from-orange-950/30 dark:to-amber-950/20 border-orange-200/80 dark:border-orange-800/50",
      };
  }
};

const getContentTypeMeta = (contentType: LessonSummary["content_type"]) => {
  switch (contentType) {
    case "video":
      return { label: "動画", Icon: PlayCircle };
    case "slide":
      return { label: "スライド", Icon: Presentation };
    default:
      return { label: "記事", Icon: FileText };
  }
};

export default function CourseOverview({
  course,
  badgeEarned,
  onSelectLesson,
  onSelectQuiz,
}: CourseOverviewProps) {
  const isCompleted = course.user_status === "completed";
  const isInProgress = course.user_status === "in_progress";
  const hasBadgeEarned = badgeEarned ?? isCompleted;
  const passingPct = course.passing_percentage ?? 80;

  const difficultyMeta = getDifficultyMeta(course.difficulty_level);
  const statusMeta = getStatusMeta(course.user_status);

  const requiredQuizCount = course.lessons.filter(
    (l) => l.has_quiz && l.quiz_is_required
  ).length;
  const optionalQuizCount = course.lessons.filter(
    (l) => l.has_quiz && !l.quiz_is_required
  ).length;

  const firstLesson = course.lessons[0] ?? null;
  const firstIncompleteLesson =
    course.lessons.find((l) => !l.is_completed) ?? null;

  // スマート開始CTAの遷移先とラベルを計算
  let primaryCtaLabel = "学習をはじめる";
  let primaryCtaHint: string | null = null;
  let primaryCtaIcon: React.ReactNode = <Play className="w-4 h-4 fill-current" />;
  let primaryCtaAction: (() => void) | null = firstLesson
    ? () => onSelectLesson(firstLesson.id)
    : course.has_quiz
      ? onSelectQuiz
      : null;

  if (isCompleted) {
    primaryCtaLabel = "単元1から復習する";
    primaryCtaIcon = <RotateCcw className="w-4 h-4" />;
    primaryCtaAction = firstLesson
      ? () => onSelectLesson(firstLesson.id)
      : null;
    primaryCtaHint = firstLesson ? `第1単元「${firstLesson.title}」から開始` : null;
  } else if (isInProgress) {
    primaryCtaLabel = "前回の続きから再開";
    if (firstIncompleteLesson) {
      const idx = course.lessons.findIndex(
        (l) => l.id === firstIncompleteLesson.id
      );
      primaryCtaAction = () => onSelectLesson(firstIncompleteLesson.id);
      primaryCtaHint = `次: 単元${idx + 1}「${firstIncompleteLesson.title}」`;
    } else if (course.has_quiz) {
      primaryCtaAction = onSelectQuiz;
      primaryCtaHint = "全単元完了済み・修了確認テストへ進みます";
    } else if (firstLesson) {
      primaryCtaAction = () => onSelectLesson(firstLesson.id);
    }
  } else if (firstLesson) {
    primaryCtaHint = `単元1「${firstLesson.title}」からスタート`;
  }

  const tierMeta = course.badge ? getTierMeta(course.badge.badge_tier) : null;

  return (
    <div className="space-y-6">
      {/* 1. コース概要ヘッダー＆説明 ＋ 2. スマート開始CTA / 飛び級サブCTA */}
      <section className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-6 sm:p-8">
          {/* バッジ行 */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              {course.skill_name && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60">
                  {course.skill_name}
                </span>
              )}
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${difficultyMeta.className}`}
              >
                {difficultyMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
                <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                約 {course.estimated_minutes} 分
              </span>
            </div>

            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border ${statusMeta.className}`}
            >
              {isCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
              {statusMeta.label}
            </span>
          </div>

          {/* タイトル */}
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight leading-snug">
            {course.title}
          </h1>

          {/* コース説明文（Markdown compact描画） */}
          <div className="mt-4 bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 rounded-xl p-4">
            {course.description && course.description.trim().length > 0 ? (
              <MarkdownRenderer
                content={course.description}
                variant="compact"
              />
            ) : (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                このコースで必要な基礎知識と実践手法を体系的に学びます。各単元を順番に進め、理解を確認しながら修了を目指しましょう。
              </p>
            )}
          </div>

          {/* 進捗バー */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs font-semibold mb-2">
              <span className="text-slate-600 dark:text-slate-400">
                学習進捗
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                {course.completed_lessons_count} / {course.total_lessons_count}{" "}
                単元完了（{course.progress_percentage}%）
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isCompleted
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : "bg-indigo-600 dark:bg-indigo-500"
                }`}
                style={{ width: `${course.progress_percentage}%` }}
              />
            </div>
          </div>

          {/* スマート開始CTA ＋ 飛び級サブCTA */}
          {(primaryCtaAction || course.has_quiz) && (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                {primaryCtaAction && (
                  <button
                    type="button"
                    onClick={primaryCtaAction}
                    className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold shadow-sm transition-all cursor-pointer ${
                      isCompleted
                        ? "bg-slate-800 hover:bg-slate-900 dark:bg-slate-200 dark:hover:bg-white text-white dark:text-slate-900"
                        : isInProgress
                          ? "bg-blue-600 hover:bg-blue-700 text-white"
                          : "bg-indigo-600 hover:bg-indigo-700 text-white"
                    }`}
                  >
                    {primaryCtaIcon}
                    <span>{primaryCtaLabel}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}

                {course.has_quiz && (
                  <button
                    type="button"
                    onClick={onSelectQuiz}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold border border-indigo-200 dark:border-indigo-700/80 bg-indigo-50/70 hover:bg-indigo-100/80 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer"
                  >
                    {isCompleted ? (
                      <>
                        <RotateCcw className="w-4 h-4" />
                        <span>修了テストに再挑戦</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        <span>修了テストへ直接挑戦（飛び級）</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {primaryCtaHint && (
                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  {primaryCtaHint}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 3. 修了条件 ＆ 獲得できる認定バッジ プレビューカード */}
      <section
        className={`grid grid-cols-1 gap-4 ${
          course.badge ? "lg:grid-cols-2" : ""
        }`}
      >
        {/* 修了条件カード */}
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                修了条件
              </h2>
            </div>

            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {course.has_quiz ? (
                <>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      修了確認テストで{" "}
                      <strong className="text-slate-900 dark:text-slate-100 font-bold">
                        {passingPct}% 以上
                      </strong>{" "}
                      を獲得して合格するとコース修了
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Zap className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span className="text-slate-600 dark:text-slate-400">
                      既習者は単元をスキップして修了テストへ直接挑戦（飛び級）できます
                    </span>
                  </li>
                  {requiredQuizCount > 0 && (
                    <li className="flex items-start gap-2">
                      <ListChecks className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span className="text-slate-600 dark:text-slate-400">
                        単元の必須確認テスト:{" "}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {requiredQuizCount} 件
                        </strong>
                        （修了テスト合格で一括完了）
                      </span>
                    </li>
                  )}
                </>
              ) : (
                <>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      全{" "}
                      <strong className="text-slate-900 dark:text-slate-100 font-bold">
                        {course.total_lessons_count} 単元
                      </strong>{" "}
                      を完了するとコース修了（修了確認テストなし）
                    </span>
                  </li>
                  {requiredQuizCount > 0 ? (
                    <li className="flex items-start gap-2">
                      <ListChecks className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        うち{" "}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {requiredQuizCount} 単元
                        </strong>{" "}
                        は確認テストへの合格が必須です
                      </span>
                    </li>
                  ) : (
                    <li className="flex items-start gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" />
                      <span className="text-slate-600 dark:text-slate-400">
                        必須の確認テストはありません。全単元を読了して修了できます
                      </span>
                    </li>
                  )}
                </>
              )}

              {optionalQuizCount > 0 && (
                <li className="flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span className="text-slate-600 dark:text-slate-400">
                    任意の確認テスト: {optionalQuizCount} 件（理解度チェック用）
                  </span>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* 認定バッジプレビューカード */}
        {course.badge && tierMeta && (
          <div
            className={`rounded-2xl border p-5 sm:p-6 shadow-xs bg-gradient-to-br flex flex-col justify-between ${tierMeta.cardAccentClass}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    獲得できる認定バッジ
                  </span>
                </div>
                {hasBadgeEarned ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                    <CheckCircle2 className="w-3 h-3" />
                    獲得済み
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                    未獲得
                  </span>
                )}
              </div>

              <div className="flex items-start gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl bg-gradient-to-br border-2 shadow-sm flex items-center justify-center shrink-0 ${tierMeta.iconWrapClass}`}
                >
                  <DynamicIcon
                    iconKey={course.badge.icon_type}
                    defaultIcon={Award}
                    className="w-7 h-7"
                    strokeWidth={1.8}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${tierMeta.badgeClass}`}
                    >
                      {tierMeta.label}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {course.badge.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {course.badge.description ||
                      "このコースの修了条件を達成すると授与される社内認定バッジです。"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4. カリキュラム全体ロードマップ一覧 */}
      <section className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              カリキュラム全体ロードマップ
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            全 {course.lessons.length} 単元
            {course.has_quiz ? " ＋ 修了確認テスト" : ""}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {course.lessons.length === 0 && !course.has_quiz && (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              このコースにはまだ単元が登録されていません。
            </div>
          )}

          {course.lessons.map((lesson, idx) => {
            const { label: typeLabel, Icon: TypeIcon } = getContentTypeMeta(
              lesson.content_type
            );
            const hasLessonQuiz = !!lesson.has_quiz;
            const isRequired = !!lesson.quiz_is_required;
            const isPassed = !!lesson.quiz_passed;
            const completedViaCourseQuiz =
              lesson.is_completed && hasLessonQuiz && isRequired && !isPassed;
            const questionCount = lesson.quiz_question_count;
            const bestScore = lesson.quiz_best_score;

            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onSelectLesson(lesson.id)}
                className="w-full text-left px-5 sm:px-6 py-4 flex items-center gap-3.5 sm:gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group cursor-pointer"
              >
                {/* 完了アイコン + 番号 */}
                <div className="flex items-center gap-3 shrink-0">
                  {lesson.is_completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-400 transition-colors" />
                  )}
                  <span className="w-6 text-center text-xs font-mono font-bold text-slate-400 dark:text-slate-500">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>

                {/* タイトル＆メタ情報 */}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                    {lesson.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <TypeIcon className="w-3 h-3" />
                      {typeLabel}
                    </span>

                    {hasLessonQuiz && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border border-transparent ${
                          isRequired
                            ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 dark:border-amber-800/60"
                            : "bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 dark:border-indigo-800/60"
                        }`}
                      >
                        {isRequired ? "必須テスト" : "任意テスト"}
                        {questionCount != null && questionCount > 0
                          ? `（${questionCount}問）`
                          : ""}
                      </span>
                    )}

                    {hasLessonQuiz && isPassed && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-transparent dark:border-emerald-800/60">
                        合格済
                        {bestScore != null ? ` ${bestScore}%` : ""}
                      </span>
                    )}

                    {hasLessonQuiz && !isPassed && bestScore != null && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        最高 {bestScore}%
                      </span>
                    )}

                    {completedViaCourseQuiz && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border border-transparent dark:border-teal-800/60">
                        修了テスト合格で完了
                      </span>
                    )}
                  </div>
                </div>

                {/* 右側矢印 */}
                <div className="shrink-0 flex items-center gap-2">
                  <span
                    className={`hidden sm:inline-block text-[11px] font-semibold ${
                      lesson.is_completed
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {lesson.is_completed ? "完了" : "未完了"}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            );
          })}

          {/* 修了確認テスト行 */}
          {course.has_quiz && (
            <button
              type="button"
              onClick={onSelectQuiz}
              className="w-full text-left px-5 sm:px-6 py-4 flex items-center gap-3.5 sm:gap-4 bg-indigo-50/40 dark:bg-indigo-950/20 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors group cursor-pointer"
            >
              <div className="flex items-center gap-3 shrink-0">
                {isCompleted ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <HelpCircle className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                )}
                <span className="w-6 text-center text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                  GOAL
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-indigo-950 dark:text-indigo-200 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
                  修了確認テスト（選択式クイズ）
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                    合格基準 {passingPct}% 以上
                    {course.badge ? "（バッジ授与）" : "（コース修了）"}
                  </span>
                  {isCompleted && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-transparent dark:border-emerald-800/60">
                      修了済
                    </span>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                <span className="hidden sm:inline-block text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  {isCompleted ? "再挑戦" : "挑戦する"}
                </span>
                <ChevronRight className="w-4 h-4 text-indigo-500 dark:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
