"use client";

import React from "react";
import Link from "next/link";
import { Layers, KeyRound } from "lucide-react";
import { AuthUser } from "@/lib/api";
import {
  ADMIN_NAV_GROUP_LABELS,
  ADMIN_NAV_GROUP_ORDER,
  AdminNavItem,
  NavItem,
  PERSONAL_QUICK_LINKS,
} from "./navItems";

interface MobileDrawerProps {
  isOpen: boolean;
  pathname: string;
  navItems: NavItem[];
  adminItems: AdminNavItem[];
  isAuthenticated: boolean;
  currentUser: AuthUser | null;
  pendingBadgeCount?: number;
  onClose: () => void;
  onOpenPasswordModal: () => void;
}

export default function MobileDrawer({
  isOpen,
  pathname,
  navItems,
  adminItems,
  isAuthenticated,
  currentUser,
  pendingBadgeCount = 0,
  onClose,
  onOpenPasswordModal,
}: MobileDrawerProps) {
  if (!isOpen) return null;

  const groupedAdminItems = ADMIN_NAV_GROUP_ORDER.map((groupKey) => ({
    key: groupKey,
    label: ADMIN_NAV_GROUP_LABELS[groupKey],
    items: adminItems.filter((item) => item.group === groupKey),
  })).filter((group) => group.items.length > 0);
  const mobileQuickLinks = PERSONAL_QUICK_LINKS.filter((item) => item.href !== "/growth");
  const badgeText = pendingBadgeCount > 99 ? "99+" : String(pendingBadgeCount);

  return (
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
                onClick={onClose}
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
          <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="px-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <span>管理・分析</span>
              {pendingBadgeCount > 0 && (
                <span
                  className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none tabular-nums"
                  aria-label={`要対応 ${pendingBadgeCount}件`}
                >
                  {badgeText}
                </span>
              )}
            </div>
            {groupedAdminItems.map((group) => (
              <div key={group.key} className="space-y-1">
                <div className="px-3 pt-1 text-[10px] font-bold text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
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
            ))}
          </div>
        )}

        {/* 個人設定クイックリンク */}
        {isAuthenticated && currentUser && (
          <div className="space-y-1 pt-3 border-t border-slate-100 dark:border-slate-800">
            {mobileQuickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                >
                  <Icon className="w-4 h-4 text-indigo-500" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPasswordModal();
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
  );
}
