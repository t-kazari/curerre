"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Certification,
  JobType,
  OnboardingCertificationInput,
  SkillCategory,
  UserPublicProfile,
  UserSkillSummary,
  submitOnboardingApi,
} from "@/lib/api";
import {
  calculateJobReadiness,
  countActiveSkills,
  toggleSkillItemLocally,
} from "@/lib/skillCalc";
import { useCurrentUser } from "@/context/UserContext";
import SkillChecklist from "@/components/dashboard/SkillChecklist";
import {
  Target,
  CheckCircle2,
  Award,
  ArrowRight,
  ArrowLeft,
  Briefcase,
  Sparkles,
  Plus,
  Trash2,
  ShieldCheck,
  MessageSquare,
  Check,
  AlertCircle,
} from "lucide-react";

interface OnboardingWizardProps {
  profile: UserPublicProfile;
  categories: SkillCategory[];
  jobTypes: JobType[];
  allCertifications: Certification[];
}

interface SelectedCertEntry {
  certification_id: number;
  name: string;
  issuer?: string;
  acquired_date: string;
}

const STEPS = [
  { id: 1, title: "目標設定", subtitle: "目指す職種・キャリアメモ", icon: Target },
  { id: 2, title: "初期スキル", subtitle: "重点スキルの現在地チェック", icon: CheckCircle2 },
  { id: 3, title: "資格・メンター", subtitle: "任意・そのまま完了OK", icon: Award },
] as const;

export default function OnboardingWizard({
  profile,
  categories,
  jobTypes,
  allCertifications,
}: OnboardingWizardProps) {
  const router = useRouter();
  const { currentUser, refreshCurrentUser } = useCurrentUser();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const goToStep = (nextStep: 1 | 2 | 3) => {
    setStep(nextStep);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Step 1 state
  const [targetJobTypeId, setTargetJobTypeId] = useState<number | null>(
    profile.target_job_type_id ?? null
  );
  const [careerNotes, setCareerNotes] = useState<string>(profile.target_career_notes ?? "");

  // Step 2 state (ローカル即時計算用)
  const [localSkills, setLocalSkills] = useState<UserSkillSummary[]>(profile.skills || []);

  // Step 3 state (保有資格・メンター希望・Teams ID — すべて任意)
  const [selectedCerts, setSelectedCerts] = useState<SelectedCertEntry[]>(() =>
    (profile.certifications || []).map((uc) => ({
      certification_id: uc.certification_id,
      name: uc.name,
      issuer: uc.issuer,
      acquired_date: uc.acquired_date || "",
    }))
  );
  const [pickerCertId, setPickerCertId] = useState<number | "">("");
  const [pickerAcquiredDate, setPickerAcquiredDate] = useState<string>("");
  const [isMentor, setIsMentor] = useState<boolean>(Boolean(profile.is_mentor));
  const [teamsId, setTeamsId] = useState<string>(profile.teams_id ?? "");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedJobType = useMemo(
    () => jobTypes.find((j) => j.id === targetJobTypeId) ?? null,
    [jobTypes, targetJobTypeId]
  );

  // 選択された目標職種の重点スキルID一覧
  const highlightedSkillIds = useMemo(
    () => (selectedJobType ? selectedJobType.benchmarks.map((b) => b.skill_id) : []),
    [selectedJobType]
  );

  // Step 2 のリアルタイム指標
  const readinessPct = useMemo(
    () => calculateJobReadiness(localSkills, selectedJobType),
    [localSkills, selectedJobType]
  );
  const activeSkillsCount = useMemo(() => countActiveSkills(localSkills), [localSkills]);
  const totalCheckedItemsCount = useMemo(
    () => localSkills.reduce((sum, s) => sum + (s.checked_item_ids?.length || 0), 0),
    [localSkills]
  );

  // Step 2: ローカル即時トグル（完了時に一括トランザクション保存）
  const handleToggleSkillCheck = async (
    skillId: number,
    itemId: number
  ): Promise<{ oldLevel: number; newLevel: number }> => {
    const result = toggleSkillItemLocally(categories, localSkills, skillId, itemId);
    setLocalSkills(result.updatedSkills);
    return { oldLevel: result.oldLevel, newLevel: result.newLevel };
  };

  // Step 3: 資格追加
  const handleAddCertEntry = () => {
    if (!pickerCertId) return;
    const certIdNum = Number(pickerCertId);
    const master = allCertifications.find((c) => c.id === certIdNum);
    if (!master) return;

    setSelectedCerts((prev) => {
      if (prev.some((c) => c.certification_id === certIdNum)) {
        return prev.map((c) =>
          c.certification_id === certIdNum
            ? { ...c, acquired_date: pickerAcquiredDate }
            : c
        );
      }
      return [
        ...prev,
        {
          certification_id: master.id,
          name: master.name,
          issuer: master.issuer,
          acquired_date: pickerAcquiredDate,
        },
      ];
    });
    setPickerCertId("");
    setPickerAcquiredDate("");
  };

  const handleRemoveCertEntry = (certId: number) => {
    setSelectedCerts((prev) => prev.filter((c) => c.certification_id !== certId));
  };

  // 完了処理：全3ステップの入力を1リクエストで一括送信
  const handleComplete = async () => {
    if (!currentUser || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);

    try {
      const skillsPayload = localSkills
        .filter((s) => s.checked_item_ids !== undefined && s.checked_item_ids !== null)
        .map((s) => ({
          skill_id: s.skill_id,
          checked_item_ids: s.checked_item_ids || [],
        }));

      const certificationsPayload: OnboardingCertificationInput[] = selectedCerts.map((c) => ({
        certification_id: c.certification_id,
        acquired_date: c.acquired_date ? c.acquired_date : null,
      }));

      await submitOnboardingApi(
        {
          action: "complete",
          target_job_type_id: targetJobTypeId,
          target_career_notes: careerNotes,
          is_mentor: isMentor,
          teams_id: teamsId.trim() ? teamsId.trim() : null,
          skills: skillsPayload,
          certifications: certificationsPayload,
        },
        currentUser.id
      );

      await refreshCurrentUser();
      router.push("/?onboarded=1");
    } catch (err: unknown) {
      console.error("Failed to complete onboarding:", err);
      const message = err instanceof Error ? err.message : "初期設定の保存に失敗しました。";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16">
      {/* ウェルカムヘッダー */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>ようこそ、{profile.name} さん</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
          あなた専用の成長マップを準備しましょう
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">
          2〜3分の初期設定で、目標職種に対する適合率やおすすめの学習コースが自動で表示されます。すべての設定はあとからいつでも変更できます。
        </p>
      </div>

      {/* ステップインジケータ */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4">
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(s.id)}
                className={`flex items-center gap-2.5 p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 shadow-2xs"
                    : isDone
                    ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/60"
                    : "bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-bold text-xs ${
                    isActive
                      ? "bg-indigo-600 text-white"
                      : isDone
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs font-bold truncate ${
                      isActive
                        ? "text-indigo-700 dark:text-indigo-300"
                        : isDone
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    Step {s.id}. {s.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                    {s.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* =================================================
          Step 1: 目標職種カード選択 ＋ キャリア目標メモ（任意）
          ================================================= */}
      {step === 1 && (
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-7 space-y-6">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>Step 1. 目指したい目標職種を選びましょう</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              選択した職種のスキル要件をもとに、次のステップで重点スキルを優先表示します（未選択のまま進むことも可能です）。
            </p>
          </div>

          {/* 目標職種カードグリッド */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {jobTypes.map((job) => {
              const isSelected = targetJobTypeId === job.id;
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => setTargetJobTypeId(isSelected ? null : job.id)}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs"
                      : "bg-slate-50/50 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {job.name}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                          isSelected
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                    </div>
                    {job.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {job.description}
                      </p>
                    )}
                  </div>

                  {/* 主要ベンチマークスキルのプレビュー */}
                  {job.benchmarks && job.benchmarks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                      {job.benchmarks.slice(0, 4).map((b) => (
                        <span
                          key={b.id}
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                            isSelected
                              ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                              : "bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {b.skill_name || `Skill #${b.skill_id}`} Lv.{b.target_level}
                        </span>
                      ))}
                      {job.benchmarks.length > 4 && (
                        <span className="text-[11px] text-slate-400 px-1 py-0.5">
                          +{job.benchmarks.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* キャリア目標メモ（任意） */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>キャリア目標・自己研鑽メモ（任意）</span>
              <span className="text-[11px] font-normal text-slate-400">1on1やメンター相談にも活用されます</span>
            </label>
            <textarea
              value={careerNotes}
              onChange={(e) => setCareerNotes(e.target.value)}
              rows={3}
              placeholder="例: 半年以内にクラウド設計の基礎を固め、API開発をリードできるようになりたい..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 p-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <span>次へ：初期スキルチェック</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================
          Step 2: 初期スキルチェック（重点スキル優先・リアルタイム算出）
          ================================================= */}
      {step === 2 && (
        <div className="space-y-5">
          {/* リアルタイム適合率サマリバー */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {selectedJobType ? `目標職種：${selectedJobType.name}` : "目標職種：未選択（全スキル表示）"}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                現在できる項目にチェックを入れてください。後からダッシュボードでもいつでも更新できます。
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">チェック済</div>
                <div className="text-base font-bold font-mono text-slate-900 dark:text-slate-100">
                  {totalCheckedItemsCount} 項目 ({activeSkillsCount}スキル)
                </div>
              </div>
              {readinessPct !== null && (
                <div className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-center">
                  <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">目標適合率</div>
                  <div className="text-lg font-extrabold font-mono text-indigo-700 dark:text-indigo-300">
                    {readinessPct}%
                  </div>
                </div>
              )}
            </div>
          </div>

          <SkillChecklist
            categories={categories}
            userSkills={localSkills}
            onToggleCheck={handleToggleSkillCheck}
            highlightedSkillIds={highlightedSkillIds}
            defaultExpandedSkillIds={
              highlightedSkillIds.length > 0
                ? highlightedSkillIds.slice(0, 2)
                : categories[0]?.skills.slice(0, 1).map((s) => s.id) || []
            }
            compactMode={highlightedSkillIds.length > 0}
            title="Step 2. 現在のスキルをチェックしましょう"
            subtitle="当てはまる項目にチェックを入れると、リアルタイムでスキルレベルと目標適合率が反映されます。"
          />

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>戻る：目標設定</span>
            </button>
            <button
              type="button"
              onClick={() => goToStep(3)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <span>次へ：資格・メンター設定（任意）</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================
          Step 3: 保有資格・メンター希望・Teams ID（すべて任意）
          ================================================= */}
      {step === 3 && (
        <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>Step 3. 保有資格・メンター設定（任意）</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                このステップはすべて任意です。未入力のまま「設定を完了して始める」を押しても問題ありません。
              </p>
            </div>
            <span className="text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-full self-start sm:self-center">
              すべて任意
            </span>
          </div>

          {/* 1. 保有資格の追加・解除 */}
          <div className="space-y-3 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>保有している公的・業界認定資格</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-6 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  資格を選択
                </label>
                <select
                  value={pickerCertId}
                  onChange={(e) => setPickerCertId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="">-- 資格を選択 --</option>
                  {allCertifications.map((cert) => (
                    <option key={cert.id} value={cert.id}>
                      {cert.name} {cert.issuer ? `(${cert.issuer})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  取得日（任意）
                </label>
                <input
                  type="date"
                  value={pickerAcquiredDate}
                  onChange={(e) => setPickerAcquiredDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddCertEntry}
                  disabled={!pickerCertId}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>追加</span>
                </button>
              </div>
            </div>

            {selectedCerts.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-2">
                {selectedCerts.map((cert) => (
                  <div
                    key={cert.certification_id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{cert.name}</span>
                    {cert.acquired_date && (
                      <span className="text-[11px] text-slate-400 font-mono">({cert.acquired_date})</span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveCertEntry(cert.certification_id)}
                      className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      aria-label={`${cert.name}を削除`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                まだ資格は選択されていません（後からマイダッシュボードで追加できます）。
              </p>
            )}
          </div>

          {/* 2. メンター受付 ON/OFF ＆ Teams ID */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>メンター・学習相談の受付（任意）</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  ONにするとタレント検索でメンターとして表示され、他メンバーからの相談を受け付けられます。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMentor((prev) => !prev)}
                className={`self-start px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  isMentor
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                    : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                {isMentor && <Check className="w-3.5 h-3.5" />}
                <span>
                  {isMentor ? "メンター受付 ON（相談を受け付ける）" : "現在は OFF（あとで変更可）"}
                </span>
              </button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Microsoft Teams ID（任意）</span>
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                相談や勉強会の連絡用IDをプロフィールに表示できます。
              </p>
              <input
                type="text"
                value={teamsId}
                onChange={(e) => setTeamsId(e.target.value)}
                placeholder="例: yamada.taro@company.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* 入力サマリ */}
          <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/70 flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold text-indigo-700 dark:text-indigo-300">設定サマリ：</span>
            <span className="text-slate-700 dark:text-slate-300">
              目標職種：<strong>{selectedJobType ? selectedJobType.name : "未選択"}</strong>
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              チェック済みスキル：<strong>{totalCheckedItemsCount} 項目</strong>
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              登録資格：<strong>{selectedCerts.length} 件</strong>
            </span>
            {readinessPct !== null && (
              <span className="text-indigo-700 dark:text-indigo-300 font-bold font-mono">
                現在適合率 {readinessPct}%
              </span>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>戻る：初期スキルチェック</span>
            </button>

            <button
              type="button"
              onClick={handleComplete}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>設定を保存しています...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>設定を完了して始める</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
