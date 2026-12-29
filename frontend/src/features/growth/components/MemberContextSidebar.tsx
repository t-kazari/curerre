"use client";

import React from "react";
import Link from "next/link";
import {
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileText,
  ListTodo,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { Badge, Card, CardContent, RoleBadge } from "@/components/ui";
import type { GrowthMemberSummary } from "@/lib/api";

interface MemberContextSidebarProps {
  summary: GrowthMemberSummary | null;
  loading?: boolean;
  isOwnView: boolean;
}

function getConditionMeta(score?: number | null): {
  label: string;
  variant: "success" | "info" | "warning" | "danger" | "default";
} {
  if (!score) return { label: "未記録", variant: "default" };
  if (score >= 5) return { label: `${score}/5 絶好調`, variant: "success" };
  if (score === 4) return { label: `${score}/5 良好`, variant: "info" };
  if (score === 3) return { label: `${score}/5 普通`, variant: "default" };
  if (score === 2) return { label: `${score}/5 やや疲れ`, variant: "warning" };
  return { label: `${score}/5 要フォロー`, variant: "danger" };
}

export function MemberContextSidebar({
  summary,
  loading = false,
  isOwnView,
}: MemberContextSidebarProps) {
  if (loading && !summary) {
    return (
      <Card>
        <CardContent className="space-y-4 animate-pulse">
          <div className="h-5 w-2/3 rounded bg-canvas-subtle" />
          <div className="h-20 rounded-xl bg-canvas-subtle" />
          <div className="h-28 rounded-xl bg-canvas-subtle" />
          <div className="h-32 rounded-xl bg-canvas-subtle" />
        </CardContent>
      </Card>
    );
  }

  if (!summary) {
    return (
      <Card>
        <CardContent className="text-xs text-fg-secondary py-8 text-center">
          メンバーコンテキストを読み込めませんでした。
        </CardContent>
      </Card>
    );
  }

  const conditionMeta = getConditionMeta(summary.latest_condition_score);
  const topGaps = summary.skill_gaps.slice(0, 5);
  const recentHistories = summary.recent_skill_histories.slice(0, 3);

  return (
    <aside className="space-y-4">
      {/* メンバー基本コンテキスト */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 dark:bg-indigo-500 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                {summary.user_name.charAt(0)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-sm font-extrabold text-foreground truncate">
                    {summary.user_name}
                  </h2>
                  {isOwnView && (
                    <Badge variant="info" size="sm">
                      本人
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-fg-secondary truncate">
                  {summary.department || "所属未設定"}
                </p>
              </div>
            </div>
            <RoleBadge role={summary.role} />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {summary.is_mentor && (
              <Badge variant="purple" size="sm">
                <Sparkles className="w-3 h-3" />
                メンター
              </Badge>
            )}
            <Badge variant="success" size="sm">
              <Award className="w-3 h-3" />
              公認スキル {summary.endorsed_skills_count}件
            </Badge>
            {summary.pending_endorsements_count > 0 && (
              <Badge variant="warning" size="sm">
                承認待ち {summary.pending_endorsements_count}件
              </Badge>
            )}
          </div>

          {/* 目標職種・キャリアメモ */}
          <div className="p-3 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-fg-muted uppercase tracking-wider">
              <Compass className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>目標職種</span>
            </div>
            <div className="text-xs font-bold text-foreground">
              {summary.target_job_type_name || "未設定"}
            </div>
            {summary.target_career_notes && (
              <p className="text-[11px] text-fg-secondary leading-relaxed line-clamp-3">
                {summary.target_career_notes}
              </p>
            )}
          </div>

          {/* 経歴書・ダッシュボードへのショートカット */}
          <div className="flex items-center gap-2">
            <Link
              href={isOwnView ? "/?tab=career" : `/career/${summary.user_id}`}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-subtle bg-surface-card hover:bg-canvas-subtle text-xs font-semibold text-foreground transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>業務経歴書を見る</span>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 参画案件・稼働状況 */}
      {((summary.active_projects && summary.active_projects.length > 0) ||
        summary.total_allocation_pct !== undefined) && (
        <Card>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                <Briefcase className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                <span>参画案件・稼働状況</span>
              </div>
              <Link
                href="/projects"
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
              >
                案件管理 →
              </Link>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-fg-secondary font-medium">合算稼働率</span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-extrabold tabular-nums ${
                      (summary.total_allocation_pct ?? 0) > 100
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-foreground"
                    }`}
                  >
                    {summary.total_allocation_pct ?? 0}%
                  </span>
                  {(summary.total_allocation_pct ?? 0) > 100 && (
                    <Badge variant="danger" size="sm">
                      過負荷
                    </Badge>
                  )}
                  {summary.has_releasing_soon_project && (
                    <Badge variant="warning" size="sm">
                      終了間近
                    </Badge>
                  )}
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-canvas-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    (summary.total_allocation_pct ?? 0) > 100
                      ? "bg-rose-500"
                      : (summary.total_allocation_pct ?? 0) === 100
                      ? "bg-emerald-500"
                      : (summary.total_allocation_pct ?? 0) > 0
                      ? "bg-amber-500"
                      : "bg-slate-300 dark:bg-slate-600"
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, summary.total_allocation_pct ?? 0))}%`,
                  }}
                />
              </div>
            </div>

            {summary.active_projects && summary.active_projects.length > 0 ? (
              <div className="space-y-1.5">
                {summary.active_projects.map((proj) => (
                  <div
                    key={proj.assignment_id}
                    className="p-2.5 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-foreground leading-snug">
                        {proj.project_name}
                      </span>
                      <span className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                        {proj.allocation_percentage}%
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-fg-secondary">
                      {proj.account_name && <span>{proj.account_name}</span>}
                      {proj.account_name && proj.role_name && <span>/</span>}
                      {proj.role_name && <span>{proj.role_name}</span>}
                      {proj.end_date && (
                        <span className="text-fg-muted">〜{proj.end_date}</span>
                      )}
                      {proj.is_releasing_soon && (
                        <Badge variant="warning" size="sm">
                          終了間近
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-fg-muted italic">
                現在稼働中の参画案件はありません。
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* 目標達成率 & 1on1 状況サマリ */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
            <Target className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
            <span>目標・1on1 サマリ</span>
          </div>

          {/* 目標達成率バー */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-fg-secondary font-medium">平均目標進捗率</span>
              <span className="font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {summary.avg_goal_progress_pct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-canvas-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, summary.avg_goal_progress_pct))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-fg-muted">
              <span>達成: {summary.goals_achieved}件</span>
              <span>進行中: {summary.goals_in_progress}件</span>
              <span>合計: {summary.goals_total}件</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="p-2.5 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1">
              <div className="flex items-center gap-1 text-[11px] text-fg-muted font-medium">
                <CalendarClock className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                <span>直近1on1</span>
              </div>
              <div className="text-xs font-bold text-foreground tabular-nums">
                {summary.latest_one_on_one_date || "記録なし"}
              </div>
              <Badge variant={conditionMeta.variant} size="sm">
                {conditionMeta.label}
              </Badge>
            </div>

            <div className="p-2.5 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1">
              <div className="flex items-center gap-1 text-[11px] text-fg-muted font-medium">
                <ListTodo className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                <span>保留アクション</span>
              </div>
              <div className="text-lg font-extrabold text-foreground tabular-nums leading-tight">
                {summary.pending_action_items_count}
                <span className="text-xs font-semibold text-fg-secondary ml-0.5">件</span>
              </div>
              <div className="text-[11px] text-fg-muted">
                {summary.pending_action_items_count === 0 ? "すべて完了" : "要フォロー"}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* スキルギャップ上位 */}
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
              <TrendingUp className="w-4 h-4 text-rose-500 dark:text-rose-400" />
              <span>スキルギャップ上位</span>
            </div>
            <span className="text-[11px] text-fg-muted">目標職種比</span>
          </div>

          {topGaps.length === 0 ? (
            <div className="p-3 rounded-xl bg-canvas-subtle border border-border-subtle text-xs text-fg-secondary flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                {summary.target_job_type_name
                  ? "目標職種のベンチマークとのギャップはありません"
                  : "目標職種を設定するとスキルギャップが表示されます"}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {topGaps.map((item) => (
                <div
                  key={item.skill_id}
                  className="p-2.5 rounded-xl bg-canvas-subtle border border-border-subtle space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground truncate">
                      {item.skill_name}
                    </span>
                    <Badge variant={item.gap >= 2 ? "danger" : "warning"} size="sm">
                      -{item.gap}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-fg-secondary">
                    <span className="flex items-center gap-1.5">
                      <span>自己 Lv.{item.current_level}</span>
                      {item.endorsed_level != null && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          (公認 Lv.{item.endorsed_level})
                        </span>
                      )}
                    </span>
                    <span className="font-semibold text-foreground">
                      目標 Lv.{item.target_level}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {recentHistories.length > 0 && (
            <div className="pt-2 border-t border-border-subtle space-y-2">
              <div className="text-[11px] font-bold text-fg-muted">直近のスキル変動</div>
              <div className="space-y-1.5">
                {recentHistories.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between text-[11px] text-fg-secondary"
                  >
                    <span className="truncate font-medium text-foreground">
                      {h.skill_name}
                    </span>
                    <span className="shrink-0 font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                      Lv.{h.previous_level} → Lv.{h.new_level}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </aside>
  );
}
