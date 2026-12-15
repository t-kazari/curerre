"use client";

import React from "react";
import Link from "next/link";
import { Shield, ChevronDown } from "lucide-react";
import { AdminNavItem, NavItem } from "./navItems";

interface DesktopNavProps {
  pathname: string;
  navItems: NavItem[];
  adminItems: AdminNavItem[];
  adminMenuOpen: boolean;
  setAdminMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  adminMenuRef: React.RefObject<HTMLDivElement | null>;
}

export default function DesktopNav({
  pathname,
  navItems,
  adminItems,
  adminMenuOpen,
  setAdminMenuOpen,
  adminMenuRef,
}: DesktopNavProps) {
  const isAnyAdminActive = adminItems.some((item) => pathname.startsWith(item.href));

  return (
    <nav className="hidden xl:flex items-center gap-0.5 2xl:gap-1 min-w-0">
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
                    <Icon
                      className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400"
                      strokeWidth={1.5}
                    />
                    <div>
                      <div className="text-xs font-bold leading-tight">{item.label}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
