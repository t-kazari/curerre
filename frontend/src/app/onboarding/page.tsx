"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  fetchUserProfile,
  fetchSkillCategories,
  fetchJobTypes,
  fetchCertifications,
  UserPublicProfile,
  SkillCategory,
  JobType,
  Certification,
} from "@/lib/api";
import OnboardingWizard from "@/components/onboarding/OnboardingWizard";

export default function OnboardingPage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();

  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setIsDataLoading(true);
    setError(null);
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
      console.error("Failed to load onboarding data:", e);
      setError("初期設定データの読み込みに失敗しました。");
    } finally {
      setIsDataLoading(false);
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

  if (isAuthLoading || (!isAuthenticated && !currentUser)) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-slate-500 dark:text-slate-400 font-medium text-xs">
          {!isAuthLoading && !isAuthenticated
            ? "ログイン画面へ移動しています..."
            : "セッションを確認しています..."}
        </p>
      </div>
    );
  }

  if (isDataLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-slate-500 dark:text-slate-400 font-medium text-xs">
          初期設定データを読み込んでいます...
        </p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-md mx-auto mt-16 p-6 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-4">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
          {error || "ユーザー情報の取得に失敗しました。"}
        </p>
        <div className="flex justify-center gap-2">
          <button
            onClick={loadData}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            再読み込み
          </button>
          <button
            onClick={() => router.push("/")}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
          >
            ダッシュボードへ
          </button>
        </div>
      </div>
    );
  }

  return (
    <OnboardingWizard
      profile={profile}
      categories={categories}
      jobTypes={jobTypes}
      allCertifications={certifications}
    />
  );
}
