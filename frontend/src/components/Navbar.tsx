"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { submitOnboardingApi } from "@/lib/api";
import {
  Layers,
  BookOpen,
  FileCode,
  Calendar,
  Search,
  Edit3,
  Sliders,
  Grid,
  Sparkles,
  ChevronDown,
  User,
  LogIn,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  BarChart3,
  Users,
  Shield,
  KeyRound,
  Compass,
  SkipForward,
  FileText,
  ClipboardCheck,
  Cpu,
  Briefcase,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import PasswordChangeModal from "@/components/PasswordChangeModal";
import { Badge } from "@/components/ui/Badge";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, isAuthenticated, logout, refreshCurrentUser } = useCurrentUser();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [isSkippingOnboarding, setIsSkippingOnboarding] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const adminMenuRef = useRef<HTMLDivElement>(null);

  const isOnboardingPage = pathname === "/onboarding";

  // テーマ初期化 (デフォルトは清潔感のあるライトモード)
  useEffect(() => {
    const savedTheme = typeof window !== "undefined" ? localStorage.getItem("currere_theme") : null;
    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
      setIsDark(true);
    } else {
      document.documentElement.classList.remove("dark");
      setIsDark(false);
    }
  }, []);

  // ルート遷移時にドロップダウン・モバイルドロワーを閉じる
  useEffect(() => {
    setMobileMenuOpen(false);
    setAdminMenuOpen(false);
    setDropdownOpen(false);
  }, [pathname]);

  const toggleTheme = () => {
    if (isDark) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("currere_theme", "light");
      setIsDark(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("currere_theme", "dark");
      setIsDark(true);
    }
  };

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

  const handleLogout = () => {
    logout();
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    router.push("/login");
  };

  const handleSwitchAccount = () => {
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

  const renderRoleBadge = (role: string) => {
    switch (role) {
      case "admin":
        return <Badge variant="danger" size="sm">管理者</Badge>;
      case "manager":
        return <Badge variant="purple" size="sm">管理職</Badge>;
      case "creator":
        return <Badge variant="success" size="sm">作成者</Badge>;
      case "sales":
        return <Badge variant="info" size="sm">営業担当</Badge>;
      default:
        return <Badge variant="default" size="sm">一般社員</Badge>;
    }
  };

  const navItems = [
    { href: "/", label: "マイダッシュボード", exact: true },
    {
      href: "/courses",
      label: "学習コース",
      icon: BookOpen,
      badge: "NEW",
    },
    { href: "/knowledge", label: "ナレッジ", icon: FileCode },
    { href: "/events", label: "イベント・勉強会", icon: Calendar },
    { href: "/talent", label: "タレント検索", icon: Search },
  ];

  // 権限保有者向けの管理メニュー一覧
  const adminItems = [
    ...(currentUser &&
    (currentUser.role === "admin" ||
      currentUser.role === "manager" ||
      currentUser.role === "sales")
      ? [{ href: "/projects", label: "アカウント・案件管理", icon: Briefcase, desc: "顧客アカウント・配下案件・稼働率管理" }]
      : []),
    ...(currentUser &&
    (currentUser.role === "admin" ||
      currentUser.role === "manager" ||
      currentUser.role === "creator" ||
      currentUser.is_mentor)
      ? [{ href: "/admin/courses", label: "コース管理 (CMS)", icon: Edit3, desc: "学習コース・単元・クイズ編集" }]
      : []),
    ...(currentUser && (currentUser.role === "admin" || currentUser.role === "manager")
      ? [
          { href: "/admin/reviews", label: "下書きレビュー・承認", icon: ClipboardCheck, desc: "MCP/Web下書きの確認・本公開" },
          { href: "/admin/matrix", label: "マトリクス分析", icon: Grid, desc: "部署・全社スキルマトリクス" },
          { href: "/analytics", label: "統合アナリティクス", icon: BarChart3, desc: "組織・学習・ナレッジ指標" },
          { href: "/supervisors", label: "上司・組織管理", icon: Users, desc: "1on1・組織リレーション割当" },
        ]
      : []),
    ...(currentUser && currentUser.role === "admin"
      ? [{ href: "/admin/skills", label: "スキル定義管理", icon: Sliders, desc: "スキル項目・閾値・職種基準" }]
      : []),
  ];

  const isAnyAdminActive = adminItems.some((item) => pathname.startsWith(item.href));

  // 未認証時およびログイン画面ではヘッダを非表示（防御的ガード）
  if (!isAuthenticated || pathname === "/login") {
    return null;
  }

  // /onboarding 表示時は集中レイアウトヘッダー（ロゴ＋「後から設定する」＋ログアウトのみ）
  if (isOnboardingPage) {
    return (
      <header className="bg-white/85 dark:bg-[#0b0f17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.08] sticky top-0 z-50 transition-colors">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-3 tracking-tight">
              <div className="w-8 h-8 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg flex items-center justify-center shadow-xs">
                <Layers className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Currere
                </span>
                <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                  初期設定ウィザード
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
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

              {isAuthenticated && (
                <>
                  {currentUser?.onboarding_status === "completed" ? (
                    <button
                      type="button"
                      onClick={() => router.push("/")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
                    >
                      <span>ダッシュボードへ戻る</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSkipOnboardingFromHeader}
                      disabled={isSkippingOnboarding}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>{isSkippingOnboarding ? "スキップ中..." : "後から設定する"}</span>
                    </button>
                  )}

                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    title="ログアウト"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ログアウト</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      <header className="bg-white/85 dark:bg-[#0b0f17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.08] sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center gap-4 xl:gap-6">
            {/* 左側：モバイルハンバーガー ＋ ロゴ ＋ メインナビ */}
            <div className="flex items-center gap-3 lg:gap-4 xl:gap-6 min-w-0">
              {/* モバイル・タブレット用ハンバーガーボタン (< lg) */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label={mobileMenuOpen ? "メニューを閉じる" : "メニューを開く"}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <Link href="/" className="flex items-center gap-2.5 tracking-tight group shrink-0">
                <div className="w-8 h-8 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg flex items-center justify-center shadow-xs group-hover:bg-indigo-700 transition-colors">
                  <Layers className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Currere
                  </span>
                  <span className="hidden xl:inline text-xs text-slate-400 font-mono">
                    v2.0
                  </span>
                </div>
                <span className="hidden sm:inline-block lg:hidden text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md font-medium">
                  キャリア＆ナレッジハブ
                </span>
              </Link>

              {/* デスクトップナビゲーション (lg以上): 共通5項目 + 管理ドロップダウン */}
              <nav className="hidden lg:flex items-center space-x-0.5 xl:space-x-1 shrink-0">
                {navItems.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`px-2 xl:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        isActive
                          ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}

                {/* 権限保有者のみ「管理」ドロップダウン */}
                {adminItems.length > 0 && (
                  <div className="relative shrink-0" ref={adminMenuRef}>
                    <button
                      type="button"
                      onClick={() => setAdminMenuOpen((prev) => !prev)}
                      className={`px-2 xl:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        isAnyAdminActive || adminMenuOpen
                          ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                      <span>管理</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${adminMenuOpen ? "rotate-180" : ""}`}
                      />
                    </button>

                    {adminMenuOpen && (
                      <div className="absolute left-0 mt-2 w-64 bg-white dark:bg-[#131d31] rounded-xl shadow-lg border border-slate-200/80 dark:border-white/[0.08] py-1.5 z-50">
                        <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          管理・分析メニュー
                        </div>
                        {adminItems.map((item) => {
                          const Icon = item.icon;
                          const active = pathname.startsWith(item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setAdminMenuOpen(false)}
                              className={`flex items-start gap-2.5 px-3.5 py-2 transition-colors ${
                                active
                                  ? "bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300"
                                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                              }`}
                            >
                              <Icon className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" strokeWidth={1.5} />
                              <div>
                                <div className="text-xs font-bold leading-tight">{item.label}</div>
                                <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{item.desc}</div>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </nav>
            </div>

            {/* 右側：ユーティリティ & ユーザープロフィール */}
            <div className="flex items-center gap-2 xl:gap-3 shrink-0 lg:pl-4 lg:ml-1 lg:border-l lg:border-slate-200/80 dark:lg:border-slate-800">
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
              {isAuthenticated && currentUser ? (
                <div className="relative" ref={dropdownRef}>
                  <button
                    onClick={() => setDropdownOpen(!dropdownOpen)}
                    className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
                      {currentUser.name.charAt(0)}
                    </div>
                    <div className="hidden md:block lg:hidden xl:block text-left max-w-[116px]">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                        {currentUser.name}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight truncate">
                        {currentUser.department || "所属未設定"}
                      </div>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>

                  {/* ユーザードロップダウンメニュー */}
                  {dropdownOpen && (
                    <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#131d31] rounded-xl shadow-lg border border-slate-200/80 dark:border-white/[0.08] py-1 z-50">
                      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/[0.06]">
                        <div className="font-bold text-xs text-slate-900 dark:text-white">
                          {currentUser.name}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                          {currentUser.email}
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                          {renderRoleBadge(currentUser.role)}
                          {currentUser.is_mentor && (
                            <Badge variant="purple" size="sm">
                              <Sparkles className="w-3 h-3 text-purple-600" /> メンター
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="py-1">
                        <Link
                          href="/"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>マイダッシュボード</span>
                        </Link>

                        <Link
                          href="/?tab=career"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5 text-indigo-500" />
                          <span>業務経歴書</span>
                        </Link>

                        <Link
                          href="/projects"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Briefcase className="w-3.5 h-3.5 text-indigo-500" />
                          <span>参画中の現場・案件</span>
                        </Link>

                        <Link
                          href="/settings/mcp"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Cpu className="w-3.5 h-3.5 text-indigo-500" />
                          <span>AI連携 (MCP / APIトークン)</span>
                        </Link>

                        <Link
                          href="/onboarding"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center justify-between px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <span className="flex items-center gap-2.5">
                            <Compass className="w-3.5 h-3.5 text-indigo-500" />
                            <span>初期設定・目標設定</span>
                          </span>
                          {currentUser.onboarding_status && currentUser.onboarding_status !== "completed" && (
                            <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.2 rounded">
                              未完了
                            </span>
                          )}
                        </Link>

                        <button
                          type="button"
                          onClick={() => {
                            setDropdownOpen(false);
                            setPasswordModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                          <span>パスワード変更</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                        >
                          <LogIn className="w-3.5 h-3.5 text-slate-400" />
                          <span>別のアカウントでログイン</span>
                        </button>
                      </div>

                      <div className="border-t border-slate-100 dark:border-white/[0.06] pt-1">
                        <button
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer text-left font-semibold"
                        >
                          <LogOut className="w-3.5 h-3.5 text-rose-500" />
                          <span>ログアウト</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/login"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-lg shadow-2xs transition-all"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>ログイン</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* モバイル・タブレット用ドロワーメニュー (< lg) */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0b0f17] shadow-lg">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
              {/* メインナビ */}
              <div className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  メニュー
                </div>
                {navItems.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                        isActive
                          ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {Icon ? <Icon className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
                        <span>{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>

              {/* 管理メニュー（権限保有者のみ） */}
              {adminItems.length > 0 && (
                <div className="space-y-1 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    管理・分析
                  </div>
                  {adminItems.map((item) => {
                    const Icon = item.icon;
                    const active = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                          active
                            ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                            : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        }`}
                      >
                        <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}

              {/* 個人設定クイックリンク */}
              {isAuthenticated && currentUser && (
                <div className="space-y-1 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Link
                    href="/?tab=career"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <FileText className="w-4 h-4 text-indigo-500" />
                    <span>業務経歴書</span>
                  </Link>
                  <Link
                    href="/projects"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <Briefcase className="w-4 h-4 text-indigo-500" />
                    <span>参画中の現場・案件</span>
                  </Link>
                  <Link
                    href="/settings/mcp"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <Cpu className="w-4 h-4 text-indigo-500" />
                    <span>AI連携 (MCP / APIトークン)</span>
                  </Link>
                  <Link
                    href="/onboarding"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <Compass className="w-4 h-4 text-indigo-500" />
                    <span>初期設定・目標設定</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setPasswordModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-slate-400" />
                    <span>パスワード変更</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* パスワード変更モーダル */}
      <PasswordChangeModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </>
  );
}
