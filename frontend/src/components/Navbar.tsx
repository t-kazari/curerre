"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useTheme } from "@/context/ThemeContext";
import { fetchNextActionsApi, submitOnboardingApi } from "@/lib/api";
import { canManageProjects, isManagerOrAdmin } from "@/lib/auth/rbac";
import { Layers, Sun, Moon, Menu, X } from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import PasswordChangeModal from "@/components/PasswordChangeModal";
import { NAV_ITEMS, getAdminNavItems } from "@/components/layout/navItems";
import DesktopNav from "@/components/layout/DesktopNav";
import MobileDrawer from "@/components/layout/MobileDrawer";
import UserMenu from "@/components/layout/UserMenu";
import OnboardingHeader from "@/components/layout/OnboardingHeader";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, isAuthenticated, logout, refreshCurrentUser } = useCurrentUser();
  const { isDark, toggleTheme } = useTheme();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [isSkippingOnboarding, setIsSkippingOnboarding] = useState(false);
  const [pendingBadgeCount, setPendingBadgeCount] = useState(0);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const adminMenuRef = useRef<HTMLDivElement>(null);

  const currentUserId = currentUser?.id;
  const shouldFetchPendingBadge =
    isAuthenticated &&
    Boolean(currentUser) &&
    (isManagerOrAdmin(currentUser) || canManageProjects(currentUser));

  useEffect(() => {
    if (!shouldFetchPendingBadge || !currentUserId) return;
    let active = true;
    void fetchNextActionsApi(currentUserId)
      .then((res) => {
        if (!active) return;
        const rs = res?.role_summary;
        const total =
          (rs?.pending_drafts_count ?? 0) +
          (rs?.pending_endorsements_count ?? 0) +
          (rs?.overloaded_members_count ?? 0);
        setPendingBadgeCount(total);
      })
      .catch(() => {
        if (!active) return;
        setPendingBadgeCount(0);
      });
    return () => {
      active = false;
    };
  }, [shouldFetchPendingBadge, currentUserId, pathname]);

  // ルート遷移時にドロップダウン・モバイルドロワーを閉じる
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setMobileMenuOpen(false);
      setAdminMenuOpen(false);
      setDropdownOpen(false);
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  // 外側クリックでドロップダウンを閉じる
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
      if (adminMenuRef.current && !adminMenuRef.current.contains(event.target as Node)) {
        setAdminMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogoutAndRedirect = () => {
    logout();
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    router.push("/login");
  };

  const handleSkipOnboardingFromHeader = async () => {
    if (!currentUser || isSkippingOnboarding) return;
    setIsSkippingOnboarding(true);
    try {
      await submitOnboardingApi({ action: "skip" }, currentUser.id);
      await refreshCurrentUser();
      router.push("/");
    } catch (e) {
      console.error("Failed to skip onboarding:", e);
      router.push("/");
    } finally {
      setIsSkippingOnboarding(false);
    }
  };

  // 未認証時およびログイン画面ではヘッダを非表示（防御的ガード）
  if (!isAuthenticated || pathname === "/login") {
    return null;
  }

  // /onboarding 表示時は集中レイアウトヘッダー
  if (pathname === "/onboarding") {
    return (
      <OnboardingHeader
        isDark={isDark}
        onToggleTheme={toggleTheme}
        isAuthenticated={isAuthenticated}
        currentUser={currentUser}
        isSkippingOnboarding={isSkippingOnboarding}
        onReturnDashboard={() => router.push("/")}
        onSkipOnboarding={() => void handleSkipOnboardingFromHeader()}
        onLogout={handleLogoutAndRedirect}
      />
    );
  }

  const adminItems = getAdminNavItems(currentUser);
  const effectivePendingBadgeCount = shouldFetchPendingBadge ? pendingBadgeCount : 0;

  return (
    <>
      <header className="bg-white/85 dark:bg-[#0b0f17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.08] sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center gap-2.5 lg:gap-3 xl:gap-5">
            {/* 左側：モバイルハンバーガー ＋ ロゴ ＋ メインナビ */}
            <div className="flex items-center gap-2.5 lg:gap-3 xl:gap-5 min-w-0 flex-1 overflow-visible">
              {/* モバイル・タブレット用ハンバーガーボタン (< lg) */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label={mobileMenuOpen ? "メニューを閉じる" : "メニューを開く"}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <Link href="/" className="flex items-center gap-2.5 tracking-tight group shrink-0">
                <div className="w-8 h-8 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg flex items-center justify-center shadow-xs group-hover:bg-indigo-700 transition-colors">
                  <Layers className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Currere
                </span>
                <span className="hidden sm:inline-block lg:hidden text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md font-medium whitespace-nowrap">
                  キャリア＆ナレッジハブ
                </span>
              </Link>

              <DesktopNav
                pathname={pathname}
                navItems={NAV_ITEMS}
                adminItems={adminItems}
                adminMenuOpen={adminMenuOpen}
                setAdminMenuOpen={setAdminMenuOpen}
                adminMenuRef={adminMenuRef}
                pendingBadgeCount={effectivePendingBadgeCount}
              />
            </div>

            {/* 右側：ユーティリティ & ユーザープロフィール */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 pl-2 lg:pl-3 xl:pl-4 border-l border-transparent lg:border-slate-200/80 dark:lg:border-slate-800">
              {/* ダークモード切り替えボタン */}
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title={isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
                aria-label="テーマ切り替え"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.5} />
                ) : (
                  <Moon className="w-4 h-4 text-slate-600" strokeWidth={1.5} />
                )}
              </button>

              {/* 通知ベルアイコン */}
              <NotificationBell />

              {/* ログインユーザー表示 */}
              <UserMenu
                isAuthenticated={isAuthenticated}
                currentUser={currentUser}
                dropdownOpen={dropdownOpen}
                setDropdownOpen={setDropdownOpen}
                dropdownRef={dropdownRef}
                onOpenPasswordModal={() => setPasswordModalOpen(true)}
                onSwitchAccount={handleLogoutAndRedirect}
                onLogout={handleLogoutAndRedirect}
              />
            </div>
          </div>
        </div>

        {/* モバイル・タブレット用ドロワーメニュー (< lg) */}
        <MobileDrawer
          isOpen={mobileMenuOpen}
          pathname={pathname}
          navItems={NAV_ITEMS}
          adminItems={adminItems}
          isAuthenticated={isAuthenticated}
          currentUser={currentUser}
          pendingBadgeCount={effectivePendingBadgeCount}
          onClose={() => setMobileMenuOpen(false)}
          onOpenPasswordModal={() => setPasswordModalOpen(true)}
        />
      </header>

      {/* パスワード変更モーダル */}
      <PasswordChangeModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </>
  );
}
