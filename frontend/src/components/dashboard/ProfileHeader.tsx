"use client";

import React from "react";
import { UserPublicProfile } from "@/lib/api";
import { MessageSquare, Check, ShieldCheck } from "lucide-react";

interface ProfileHeaderProps {
  profile: UserPublicProfile;
  onToggleMentor: () => void;
}

export default function ProfileHeader({ profile, onToggleMentor }: ProfileHeaderProps) {
  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 sm:p-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 dark:bg-indigo-500 text-white font-bold text-2xl flex items-center justify-center shadow-xs border border-indigo-500/30">
            {profile.name.slice(0, 1)}
          </div>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                {profile.name_kana && (
                  <p className="text-[11px] font-medium text-slate-400 dark:text-slate-400 leading-tight mb-0.5">
                    {profile.name_kana}
                  </p>
                )}
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{profile.name}</h1>
              </div>
              <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-md font-medium border border-slate-200 dark:border-slate-700">
                {profile.department || "部署未設定"}
              </span>
              {profile.role === "admin" && (
                <span className="text-xs bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2.5 py-1 rounded-md font-semibold border border-rose-200 dark:border-rose-800">
                  管理者
                </span>
              )}
              {profile.role === "manager" && (
                <span className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-2.5 py-1 rounded-md font-semibold border border-indigo-200 dark:border-indigo-800">
                  管理職
                </span>
              )}
              {profile.role === "creator" && (
                <span className="text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-md font-semibold border border-emerald-200 dark:border-emerald-800">
                  作成者
                </span>
              )}
              {profile.role === "sales" && (
                <span className="text-xs bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 px-2.5 py-1 rounded-md font-semibold border border-sky-200 dark:border-sky-800">
                  営業担当
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{profile.email}</p>
            {profile.teams_id && (
              <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 mt-2 font-medium">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Teams: {profile.teams_id}</span>
              </div>
            )}
          </div>
        </div>

        {/* メンタートグル */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">メンター・相談受付</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              後輩や他メンバーからの学習相談を受け付ける
            </p>
          </div>
          <button
            onClick={onToggleMentor}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 ${
              profile.is_mentor
                ? "bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-400/30"
                : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            {profile.is_mentor && <Check className="w-3.5 h-3.5" />}
            <span>{profile.is_mentor ? "メンター受付中" : "受付停止中"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
