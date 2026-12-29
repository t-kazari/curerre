"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import {
  CourseBrief,
  MyProjectsResponse,
  Skill,
  SkillCategory,
  UserSkillSummary,
} from "@/lib/api";
import { SkillEndorseRequestModal } from "@/features/growth/components/SkillEndorseRequestModal";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  BookOpen,
  Sparkles,
  ArrowUpRight,
  Award,
  Clock,
  Send,
} from "lucide-react";

interface SkillChecklistProps {
  categories: SkillCategory[];
  userSkills: UserSkillSummary[];
  onToggleCheck: (skillId: number, itemId: number) => Promise<{ oldLevel: number; newLevel: number } | void>;
  /** 目標職種のベンチマークなど、強調・優先表示するスキルID一覧 */
  highlightedSkillIds?: number[];
  /** 初期展開しておくスキルID一覧 */
  defaultExpandedSkillIds?: number[];
  /** 自動展開＆スクロール対象スキルID（URLクエリ等から指定） */
  focusSkillId?: number | null;
  /** スキルID -> 関連公開コース一覧マップ（スキル↔学習コース相互導線用） */
  skillCourseMap?: Record<string, CourseBrief[]>;
  /** オンボーディング向け：重点スキルを優先表示し、その他は折り畳みトグルにする */
  compactMode?: boolean;
  /** ヘッダータイトルの上書き */
  title?: string;
  /** サブタイトルの上書き */
  subtitle?: string;
  /** 公認申請ボタンの表示許可（自分のダッシュボード等） */
  allowEndorseRequest?: boolean;
  /** 公認申請完了後の再取得コールバック */
  onEndorseRequested?: () => Promise<void> | void;
  /** モーダル用の参画案件データ（省略時はモーダル内で取得） */
  myProjects?: MyProjectsResponse | null;
}

export default function SkillChecklist({
  categories,
  userSkills,
  onToggleCheck,
  highlightedSkillIds = [],
  defaultExpandedSkillIds = [],
  focusSkillId = null,
  skillCourseMap,
  compactMode = false,
  title = "スキル詳細チェックリスト",
  subtitle = "各項目をチェックすると、配点に応じて合計スコアとスキルレベル (1〜5) が即時計算・反映されます。",
  allowEndorseRequest = false,
  onEndorseRequested,
  myProjects,
}: SkillChecklistProps) {
  const [expandedOverrides, setExpandedOverrides] = useState<Record<number, boolean>>({});
  const [showAllInCompact, setShowAllInCompact] = useState(false);
  const [showHighlightedOnly, setShowHighlightedOnly] = useState(false);
  const [levelUpSkillId, setLevelUpSkillId] = useState<number | null>(null);
  const [levelUpMessage, setLevelUpMessage] = useState<string | null>(null);
  const [endorseModalSkillId, setEndorseModalSkillId] = useState<number | null>(null);
  const skillRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const modalSkills = useMemo(
    () =>
      categories.flatMap((c) =>
        c.skills.map((sk) => ({
          id: sk.id,
          name: sk.name,
          categoryName: c.name,
        }))
      ),
    [categories]
  );

  const highlightedSet = useMemo(() => new Set(highlightedSkillIds), [highlightedSkillIds]);
  const defaultExpandedSet = useMemo(() => {
    const next = new Set(defaultExpandedSkillIds);
    if (focusSkillId != null) {
      next.add(focusSkillId);
    }
    return next;
  }, [defaultExpandedSkillIds, focusSkillId]);

  useEffect(() => {
    if (focusSkillId == null) return;
    const rafId = window.requestAnimationFrame(() => {
      const targetEl = skillRefs.current[focusSkillId];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusSkillId, categories]);

  const isSkillExpanded = (skillId: number) =>
    expandedOverrides[skillId] ?? defaultExpandedSet.has(skillId);

  const toggleAccordion = (skillId: number) => {
    setExpandedOverrides((prev) => ({
      ...prev,
      [skillId]: !(prev[skillId] ?? defaultExpandedSet.has(skillId)),
    }));
  };

  const handleCheck = async (skillId: number, itemId: number, skillName: string) => {
    const result = await onToggleCheck(skillId, itemId);
    if (result && result.newLevel > result.oldLevel) {
      setLevelUpSkillId(skillId);
      setLevelUpMessage(`${skillName} のスキルレベルが Lv.${result.newLevel} に昇格しました`);

      setTimeout(() => {
        setLevelUpSkillId(null);
        setLevelUpMessage(null);
      }, 4000);
    }
  };

  const renderSkillCard = (skill: Skill) => {
    const userSkill = userSkills.find((s) => s.skill_id === skill.id);
    const isExpanded = isSkillExpanded(skill.id);
    const isHighlighted = highlightedSet.has(skill.id);
    const currentLevel = userSkill?.level || 1;
    const totalPoint = userSkill?.total_point ?? 0;
    const checkedIds = userSkill?.checked_item_ids || [];
    const isGlow = levelUpSkillId === skill.id;
    const relatedCourses = skillCourseMap ? skillCourseMap[String(skill.id)] || [] : [];
    const endorsedLevel = userSkill?.endorsed_level ?? null;
    const endorsedByName = userSkill?.endorsed_by_name ?? null;
    const endorsementNote = userSkill?.endorsement_note ?? null;
    const pendingEndorsementId = userSkill?.pending_endorsement_id ?? null;
    const canRequestEndorse =
      allowEndorseRequest &&
      !compactMode &&
      pendingEndorsementId == null &&
      (endorsedLevel == null || currentLevel > endorsedLevel);

    // 次のレベルまでの必要ポイント計算
    const nextThreshold = skill.thresholds.find((th) => th.level === currentLevel + 1);
    const currentThreshold = skill.thresholds.find((th) => th.level === currentLevel);
    const pointsToNext = nextThreshold ? Math.max(0, nextThreshold.min_point - totalPoint) : null;

    // レベル内プログレス率
    let progressPct = 100;
    if (nextThreshold && currentThreshold) {
      const range = nextThreshold.min_point - currentThreshold.min_point;
      const currentInRange = totalPoint - currentThreshold.min_point;
      progressPct = range > 0 ? Math.min(100, Math.max(0, Math.round((currentInRange / range) * 100))) : 100;
    }

    return (
      <div
        key={skill.id}
        ref={(el) => {
          skillRefs.current[skill.id] = el;
        }}
        className={`border rounded-xl overflow-hidden transition-all duration-300 ${
          isGlow
            ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-md bg-indigo-50/10"
            : focusSkillId === skill.id
            ? "border-indigo-500 ring-2 ring-indigo-500/25 shadow-md"
            : isHighlighted
            ? "border-indigo-300/90 dark:border-indigo-700/80 shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600"
            : "border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700"
        }`}
      >
        {/* アコーディオンヘッダー（button 内に Link をネストしない構造） */}
        <div className="w-full px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-[#161d2d]/60 hover:bg-slate-100/70 dark:hover:bg-[#1a2336] flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors">
          <button
            type="button"
            onClick={() => toggleAccordion(skill.id)}
            aria-expanded={isExpanded}
            className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left cursor-pointer min-w-0"
          >
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{skill.name}</span>
              {isHighlighted && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-full">
                  <Sparkles className="w-2.5 h-2.5" />
                  目標職種の重点
                </span>
              )}
              {endorsedLevel != null && (
                <span
                  title={
                    [
                      endorsedByName ? `承認者: ${endorsedByName}` : null,
                      endorsementNote ? `コメント: ${endorsementNote}` : null,
                    ]
                      .filter(Boolean)
                      .join(" / ") || `上長公認 Lv.${endorsedLevel}`
                  }
                  className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full"
                >
                  <Award className="w-2.5 h-2.5 shrink-0" />
                  <span>上長公認 Lv.{endorsedLevel}</span>
                </span>
              )}
              {endorsedLevel != null && (endorsedByName || endorsementNote) && (
                <span
                  title={[
                    endorsedByName ? `承認者: ${endorsedByName}` : null,
                    endorsementNote,
                  ]
                    .filter(Boolean)
                    .join(" / ")}
                  className="text-[11px] text-emerald-700 dark:text-emerald-300/90 truncate max-w-[240px]"
                >
                  {endorsedByName ? `承認: ${endorsedByName}` : ""}
                  {endorsedByName && endorsementNote ? " / " : ""}
                  {endorsementNote ? endorsementNote : ""}
                </span>
              )}
              {pendingEndorsementId != null && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
                  <Clock className="w-2.5 h-2.5 shrink-0" />
                  <span>公認申請中</span>
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden md:inline">
                {skill.description}
              </span>
            </div>

            {/* レベル・素点・あと○ptプログレス */}
            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
              {/* プログレスバー */}
              {pointsToNext !== null ? (
                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                  <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                    次Lvまで <span className="font-bold text-indigo-600 dark:text-indigo-400">あと {pointsToNext}pt</span>
                  </span>
                  <div className="w-14 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <span className="text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-bold px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                  MAX LEVEL
                </span>
              )}

              <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-600 text-white shadow-xs">
                Lv.{currentLevel}
              </span>
              <span className="text-xs text-slate-700 dark:text-slate-300 font-mono font-semibold bg-white dark:bg-slate-800 px-2 py-1 rounded border border-slate-200 dark:border-slate-700">
                {totalPoint} pt
              </span>
              {isExpanded ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </button>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {canRequestEndorse && (
              <button
                type="button"
                onClick={() => setEndorseModalSkillId(skill.id)}
                className="inline-flex items-center gap-1 self-start sm:self-center text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 px-2.5 py-1 rounded-md transition-colors shrink-0 cursor-pointer"
                title={`${skill.name} のスキル公認を申請する`}
              >
                <Send className="w-3 h-3" />
                <span>公認申請</span>
              </button>
            )}
            {relatedCourses.length > 0 && !compactMode && (
              <Link
                href={`/courses?skill_id=${skill.id}`}
                className="inline-flex items-center gap-1 self-start sm:self-center text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800 px-2.5 py-1 rounded-md transition-colors shrink-0"
                title={`${skill.name} に関連する学習コースを見る`}
              >
                <BookOpen className="w-3 h-3" />
                <span>関連コース ({relatedCourses.length})</span>
              </Link>
            )}
          </div>
        </div>

        {/* アコーディオン本体 */}
        {isExpanded && (
          <div className="p-4 sm:p-5 bg-white dark:bg-[#121824] border-t border-slate-100 dark:border-slate-800 space-y-4">
            {/* 公認ステータス詳細（公認済み / 申請中の場合） */}
            {(endorsedLevel != null || pendingEndorsementId != null) && (
              <div
                className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  endorsedLevel != null
                    ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200"
                    : "bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200"
                }`}
              >
                <div className="space-y-0.5">
                  {endorsedLevel != null && (
                    <p className="font-bold flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        上長公認 Lv.{endorsedLevel}
                        {endorsedByName ? `（承認者: ${endorsedByName}）` : ""}
                      </span>
                    </p>
                  )}
                  {endorsedLevel != null && endorsementNote && (
                    <p className="text-[11px] opacity-90 pl-5 whitespace-pre-wrap">
                      {endorsementNote}
                    </p>
                  )}
                  {pendingEndorsementId != null && (
                    <p className="font-semibold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>現在このスキルの公認申請をレビュー中です。</span>
                    </p>
                  )}
                </div>
              </div>
            )}
            {/* 閾値基準 ＆ 関連学習コースリンク */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg text-xs text-slate-600 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-700 dark:text-slate-300">レベル判定基準:</span>
                {skill.thresholds.map((th) => (
                  <span
                    key={th.id}
                    className={`px-2 py-0.5 rounded text-xs ${
                      th.level === currentLevel
                        ? "bg-indigo-600 text-white font-bold"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                    }`}
                  >
                    Lv.{th.level}: {th.min_point}~{th.max_point === 999 ? "∞" : th.max_point}pt
                  </span>
                ))}
              </div>
              {relatedCourses.length > 0 && !compactMode && (
                <Link
                  href={`/courses?skill_id=${skill.id}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                >
                  <span>このスキルを学ぶ</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            {/* チェック項目グリッド */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {skill.items.map((item) => {
                const isChecked = checkedIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      isChecked
                        ? "bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/80 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "bg-white dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleCheck(skill.id, item.id, skill.name)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <div className="flex-1 text-xs leading-relaxed font-medium">
                      <span>{item.title}</span>
                    </div>
                    <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
                      +{item.point}pt
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // compactMode かつ highlightedSkillIds がある場合は重点スキルを先頭にまとめる
  const prioritySkills = useMemo(() => {
    if (!compactMode || highlightedSkillIds.length === 0) return [];
    return categories.flatMap((c) => c.skills).filter((s) => highlightedSet.has(s.id));
  }, [categories, compactMode, highlightedSet, highlightedSkillIds.length]);

  const remainingCategories = useMemo(() => {
    if (!compactMode || highlightedSkillIds.length === 0) return categories;
    return categories
      .map((c) => ({
        ...c,
        skills: c.skills.filter((s) => !highlightedSet.has(s.id)),
      }))
      .filter((c) => c.skills.length > 0);
  }, [categories, compactMode, highlightedSet, highlightedSkillIds.length]);

  const remainingSkillCount = remainingCategories.reduce((sum, c) => sum + c.skills.length, 0);

  const visibleCategories = useMemo(() => {
    if (!showHighlightedOnly || highlightedSkillIds.length === 0 || compactMode) {
      return categories;
    }
    return categories
      .map((c) => ({
        ...c,
        skills: c.skills.filter(
          (s) => highlightedSet.has(s.id) || (focusSkillId != null && s.id === focusSkillId)
        ),
      }))
      .filter((c) => c.skills.length > 0);
  }, [categories, showHighlightedOnly, highlightedSkillIds.length, compactMode, highlightedSet, focusSkillId]);

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-6">
      {/* レベルアップ通知バナー */}
      {levelUpMessage && (
        <div className="bg-indigo-600 dark:bg-indigo-950/90 text-white p-4 rounded-xl shadow-md border border-indigo-400/30 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/40 border border-indigo-400/40 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4 text-indigo-200" />
            </div>
            <div>
              <p className="text-xs font-semibold text-indigo-200 uppercase tracking-wider">Level Promotion</p>
              <p className="font-bold text-sm sm:text-base text-white">{levelUpMessage}</p>
            </div>
          </div>
          <span className="text-xs font-mono text-indigo-200 bg-indigo-900/60 px-2.5 py-1 rounded-md border border-indigo-700/50">
            CONFIRMED
          </span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>{title}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
        </div>
        {highlightedSkillIds.length > 0 && !compactMode && (
          <button
            type="button"
            onClick={() => setShowHighlightedOnly((prev) => !prev)}
            aria-pressed={showHighlightedOnly}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors shrink-0 cursor-pointer self-start ${
              showHighlightedOnly
                ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
                : "bg-indigo-50/70 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>重点スキルのみ表示</span>
          </button>
        )}
      </div>

      {/* compactMode（オンボーディング向け）: 重点スキルを優先展開 + その他トグル */}
      {compactMode && prioritySkills.length > 0 ? (
        <div className="space-y-5">
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/80 px-3 py-1.5 rounded-lg flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>選択した目標職種の重点スキル（まずはここからチェック）</span>
            </h3>
            <div className="space-y-2.5">{prioritySkills.map((skill) => renderSkillCard(skill))}</div>
          </div>

          {remainingSkillCount > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <button
                type="button"
                onClick={() => setShowAllInCompact((prev) => !prev)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {showAllInCompact ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>その他のスキルを閉じる</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span>その他のスキルも表示する（残り {remainingSkillCount} スキル）</span>
                  </>
                )}
              </button>

              {showAllInCompact && (
                <div className="space-y-6">
                  {remainingCategories.map((category) => (
                    <div key={category.id} className="space-y-3">
                      <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-lg flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400"></span>
                        <span>{category.name}</span>
                      </h3>
                      <div className="space-y-2.5">{category.skills.map((skill) => renderSkillCard(skill))}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* 通常表示（ダッシュボード等）：カテゴリ別に全スキル表示 */
        <div className="space-y-6">
          {visibleCategories.map((category) => (
            <div key={category.id} className="space-y-3">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-lg flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400"></span>
                <span>{category.name}</span>
              </h3>
              <div className="space-y-2.5">{category.skills.map((skill) => renderSkillCard(skill))}</div>
            </div>
          ))}
        </div>
      )}

      {allowEndorseRequest && (
        <SkillEndorseRequestModal
          open={endorseModalSkillId !== null}
          onClose={() => setEndorseModalSkillId(null)}
          initialSkillId={endorseModalSkillId}
          skills={modalSkills}
          userSkills={userSkills}
          myProjects={myProjects}
          onSubmitted={async () => {
            await onEndorseRequested?.();
          }}
        />
      )}
    </div>
  );
}
