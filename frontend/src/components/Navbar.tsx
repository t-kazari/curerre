"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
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
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import { Badge } from "@/components/ui/Badge";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, isAuthenticated, logout } = useCurrentUser();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setDropdownOpen(false);
    router.push("/login");
  };

  const renderRoleBadge = (role: string) => {
    switch (role) {
      case "admin":
        return <Badge variant="danger" size="sm">管理者</Badge>;
      case "manager":
        return <Badge variant="purple" size="sm">管理職</Badge>;
      case "creator":
        return <Badge variant="success" size="sm">作成者</Badge>;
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

  return (
    <header className="bg-white/85 dark:bg-[#0b0f17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.08] sticky top-0 z-50 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          {/* ロゴ ＆ メインナビゲーション */}
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-3 tracking-tight group">
              <div className="w-8 h-8 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg flex items-center justify-center shadow-xs group-hover:bg-indigo-700 transition-colors">
                <Layers className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Currere
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  v2.0
                </span>
              </div>
              <span className="hidden sm:inline-block text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md font-medium">
                自律成長基盤
              </span>
            </Link>

            <nav className="hidden lg:flex items-center space-x-1">
              {navItems.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                      isActive
                        ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />}
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              {/* コース管理 (CMS): admin, manager, creator, メンターに表示 */}
              {currentUser &&
                (currentUser.role === "admin" ||
                  currentUser.role === "manager" ||
                  currentUser.role === "creator" ||
                  currentUser.is_mentor) && (
                  <Link
                    href="/admin/courses"
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                      pathname.startsWith("/admin/courses")
                        ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>コース管理</span>
                  </Link>
                )}

              {/* スキル定義管理 (CMS): admin に表示 */}
              {currentUser && currentUser.role === "admin" && (
                <Link
                  href="/admin/skills"
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    pathname.startsWith("/admin/skills")
                      ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>スキル定義</span>
                </Link>
              )}

              {/* スキルマトリクス分析: admin, manager に表示 */}
              {currentUser &&
                (currentUser.role === "admin" || currentUser.role === "manager") && (
                  <Link
                    href="/admin/matrix"
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                      pathname.startsWith("/admin/matrix")
                        ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>マトリクス分析</span>
                  </Link>
                )}
            </nav>
          </div>

          {/* ユーティリティ & ユーザープロフィール */}
          <div className="flex items-center gap-3">
            {/* ダークモード切り替えボタン */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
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
                  className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center font-bold text-xs shadow-2xs">
                    {currentUser.name.charAt(0)}
                  </div>
                  <div className="hidden md:block text-left">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">
                      {currentUser.name}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight">
                      {currentUser.department || "所属未設定"}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {/* ドロップダウンメニュー */}
                {dropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-[#131d31] rounded-xl shadow-lg border border-slate-200/80 dark:border-white/[0.08] py-1 z-50">
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/[0.06]">
                      <div className="font-bold text-xs text-slate-900 dark:text-white">
                        {currentUser.name}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        {currentUser.email}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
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
                        href="/login"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5 text-slate-400" />
                        <span>別のアカウントでログイン</span>
                      </Link>
                    </div>

                    <div className="border-t border-slate-100 dark:border-white/[0.06] pt-1">
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer text-left font-semibold"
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
    </header>
  );
}
