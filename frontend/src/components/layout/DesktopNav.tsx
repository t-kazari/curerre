"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Shield, ChevronDown } from "lucide-react";
import {
  ADMIN_NAV_GROUP_LABELS,
  ADMIN_NAV_GROUP_ORDER,
  AdminNavItem,
  NavItem,
} from "./navItems";

interface DesktopNavProps {
  pathname: string;
  navItems: NavItem[];
  adminItems: AdminNavItem[];
  adminMenuOpen: boolean;
  setAdminMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  adminMenuRef: React.RefObject<HTMLDivElement | null>;
  pendingBadgeCount?: number;
}

export default function DesktopNav({
  pathname,
  navItems,
  adminItems,
  adminMenuOpen,
  setAdminMenuOpen,
  adminMenuRef,
  pendingBadgeCount = 0,
}: DesktopNavProps) {
  const isAnyAdminActive = adminItems.some((item) => pathname.startsWith(item.href));
  const groupedAdminItems = ADMIN_NAV_GROUP_ORDER.map((groupKey) => ({
    key: groupKey,
    label: ADMIN_NAV_GROUP_LABELS[groupKey],
    items: adminItems.filter((item) => item.group === groupKey),
  })).filter((group) => group.items.length > 0);
  const badgeText = pendingBadgeCount > 99 ? "99+" : String(pendingBadgeCount);

  useEffect(() => {
    if (!adminMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAdminMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [adminMenuOpen, setAdminMenuOpen]);

  return (
    <nav className="hidden lg:flex items-center gap-0.5 2xl:gap-1 min-w-0">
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
            {item.shortLabel ? (
              <>
                <span className="2xl:hidden">{item.shortLabel}</span>
                <span className="hidden 2xl:inline">{item.label}</span>
              </>
            ) : (
              <span>{item.label}</span>
            )}
          </Link>
        );
      })}

      {/* 権限保有者のみ「管理」ドロップダウン */}
      {adminItems.length > 0 && (
        <div className="relative shrink-0" ref={adminMenuRef}>
          <button
            type="button"
            onClick={() => setAdminMenuOpen((prev) => !prev)}
            aria-expanded={adminMenuOpen}
            aria-haspopup="menu"
            className={`px-2 xl:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isAnyAdminActive || adminMenuOpen
                ? "bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-white font-bold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
            }`}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            <span>管理</span>
            {pendingBadgeCount > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none tabular-nums"
                aria-label={`要対応 ${pendingBadgeCount}件`}
              >
                {badgeText}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${adminMenuOpen ? "rotate-180" : ""}`}
            />
          </button>

          {adminMenuOpen && (
            <div className="absolute left-0 mt-2 w-80 max-h-[75vh] overflow-y-auto bg-white dark:bg-[#131d31] rounded-xl shadow-lg border border-slate-200/80 dark:border-white/[0.08] py-1.5 z-50">
              {groupedAdminItems.map((group, idx) => (
                <div
                  key={group.key}
                  className={
                    idx > 0
                      ? "mt-1 pt-1.5 border-t border-slate-100 dark:border-white/[0.06]"
                      : ""
                  }
                >
                  <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.label}
                  </div>
                  {group.items.map((item) => {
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
                        <Icon
                          className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400"
                          strokeWidth={1.5}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">{item.label}</div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {item.desc}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
