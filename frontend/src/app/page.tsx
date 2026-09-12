"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  fetchUserProfile,
  fetchSkillCategories,
  fetchJobTypes,
  fetchCertifications,
  updateUserProfile,
  updateSkillChecks,
  addUserCertification,
  deleteUserCertification,
  UserPublicProfile,
  SkillCategory,
  JobType,
  Certification,
} from "@/lib/api";
import SkillRadarChart from "@/components/SkillRadarChart";
import ProfileHeader from "@/components/dashboard/ProfileHeader";
import CareerGoalCard from "@/components/dashboard/CareerGoalCard";
import SkillChecklist from "@/components/dashboard/SkillChecklist";
import CertificationCard from "@/components/dashboard/CertificationCard";
import BadgeCard from "@/components/dashboard/BadgeCard";
import BookmarkCard from "@/components/dashboard/BookmarkCard";
import SupervisorCard from "@/components/dashboard/SupervisorCard";
import { Layers, ShieldCheck, Award, Target, BookOpen, CheckCircle2 } from "lucide-react";

export default function MyDashboardPage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();
  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);

  // 初回アクセス時など、未認証の場合はログイン画面へ即時リダイレクト
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setIsDataLoading(true);
    try {
      const [profData, catsData, jobsData, certsData] = await Promise.all([
        fetchUserProfile(currentUser.id, currentUser.id),
        fetchSkillCategories(),
        fetchJobTypes(),
        fetchCertifications(),
      ]);
      setProfile(profData);
      setCategories(catsData);
      setJobTypes(jobsData);
      setCertifications(certsData);
    } catch (e) {
      console.error("Failed to load dashboard data:", e);
    } finally {
      setIsDataLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (isAuthenticated && currentUser) {
      loadData();
    }
  }, [isAuthenticated, currentUser, loadData]);

  // メンタートグル
  const handleToggleMentor = async () => {
    if (!currentUser || !profile) return;
    const newStatus = !profile.is_mentor;
    // 楽観的更新
    setProfile((prev) => (prev ? { ...prev, is_mentor: newStatus } : prev));
    try {
      await updateUserProfile(currentUser.id, currentUser.id, { is_mentor: newStatus });
    } catch (e) {
      console.error("Failed to toggle mentor status:", e);
      // ロールバック
      setProfile((prev) => (prev ? { ...prev, is_mentor: !newStatus } : prev));
    }
  };

  // キャリア志向保存
  const handleSaveCareer = async (jobTypeId: number | null, notes: string) => {
    if (!currentUser || !profile) return;
    try {
      const updated = await updateUserProfile(currentUser.id, currentUser.id, {
        target_job_type_id: jobTypeId || undefined,
        target_career_notes: notes,
      });
      setProfile(updated);
    } catch (e) {
      console.error("Failed to save career goals:", e);
    }
  };

  // 楽観的更新によるスキルチェック操作
  const handleToggleCheck = async (
    skillId: number,
    itemId: number
  ): Promise<{ oldLevel: number; newLevel: number } | void> => {
    if (!currentUser || !profile) return;

    const currentSkill = profile.skills.find((s) => s.skill_id === skillId);
    if (!currentSkill) return;

    const oldLevel = currentSkill.level;
    const checked = currentSkill.checked_item_ids || [];
    const isChecked = checked.includes(itemId);
    const newChecked = isChecked ? checked.filter((id) => id !== itemId) : [...checked, itemId];

    // ローカルで即座に点数とレベルを再計算
    const targetSkillMaster = categories
      .flatMap((c) => c.skills)
      .find((s) => s.id === skillId);

    let newTotalPoint = currentSkill.total_point || 0;
    let newLevel = oldLevel;

    if (targetSkillMaster) {
      const checkedItems = targetSkillMaster.items.filter((item) => newChecked.includes(item.id));
      newTotalPoint = checkedItems.reduce((sum, item) => sum + item.point, 0);

      const matchedTh = targetSkillMaster.thresholds
        .filter((th) => th.min_point <= newTotalPoint)
        .sort((a, b) => b.level - a.level)[0];
      if (matchedTh) {
        newLevel = matchedTh.level;
      }
    }

    // 画面を即時更新
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        skills: prev.skills.map((s) =>
          s.skill_id === skillId
            ? { ...s, checked_item_ids: newChecked, total_point: newTotalPoint, level: newLevel }
            : s
        ),
      };
    });

    // バックグラウンドでAPI通信
    try {
      const serverUpdated = await updateSkillChecks(currentUser.id, currentUser.id, skillId, newChecked);
      setProfile(serverUpdated);
    } catch (e) {
      console.error("Failed to update skill check on server:", e);
      await loadData();
    }

    return { oldLevel, newLevel };
  };

  // 資格追加
  const handleAddCert = async (certId: number, dateStr?: string) => {
    if (!currentUser) return;
    try {
      const updated = await addUserCertification(currentUser.id, currentUser.id, certId, dateStr);
      setProfile(updated);
    } catch (e) {
      console.error("Failed to add certification:", e);
    }
  };

  // 資格削除
  const handleDeleteCert = async (userCertId: number) => {
    if (!currentUser) return;
    if (!confirm("この資格を登録から解除しますか？")) return;
    try {
      const updated = await deleteUserCertification(currentUser.id, currentUser.id, userCertId);
      setProfile(updated);
    } catch (e) {
      console.error("Failed to delete certification:", e);
    }
  };

  // メトリクス計算（エグゼクティブ・メトリクスバー用）
  const metrics = useMemo(() => {
    if (!profile) return null;
    const allSkills = profile.skills || [];
    const activeSkillsCount = allSkills.filter((s) => s.level > 1 || (s.total_point || 0) > 0).length;
    const totalBadges = profile.earned_badges?.length || 0;
    const totalGratitudes = profile.received_gratitudes?.length || 0;

    // 目標職種適合率
    const selectedJob = jobTypes.find((j) => j.id === profile.target_job_type_id);
    let matchRate: number | null = null;
    if (selectedJob && selectedJob.benchmarks && selectedJob.benchmarks.length > 0) {
      let metCount = 0;
      selectedJob.benchmarks.forEach((rs) => {
        const userSk = allSkills.find((s) => s.skill_id === rs.skill_id);
        if (userSk && userSk.level >= rs.target_level) {
          metCount++;
        }
      });
      matchRate = Math.round((metCount / selectedJob.benchmarks.length) * 100);
    }

    return {
      activeSkillsCount,
      totalBadges,
      totalGratitudes,
      matchRate,
      jobTitle: selectedJob?.name || null,
    };
  }, [profile, jobTypes]);

  // 認証確認中、または未認証時のリダイレクト中
  if (isAuthLoading || (!isAuthenticated && !currentUser)) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-500 dark:text-slate-400 font-medium text-xs">
          {!isAuthLoading && !isAuthenticated
            ? "ログイン画面へ移動しています..."
            : "セッションを確認しています..."}
        </p>
      </div>
    );
  }

  // 認証完了後、ダッシュボードデータの取得中
  if (isDataLoading || !profile) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-500 dark:text-slate-400 font-medium text-xs">ダッシュボードデータを読み込んでいます...</p>
      </div>
    );
  }

  const selectedJobType = jobTypes.find((j) => j.id === profile.target_job_type_id);

  return (
    <div className="space-y-8 pb-16">
      {/* 1. ユーザー基本プロファイルヘッダー */}
      <ProfileHeader profile={profile} onToggleMentor={handleToggleMentor} />

      {/* 2. エグゼクティブ・メトリクスバー */}
      {metrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">保有・習得スキル</p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">{metrics.activeSkillsCount}</span>
                <span className="text-xs text-slate-400">/ {categories.flatMap((c) => c.skills).length} 項目</span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">目標職種適合率</p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
                  {metrics.matchRate !== null ? `${metrics.matchRate}%` : "未設定"}
                </span>
                {metrics.jobTitle && <span className="text-[10px] text-slate-400 truncate max-w-[80px]">({metrics.jobTitle})</span>}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">社内認定バッジ</p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">{metrics.totalBadges}</span>
                <span className="text-xs text-slate-400">個 取得</span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">ピア・レコグニション</p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">{metrics.totalGratitudes}</span>
                <span className="text-xs text-slate-400">件 受信</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. キャリア志向・目標職種カード */}
      <CareerGoalCard
        jobTypes={jobTypes}
        initialJobTypeId={profile.target_job_type_id ?? null}
        initialCareerNotes={profile.target_career_notes || ""}
        onSave={handleSaveCareer}
      />

      {/* 4. スプリットビュー（デスクトップ2ペイン構成） */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* 左ペイン: レーダーチャート ＆ 保有資格 ＆ 上司部下（Sticky固定） */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-20">
          {/* レーダーチャートカード */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>スキルマップ</span>
              </h2>
              {selectedJobType && (
                <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold border border-indigo-200 dark:border-indigo-800">
                  {selectedJobType.name}
                </span>
              )}
            </div>

            <SkillRadarChart
              userSkills={profile.skills}
              categories={categories}
              targetJobType={selectedJobType}
              targetJobTypeName={selectedJobType?.name}
            />
          </div>

          {/* 保有資格カード */}
          <CertificationCard
            userCertifications={profile.certifications}
            allCertifications={certifications}
            onAddCert={handleAddCert}
            onDeleteCert={handleDeleteCert}
          />

          {/* 社内認定バッジ (Currere LMS) */}
          <BadgeCard earnedBadges={profile.earned_badges} />

          {/* 保存したナレッジ・ブックマーク */}
          <BookmarkCard />

          {/* 上司・部下 ＆ ピアレコグニション */}
          <SupervisorCard
            supervisors={profile.supervisors}
            subordinates={profile.subordinates}
            receivedGratitudes={profile.received_gratitudes}
          />
        </div>

        {/* 右ペイン: スキル詳細チェックリスト（スクロールエリア） */}
        <div className="lg:col-span-7">
          <SkillChecklist
            categories={categories}
            userSkills={profile.skills}
            onToggleCheck={handleToggleCheck}
          />
        </div>
      </div>
    </div>
  );
}
