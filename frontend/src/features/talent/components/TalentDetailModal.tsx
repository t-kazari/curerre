"use client";

import React from "react";
import Link from "next/link";
import {
  Award,
  Lock,
  Unlock,
  X,
  Heart,
  FileText,
  MessageSquare,
} from "lucide-react";
import type { SkillCategory, UserPublicProfile } from "@/lib/api";
import SkillRadarChart from "@/components/SkillRadarChart";

interface TalentDetailModalProps {
  activeUser: UserPublicProfile | null;
  currentUserId?: number;
  categories: SkillCategory[];
  onClose: () => void;
  onOpenGratitudeModal: () => void;
}

export function TalentDetailModal({
  activeUser,
  currentUserId,
  categories,
  onClose,
  onOpenGratitudeModal,
}: TalentDetailModalProps) {
  if (!activeUser) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 my-8 space-y-6">
        {/* モーダルヘッダー */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white font-bold text-xl flex items-center justify-center shadow">
              {activeUser.name.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {activeUser.name}
                </h2>
                {activeUser.name_kana && (
                  <span className="text-xs text-slate-400 dark:text-slate-400 font-medium">
                    （{activeUser.name_kana}）
                  </span>
                )}
                <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded font-medium">
                  {activeUser.department}
                </span>
                {activeUser.is_mentor && (
                  <span className="text-xs bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-full font-bold">
                    メンター受付中
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{activeUser.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 権限バナー */}
        {activeUser.has_full_access ? (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-300">
            <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">【フルアクセス権限】</span>
              <span>
                あなたは本人、直属の上司、または管理職・管理者であるため、素点およびチェック項目の詳細を閲覧可能です。
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-300">
            <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">【一般社員向け公開プロフィール】</span>
              <span>
                一般社員同士の閲覧のため、素点（点数）やチェック項目の生データはプライバシー保護のため非公開です。
              </span>
            </div>
          </div>
        )}

        {/* レーダーチャート（新SkillRadarChartを使用） */}
        <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
          <SkillRadarChart
            userSkills={activeUser.skills}
            categories={categories}
          />
        </div>

        {/* スキル詳細一覧 */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            スキル詳細一覧
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeUser.skills.map((sk) => (
              <div
                key={sk.skill_id}
                className="p-2.5 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {sk.skill_name}
                  </span>
                  <span className="text-xs text-slate-500 ml-2">
                    ({sk.category_name})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/50 dark:border-blue-800/50 px-2 py-0.5 rounded">
                    Lv.{sk.level}
                  </span>
                  {activeUser.has_full_access && sk.total_point !== null && (
                    <span className="font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded font-semibold">
                      {sk.total_point} pt
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 保有資格一覧 */}
        {activeUser.certifications.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <span>保有資格</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {activeUser.certifications.map((c) => (
                <span
                  key={c.id}
                  className="text-xs bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300 px-3 py-1 rounded-lg font-medium"
                >
                  {c.name} {c.acquired_date && `(${c.acquired_date})`}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* フッターアクション: Teams連絡 ＆ 感謝バッジを贈るボタン */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {currentUserId && currentUserId !== activeUser.id && (
              <button
                onClick={onOpenGratitudeModal}
                className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Heart className="w-4 h-4 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400" />
                <span>感謝バッジを贈る</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeUser.can_view_career_sheet && (
              <Link
                href={`/career/${activeUser.id}`}
                onClick={onClose}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>業務経歴書を見る・出力</span>
              </Link>
            )}
            {activeUser.teams_id && (
              <a
                href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(activeUser.teams_id)}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Teamsで連絡する</span>
              </a>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium"
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
