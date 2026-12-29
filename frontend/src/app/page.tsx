"use client";

import React, { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { ConfirmDialog, LoadingState, Tabs, type TabItem } from "@/components/ui";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchUserProfile,
  fetchSkillCategories,
  fetchJobTypes,
  fetchCertifications,
  fetchNextActionsApi,
  fetchMyProjectsApi,
  updateUserProfile,
  updateSkillChecks,
  addUserCertification,
  deleteUserCertification,
  UserPublicProfile,
  SkillCategory,
  JobType,
  Certification,
  NextActionsResponse,
  MyProjectsResponse,
} from "@/lib/api";
import {
  calculateJobReadiness,
  countActiveSkills,
  toggleSkillItemLocally,
} from "@/lib/skillCalc";
import SkillRadarChart from "@/components/SkillRadarChart";
import ProfileHeader from "@/components/dashboard/ProfileHeader";
import CareerGoalCard from "@/components/dashboard/CareerGoalCard";
import SkillChecklist from "@/components/dashboard/SkillChecklist";
import CertificationCard from "@/components/dashboard/CertificationCard";
import BadgeCard from "@/components/dashboard/BadgeCard";
import BookmarkCard from "@/components/dashboard/BookmarkCard";
import SupervisorCard from "@/components/dashboard/SupervisorCard";
import OnboardingBanner from "@/components/dashboard/OnboardingBanner";
import NextActionCard from "@/components/dashboard/NextActionCard";
import CareerSheetTab from "@/components/career/CareerSheetTab";
import MyProjectsCard from "@/components/projects/MyProjectsCard";
import {
  Layers,
  ShieldCheck,
  Award,
  Target,
  CheckCircle2,
  Compass,
  TrendingUp,
  BookOpen,
  ArrowRight,
  X,
  FileText,
} from "lucide-react";

type DashboardTabKey = "overview" | "skills" | "achievements" | "career";

interface DashboardTabDef {
  key: DashboardTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DASHBOARD_TABS: DashboardTabDef[] = [
  { key: "overview", label: "概要・キャリア", icon: Compass },
  { key: "skills", label: "スキル棚卸し", icon: CheckCircle2 },
  { key: "achievements", label: "資格・実績・つながり", icon: Award },
  { key: "career", label: "業務経歴書", icon: FileText },
];

function isValidTab(value: string | null): value is DashboardTabKey {
  return (
    value === "overview" ||
    value === "skills" ||
    value === "achievements" ||
    value === "career"
  );
}

function MyDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [nextActions, setNextActions] = useState<NextActionsResponse | null>(null);
  const [myProjects, setMyProjects] = useState<MyProjectsResponse | null>(null);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [onboardedDismissed, setOnboardedDismissed] = useState(false);
  const [deleteCertTargetId, setDeleteCertTargetId] = useState<number | null>(null);
  const [deletingCert, setDeletingCert] = useState(false);

  const tabFromUrl = searchParams.get("tab");
  const activeTab: DashboardTabKey = isValidTab(tabFromUrl) ? tabFromUrl : "overview";
  const focusSkillParam = searchParams.get("focusSkill");
  const focusSkillId = useMemo(() => {
    if (!focusSkillParam) return null;
    const parsed = Number(focusSkillParam);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }, [focusSkillParam]);
  const showOnboardedToast = searchParams.get("onboarded") === "1" && !onboardedDismissed;

  // オンボーディング完了直後のウェルカムトースト自動非表示
  useEffect(() => {
    if (searchParams.get("onboarded") === "1" && !onboardedDismissed) {
      const timer = setTimeout(() => setOnboardedDismissed(true), 6000);
      return () => clearTimeout(timer);
    }
  }, [searchParams, onboardedDismissed]);

  // 初回アクセス時など、未認証の場合はログイン画面へ即時リダイレクト
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  const handleSelectTab = (tab: DashboardTabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    params.delete("onboarded");
    params.delete("focusSkill");
    router.replace(`/?${params.toString()}`, { scroll: false });
  };

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setIsDataLoading(true);
    try {
      const [profData, catsData, jobsData, certsData, nextActionsData, myProjectsData] = await Promise.all([
        fetchUserProfile(currentUser.id, currentUser.id),
        fetchSkillCategories(),
        fetchJobTypes(),
        fetchCertifications(),
        fetchNextActionsApi(currentUser.id).catch((err) => {
          console.warn("Failed to load next actions:", err);
          return null;
        }),
        fetchMyProjectsApi(currentUser.id).catch((err) => {
          console.warn("Failed to load my projects:", err);
          return null;
        }),
      ]);
      setProfile(profData);
      setCategories(catsData);
      setJobTypes(jobsData);
      setCertifications(certsData);
      setNextActions(nextActionsData);
      setMyProjects(myProjectsData);
    } catch (e) {
      console.error("Failed to load dashboard data:", e);
    } finally {
      setIsDataLoading(false);
    }
  }, [currentUser]);

  const refreshNextActions = useCallback(async () => {
    if (!currentUser) return;
    try {
      const data = await fetchNextActionsApi(currentUser.id);
      setNextActions(data);
    } catch (e) {
      console.warn("Failed to refresh next actions:", e);
    }
  }, [currentUser]);

  const refreshProfile = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [profData, nextActionsData] = await Promise.all([
        fetchUserProfile(currentUser.id, currentUser.id),
        fetchNextActionsApi(currentUser.id).catch(() => null),
      ]);
      setProfile(profData);
      if (nextActionsData) {
        setNextActions(nextActionsData);
      }
    } catch (e) {
      console.warn("Failed to refresh profile:", e);
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active && isAuthenticated && currentUser) {
        void loadData();
      }
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser, loadData]);

  // メンタートグル
  const handleToggleMentor = async () => {
    if (!currentUser || !profile) return;
    const newStatus = !profile.is_mentor;
    setProfile((prev) => (prev ? { ...prev, is_mentor: newStatus } : prev));
    try {
      await updateUserProfile(currentUser.id, currentUser.id, { is_mentor: newStatus });
    } catch (e) {
      console.error("Failed to toggle mentor status:", e);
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
      void refreshNextActions();
    } catch (e) {
      console.error("Failed to save career goals:", e);
    }
  };

  // 楽観的更新によるスキルチェック操作（0ms レーダーチャート反映）
  const handleToggleCheck = async (
    skillId: number,
    itemId: number
  ): Promise<{ oldLevel: number; newLevel: number } | void> => {
    if (!currentUser || !profile) return;

    const result = toggleSkillItemLocally(categories, profile.skills, skillId, itemId);

    // 画面を即時更新
    setProfile((prev) => (prev ? { ...prev, skills: result.updatedSkills } : prev));

    // バックグラウンドでAPI通信
    try {
      const serverUpdated = await updateSkillChecks(
        currentUser.id,
        currentUser.id,
        skillId,
        result.newCheckedIds
      );
      setProfile(serverUpdated);
      void refreshNextActions();
    } catch (e) {
      console.error("Failed to update skill check on server:", e);
      await loadData();
    }

    return { oldLevel: result.oldLevel, newLevel: result.newLevel };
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
  const handleDeleteCert = (userCertId: number) => {
    if (!currentUser) return;
    setDeleteCertTargetId(userCertId);
  };

  const confirmDeleteCert = async () => {
    if (!currentUser || deleteCertTargetId === null) return;
    setDeletingCert(true);
    try {
      const updated = await deleteUserCertification(
        currentUser.id,
        currentUser.id,
        deleteCertTargetId
      );
      setProfile(updated);
      setDeleteCertTargetId(null);
      showToast("資格を登録から解除しました", "success");
    } catch (e: unknown) {
      console.error("Failed to delete certification:", e);
      showToast(getErrorMessage(e, "資格の解除に失敗しました"), "error");
    } finally {
      setDeletingCert(false);
    }
  };

  // メトリクス計算（エグゼクティブ・メトリクスバー用）
  const metrics = useMemo(() => {
    if (!profile) return null;
    const allSkills = profile.skills || [];
    const activeSkillsCount = countActiveSkills(allSkills);
    const totalBadges = profile.earned_badges?.length || 0;
    const totalGratitudes = profile.received_gratitudes?.length || 0;
    const selectedJob = jobTypes.find((j) => j.id === profile.target_job_type_id);
    const matchRate = calculateJobReadiness(allSkills, selectedJob);

    return {
      activeSkillsCount,
      totalBadges,
      totalGratitudes,
      matchRate,
      jobTitle: selectedJob?.name || null,
    };
  }, [profile, jobTypes]);

  const checkedSkillsCount = useMemo(() => {
    if (!profile) return 0;
    return (profile.skills || []).filter(
      (s) => (s.checked_item_ids?.length || 0) > 0
    ).length;
  }, [profile]);

  const dashboardTabItems = useMemo<TabItem<DashboardTabKey>[]>(
    () =>
      DASHBOARD_TABS.map((tab) => {
        const Icon = tab.icon;
        return {
          id: tab.key,
          label: tab.label,
          icon: <Icon className="w-4 h-4" />,
        };
      }),
    []
  );

  // 認証確認中、または未認証時のリダイレクト中
  if (isAuthLoading || (!isAuthenticated && !currentUser)) {
    return (
      <LoadingState
        fullHeight
        message={
          !isAuthLoading && !isAuthenticated
            ? "ログイン画面へ移動しています..."
            : "セッションを確認しています..."
        }
      />
    );
  }

  // 認証完了後、ダッシュボードデータの取得中
  if (isDataLoading || !profile) {
    return (
      <LoadingState
        fullHeight
        message="ダッシュボードデータを読み込んでいます..."
      />
    );
  }

  const selectedJobType = jobTypes.find((j) => j.id === profile.target_job_type_id);
  const highlightedSkillIds = selectedJobType
    ? selectedJobType.benchmarks.map((b) => b.skill_id)
    : [];

  const onboardingStatus =
    nextActions?.onboarding?.status ||
    profile.onboarding_status ||
    currentUser?.onboarding_status ||
    "completed";
  const shouldShowBanner = onboardingStatus !== "completed";

  return (
    <div className="space-y-6 pb-16">
      <div className="no-print space-y-6">
        {/* オンボーディング完了ウェルカムトースト */}
      {showOnboardedToast && (
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                初期設定が完了しました！
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                目標職種と現在のスキルをもとに、おすすめコースやネクストアクションを表示しています。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnboardedDismissed(true)}
            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
            aria-label="通知を閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. ユーザー基本プロファイルヘッダー */}
      <ProfileHeader profile={profile} onToggleMentor={handleToggleMentor} />

      {/* 2. オンボーディング未完了バナー（完了済みには非表示） */}
      {shouldShowBanner && (
        <OnboardingBanner
          userId={profile.id}
          hasTargetJobType={
            nextActions?.onboarding?.has_target_job_type ?? Boolean(profile.target_job_type_id)
          }
          checkedSkillsCount={
            nextActions?.onboarding?.checked_skills_count ?? checkedSkillsCount
          }
        />
      )}

      {/* 3. エグゼクティブ・メトリクスバー（クリックで該当タブへ遷移） */}
      {metrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => handleSelectTab("skills")}
            className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider leading-tight break-keep text-slate-500 dark:text-slate-400">
                保有・習得スキル
              </p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
                  {metrics.activeSkillsCount}
                </span>
                <span className="text-xs text-slate-400">
                  / {categories.flatMap((c) => c.skills).length} 項目
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("overview")}
            title="目標職種の必要スキルに対する現在の平均達成率"
            className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider leading-tight break-keep text-slate-500 dark:text-slate-400">
                目標職種適合率
              </p>
              <div className="flex items-baseline gap-1 mt-0.5 min-w-0">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 shrink-0">
                  {metrics.matchRate !== null ? `${metrics.matchRate}%` : "未設定"}
                </span>
                {metrics.jobTitle && (
                  <span
                    className="text-[10px] text-slate-400 truncate max-w-[140px]"
                    title={metrics.jobTitle}
                  >
                    ({metrics.jobTitle})
                  </span>
                )}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("achievements")}
            className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider leading-tight break-keep text-slate-500 dark:text-slate-400">
                社内認定バッジ
              </p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
                  {metrics.totalBadges}
                </span>
                <span className="text-xs text-slate-400">個 取得</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("achievements")}
            className="bg-white dark:bg-[#121824] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider leading-tight break-keep text-slate-500 dark:text-slate-400">
                感謝バッジ
              </p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
                  {metrics.totalGratitudes}
                </span>
                <span className="text-xs text-slate-400">件 受信</span>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* 4. ネクストアクション枠 */}
      {nextActions && (
        <NextActionCard
          data={nextActions}
          userRole={profile.role}
          isMentor={profile.is_mentor}
        />
      )}

      {/* 5. ダッシュボード タブナビゲーション */}
      <Tabs
        variant="underline"
        items={dashboardTabItems}
        value={activeTab}
        onChange={handleSelectTab}
      />
      </div>

      {/* =================================================
          タブ1: 概要・キャリア（デフォルト）
          ================================================= */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <CareerGoalCard
            key={`${profile.target_job_type_id ?? "none"}-${profile.target_career_notes ?? ""}`}
            jobTypes={jobTypes}
            initialJobTypeId={profile.target_job_type_id ?? null}
            initialCareerNotes={profile.target_career_notes || ""}
            onSave={handleSaveCareer}
          />

          <MyProjectsCard myProjects={myProjects} loading={isDataLoading} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* レーダーチャートサマリ */}
            <div className="lg:col-span-7 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>スキルマップ</span>
                </h2>
                <div className="flex items-center gap-2">
                  {selectedJobType && (
                    <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold border border-indigo-200 dark:border-indigo-800">
                      {selectedJobType.name}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectTab("skills")}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    スキルを更新 →
                  </button>
                </div>
              </div>

              <SkillRadarChart
                userSkills={profile.skills}
                categories={categories}
                targetJobType={selectedJobType}
                targetJobTypeName={selectedJobType?.name}
              />
            </div>

            {/* 目標職種に対するスキルギャップ TOP 3 ＋ 関連学習コース導線 */}
            <div className="lg:col-span-5 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>伸ばすべきスキルギャップ TOP3</span>
                </h2>
                <button
                  type="button"
                  onClick={() => handleSelectTab("skills")}
                  className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  棚卸しへ →
                </button>
              </div>

              {!selectedJobType ? (
                <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-center space-y-2">
                  <Target className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    目標職種が未設定です
                  </p>
                  <p className="text-[11px] text-slate-400">
                    上のキャリア目標カードまたは初期設定ウィザードから目標職種を選ぶと、重点的に伸ばすべきスキルと関連コースが表示されます。
                  </p>
                  <Link
                    href="/onboarding"
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline pt-1"
                  >
                    <span>初期設定で目標を選ぶ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : !nextActions ? (
                <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    スキルギャップ情報を読み込めませんでした
                  </p>
                  <button
                    type="button"
                    onClick={() => void refreshNextActions()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <span>再読み込み</span>
                  </button>
                </div>
              ) : nextActions.skill_gaps.length > 0 ? (
                <div className="space-y-3">
                  {nextActions.skill_gaps.slice(0, 3).map((gap) => (
                    <div
                      key={gap.skill_id}
                      className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {gap.skill_name}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md">
                          Lv.{gap.current_level} → 目標 Lv.{gap.target_level} (差 -{gap.gap})
                        </span>
                      </div>

                      {gap.related_courses && gap.related_courses.length > 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                          <Link
                            href={`/courses/${gap.related_courses[0].id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline min-w-0 max-w-full"
                          >
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{gap.related_courses[0].title}</span>
                          </Link>
                          <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                            <Link
                              href={`/?tab=skills&focusSkill=${gap.skill_id}`}
                              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 whitespace-nowrap"
                            >
                              棚卸しで開く →
                            </Link>
                            <Link
                              href={`/courses?skill_id=${gap.skill_id}`}
                              className="text-[11px] font-bold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 whitespace-nowrap"
                            >
                              コース一覧 →
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-1 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                          <Link
                            href={`/?tab=skills&focusSkill=${gap.skill_id}`}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                          >
                            棚卸しで開く →
                          </Link>
                          <Link
                            href={`/courses?skill_id=${gap.skill_id}`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <span>関連コースを探す</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 text-center space-y-1.5">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    目標職種のベンチマークをすべて達成しています！
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                    さらなる上位職種への挑戦や、メンター・ナレッジ共有で活躍しましょう。
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================
          タブ2: スキル棚卸し（スプリットビュー維持・左stickyはチャート単体で軽量化）
          ================================================= */}
      {activeTab === "skills" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 左ペイン: レーダーチャート単体（Sticky固定・0ms即時反映） */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>リアルタイム・スキルマップ</span>
                </h2>
                {selectedJobType && (
                  <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold border border-indigo-200 dark:border-indigo-800">
                    {selectedJobType.name}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                右側のチェック項目を操作すると、チャートと目標適合率が即時更新されます。
              </p>

              <SkillRadarChart
                userSkills={profile.skills}
                categories={categories}
                targetJobType={selectedJobType}
                targetJobTypeName={selectedJobType?.name}
              />
            </div>
          </div>

          {/* 右ペイン: スキル詳細チェックリスト（関連コース相互導線付き） */}
          <div className="lg:col-span-7">
            <SkillChecklist
              categories={categories}
              userSkills={profile.skills}
              onToggleCheck={handleToggleCheck}
              highlightedSkillIds={highlightedSkillIds}
              focusSkillId={focusSkillId}
              skillCourseMap={nextActions?.skill_course_map}
              allowEndorseRequest
              onEndorseRequested={refreshProfile}
              myProjects={myProjects}
            />
          </div>
        </div>
      )}

      {/* =================================================
          タブ3: 資格・実績・つながり
          ================================================= */}
      {activeTab === "achievements" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-6">
            <CertificationCard
              userCertifications={profile.certifications}
              allCertifications={certifications}
              onAddCert={handleAddCert}
              onDeleteCert={handleDeleteCert}
            />
            <BadgeCard earnedBadges={profile.earned_badges} />
          </div>

          <div className="space-y-6">
            <BookmarkCard />
            <SupervisorCard
              supervisors={profile.supervisors}
              subordinates={profile.subordinates}
              receivedGratitudes={profile.received_gratitudes}
            />
          </div>
        </div>
      )}

      {/* =================================================
          タブ4: 業務経歴書（本人編集・リアルタイムプレビュー・Excel/PDF出力）
          ================================================= */}
      {activeTab === "career" && (
        <CareerSheetTab
          targetUserId={profile.id}
          defaultMasked={false}
          defaultMode="edit"
        />
      )}

      <ConfirmDialog
        open={deleteCertTargetId !== null}
        onClose={() => setDeleteCertTargetId(null)}
        onConfirm={confirmDeleteCert}
        title="資格登録の解除"
        description="この資格を登録から解除しますか？"
        confirmLabel="解除する"
        variant="danger"
        loading={deletingCert}
      />
    </div>
  );
}

export default function MyDashboardPage() {
  return (
    <Suspense
      fallback={
        <LoadingState fullHeight message="ダッシュボードを準備しています..." />
      }
    >
      <MyDashboardContent />
    </Suspense>
  );
}
