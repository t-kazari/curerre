"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
  ChevronDown,
  User,
  LogIn,
  LogOut,
  KeyRound,
} from "lucide-react";
import { AuthUser } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { canManageProjects } from "@/lib/auth/rbac";
import { PERSONAL_QUICK_LINKS } from "./navItems";

interface UserMenuProps {
  isAuthenticated: boolean;
  currentUser: AuthUser | null;
  dropdownOpen: boolean;
  setDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  onOpenPasswordModal: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
}

export default function UserMenu({
  isAuthenticated,
  currentUser,
  dropdownOpen,
  setDropdownOpen,
  dropdownRef,
  onOpenPasswordModal,
  onSwitchAccount,
  onLogout,
}: UserMenuProps) {
  useEffect(() => {
    if (!dropdownOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [dropdownOpen, setDropdownOpen]);

  if (!isAuthenticated || !currentUser) {
    return (
      <Link
        href="/login"
        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-lg shadow-2xs transition-all"
      >
        <LogIn className="w-3.5 h-3.5" />
        <span>ログイン</span>
      </Link>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setDropdownOpen(!dropdownOpen)}
        aria-expanded={dropdownOpen}
        aria-haspopup="menu"
        className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
      >
        <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
          {currentUser.name.charAt(0)}
        </div>
        <div className="hidden md:block text-left max-w-[116px]">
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
              <RoleBadge role={currentUser.role} />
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

            {PERSONAL_QUICK_LINKS.map((item) => {
              const Icon = item.icon;
              const label =
                item.href === "/projects" && canManageProjects(currentUser)
                  ? "アカウント・案件管理"
                  : item.label;
              if (item.showOnboardingBadge) {
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center justify-between px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{label}</span>
                    </span>
                    {currentUser.onboarding_status &&
                      currentUser.onboarding_status !== "completed" && (
                        <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.2 rounded">
                          未完了
                        </span>
                      )}
                  </Link>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onOpenPasswordModal();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-400" />
              <span>パスワード変更</span>
            </button>

            <button
              type="button"
              onClick={onSwitchAccount}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
            >
              <LogIn className="w-3.5 h-3.5 text-slate-400" />
              <span>別のアカウントでログイン</span>
            </button>
          </div>

          <div className="border-t border-slate-100 dark:border-white/[0.06] pt-1">
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer text-left font-semibold"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>ログアウト</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
