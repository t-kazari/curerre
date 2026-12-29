"use client";

import React from "react";
import Link from "next/link";
import { NextActionsResponse } from "@/lib/api";
import {
  Play,
  Sparkles,
  Calendar,
  ArrowRight,
  Clock,
  BookOpen,
  Users,
  Edit3,
  BarChart3,
  Grid,
  CheckCircle2,
  ClipboardCheck,
  AlertTriangle,
} from "lucide-react";

interface NextActionCardProps {
  data: NextActionsResponse;
  userRole: string;
  isMentor: boolean;
}

export default function NextActionCard({ data, userRole, isMentor }: NextActionCardProps) {
  const {
    in_progress_courses = [],
    recommended_courses = [],
    upcoming_events = [],
    role_summary,
  } = data;

  const isManagerOrAdmin = userRole === "manager" || userRole === "admin";
  const isCreatorOrMentor = userRole === "creator" || userRole === "admin" || isMentor;

  const formatEventDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
        d.getMinutes()
      ).padStart(2, "0")}`;
    } catch {
      return iso;
    }
  };

  const hasLearningCards =
    in_progress_courses.length > 0 || recommended_courses.length > 0 || upcoming_events.length > 0;

  const alertItems = role_summary
    ? [
        {
          key: "pending_drafts",
          label: "下書きレビュー待ち",
          count: role_summary.pending_drafts_count ?? 0,
          href: "/admin/reviews",
          tone: "amber" as const,
        },
        {
          key: "pending_endorsements",
          label: "スキル承認待ち",
          count: role_summary.pending_endorsements_count ?? 0,
          href: "/growth?tab=endorsements",
          tone: "amber" as const,
        },
        {
          key: "overloaded_members",
          label: "過負荷メンバー (>100%)",
          count: role_summary.overloaded_members_count ?? 0,
          href: "/projects?tab=members&avail=overloaded",
          tone: "rose" as const,
        },
        {
          key: "releasing_soon",
          label: "60日以内終了予定",
          count: role_summary.releasing_soon_count ?? 0,
          href: "/projects?tab=releasing",
          tone: "amber" as const,
        },
        {
          key: "incomplete_onboarding_subordinates",
          label: "部下の初期設定未完",
          count: role_summary.incomplete_onboarding_subordinates_count ?? 0,
          href: "/supervisors",
          tone: "indigo" as const,
        },
        {
          key: "unassigned_supervisor_users",
          label: "上司未割当社員",
          count: role_summary.unassigned_supervisor_users_count ?? 0,
          href: "/supervisors?unassigned=1",
          tone: "indigo" as const,
        },
      ].filter((item) => item.count > 0)
    : [];

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
      {alertItems.length > 0 && (
        <div className="rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 shrink-0">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>今すぐ対応が必要な項目</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {alertItems.map((item) => {
              const chipToneClass =
                item.tone === "rose"
                  ? "bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-950/90 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                  : item.tone === "indigo"
                  ? "bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-950/90 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                  : "bg-white hover:bg-amber-100/70 dark:bg-slate-900/80 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200 border-amber-300/80 dark:border-amber-700";
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${chipToneClass}`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono">{item.count}件</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>ネクストアクション</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            今の学習状況や目標職種に合わせて、次に進めるべきアクションをピックアップしています。
          </p>
        </div>

        {/* ロール別の業務クイック導線（管理職・作成者・管理者） */}
        {(isManagerOrAdmin || isCreatorOrMentor) && (
          <div className="flex flex-wrap items-center gap-2">
            {isManagerOrAdmin && role_summary && (
              <>
                <Link
                  href="/admin/reviews"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    (role_summary.pending_drafts_count || 0) > 0
                      ? "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-300/90 dark:border-amber-700"
                      : "bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>
                    下書きレビュー
                    {(role_summary.pending_drafts_count || 0) > 0
                      ? ` (${role_summary.pending_drafts_count}件)`
                      : ""}
                  </span>
                </Link>
                <Link
                  href="/admin/matrix"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800 transition-colors"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>マトリクス分析</span>
                </Link>
                <Link
                  href="/analytics"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>統合分析</span>
                </Link>
                {role_summary.subordinates_count > 0 && (
                  <Link
                    href="/supervisors"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      担当部下 {role_summary.subordinates_count}名
                      {role_summary.incomplete_onboarding_subordinates_count > 0
                        ? ` (初期設定未完 ${role_summary.incomplete_onboarding_subordinates_count}名)`
                        : ""}
                    </span>
                  </Link>
                )}
              </>
            )}
            {isCreatorOrMentor && (
              <Link
                href="/admin/courses"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>
                  コース編集・管理
                  {role_summary && role_summary.draft_courses_count > 0
                    ? ` (下書き ${role_summary.draft_courses_count})`
                    : ""}
                </span>
              </Link>
            )}
          </div>
        )}
      </div>

      {!hasLearningCards ? (
        <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-indigo-500 shrink-0" />
            <p className="text-xs text-slate-600 dark:text-slate-400">
              公開中の学習コースやイベントをチェックして、新しいスキルアップを始めましょう。
            </p>
          </div>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
          >
            <span>学習コース一覧へ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. 受講中コースの再開 */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-md">
                  <Play className="w-3 h-3 fill-current" />
                  学習を再開
                </span>
                <Link
                  href="/courses"
                  className="text-[11px] font-semibold text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  一覧 →
                </Link>
              </div>

              {in_progress_courses.length > 0 ? (
                <div className="space-y-2.5">
                  {in_progress_courses.slice(0, 2).map((c) => {
                    const href = c.next_lesson_id
                      ? `/courses/${c.course_id}?lesson=${c.next_lesson_id}`
                      : `/courses/${c.course_id}`;
                    return (
                      <Link
                        key={c.course_id}
                        href={href}
                        className="block p-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition-all group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 line-clamp-1">
                            {c.title}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">
                            {c.progress_percentage}%
                          </span>
                        </div>
                        {c.next_lesson_title && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                            次: {c.next_lesson_title}
                          </p>
                        )}
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                            style={{ width: `${c.progress_percentage}%` }}
                          />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-white dark:bg-[#121824] border border-dashed border-slate-200 dark:border-slate-800 text-center py-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">受講中のコースはありません</p>
                  <Link
                    href="/courses"
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline mt-1.5"
                  >
                    <span>コースを探す</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* 2. 目標職種ギャップを埋めるおすすめコース */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md">
                  <Sparkles className="w-3 h-3" />
                  おすすめコース
                </span>
                <Link
                  href="/courses"
                  className="text-[11px] font-semibold text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  すべて →
                </Link>
              </div>

              {recommended_courses.length > 0 ? (
                <div className="space-y-2.5">
                  {recommended_courses.slice(0, 2).map((c) => {
                    const diffLabel =
                      c.difficulty_level === "beginner"
                        ? "初級"
                        : c.difficulty_level === "advanced"
                        ? "上級"
                        : "中級";
                    return (
                      <Link
                        key={c.id}
                        href={`/courses/${c.id}`}
                        className="block p-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 line-clamp-1">
                            {c.title}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 shrink-0" />
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                            {diffLabel}
                          </span>
                          {c.skill_name && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {c.skill_name}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 flex items-center gap-0.5">
                            <Clock className="w-3 h-3" />約{c.estimated_minutes}分
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-white dark:bg-[#121824] border border-dashed border-slate-200 dark:border-slate-800 text-center py-5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">おすすめコースはすべて受講済みです</p>
                </div>
              )}
            </div>
          </div>

          {/* 3. 直近の勉強会・イベント */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md">
                  <Calendar className="w-3 h-3" />
                  直近イベント
                </span>
                <Link
                  href="/events"
                  className="text-[11px] font-semibold text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  一覧 →
                </Link>
              </div>

              {upcoming_events.length > 0 ? (
                <div className="space-y-2.5">
                  {upcoming_events.slice(0, 2).map((ev) => (
                    <Link
                      key={ev.id}
                      href="/events"
                      className="block p-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 line-clamp-1">
                          {ev.title}
                        </span>
                        {ev.is_participating && (
                          <span className="text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.2 rounded shrink-0">
                            参加予定
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{formatEventDate(ev.start_time)}</span>
                        {ev.skill_name && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                            {ev.skill_name}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-white dark:bg-[#121824] border border-dashed border-slate-200 dark:border-slate-800 text-center py-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">直近の開催予定イベントはありません</p>
                  <Link
                    href="/events"
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline mt-1.5"
                  >
                    <span>イベントを企画する</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
