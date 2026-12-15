"use client";

import React, { useState } from "react";
import { CareerProfileData, generateCareerPrDraftApi } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  PREFECTURES,
  calculateAge,
  calculateMonthsInclusive,
  formatMonthsJa,
} from "@/lib/careerCalc";
import {
  User,
  Building2,
  MapPin,
  GraduationCap,
  Calendar,
  FileText,
  EyeOff,
  Sparkles,
  Loader2,
} from "lucide-react";

interface CareerBasicInfoFormProps {
  profile: CareerProfileData;
  userName: string;
  targetUserId?: number;
  viewerId?: number;
  onChange: (next: CareerProfileData) => void;
}

export default function CareerBasicInfoForm({
  profile,
  userName,
  targetUserId,
  viewerId,
  onChange,
}: CareerBasicInfoFormProps) {
  const { showToast } = useToast();
  const [isGeneratingDraft, setIsGeneratingDraft] = useState(false);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  const updateField = <K extends keyof CareerProfileData>(
    key: K,
    value: CareerProfileData[K]
  ) => {
    onChange({ ...profile, [key]: value });
  };

  const executeGenerateDraft = async () => {
    if (!targetUserId) return;
    setIsGeneratingDraft(true);
    try {
      const res = await generateCareerPrDraftApi(targetUserId, viewerId);
      updateField("self_pr", res.draft_text);
      setConfirmOverwriteOpen(false);
      showToast("参画実績・スキルから自己PRのたたき台を作成しました", "success");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "自己PRたたき台の作成に失敗しました。"), "error");
    } finally {
      setIsGeneratingDraft(false);
    }
  };

  const handleClickGenerateDraft = () => {
    if (!targetUserId || isGeneratingDraft) return;
    if ((profile.self_pr || "").trim().length > 0) {
      setConfirmOverwriteOpen(true);
      return;
    }
    void executeGenerateDraft();
  };

  const age = calculateAge(profile.birth_date);
  const totalExpMonths = calculateMonthsInclusive(profile.career_start_ym, null);
  const selfPrLen = (profile.self_pr || "").length;

  return (
    <div className="space-y-6">
      {/* 基本情報セクション */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <User className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>基本情報（業務経歴書ヘッダー）</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              イニシャルや都道府県を入力しておくと、客先提出時のマスキング出力がワンクリックで正確に動作します。
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 px-2.5 py-1 rounded-full self-start sm:self-center">
            <EyeOff className="w-3 h-3" />
            <span>マスク時：イニシャル・年齢・都道府県のみ表示</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 会社名 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>会社名</span>
            </label>
            <input
              type="text"
              value={profile.company_name || ""}
              onChange={(e) => updateField("company_name", e.target.value)}
              placeholder="例: 株式会社サンプルテック"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 社員NO */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>社員NO</span>
              <span className="text-[10px] font-normal text-slate-400">マスク時非表示</span>
            </label>
            <input
              type="text"
              value={profile.employee_code || ""}
              onChange={(e) => updateField("employee_code", e.target.value)}
              placeholder="例: EMP-0012"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 性別（任意） */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              性別（任意）
            </label>
            <select
              value={profile.gender || ""}
              onChange={(e) => updateField("gender", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">未選択（空欄）</option>
              <option value="男性">男性</option>
              <option value="女性">女性</option>
              <option value="その他">その他</option>
              <option value="非公開">非公開</option>
            </select>
          </div>

          {/* 氏名（漢字） */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              氏名（漢字）
            </label>
            <input
              type="text"
              value={profile.full_name ?? userName}
              onChange={(e) => updateField("full_name", e.target.value)}
              placeholder={userName || "例: 佐藤 開発"}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* フリガナ */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>フリガナ</span>
              <span className="text-[10px] font-normal text-slate-400">マスク時非表示</span>
            </label>
            <input
              type="text"
              value={profile.full_name_kana || ""}
              onChange={(e) => updateField("full_name_kana", e.target.value)}
              placeholder="例: サトウ カイハツ"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* イニシャル */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>イニシャル（客先提出用）</span>
              <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">推奨</span>
            </label>
            <input
              type="text"
              value={profile.initial || ""}
              onChange={(e) => updateField("initial", e.target.value)}
              placeholder="例: K.S."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 生年月日 + 満年齢リアルタイム表示 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>生年月日</span>
              </span>
              {age !== null && (
                <span className="text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.2 rounded">
                  満 {age} 歳
                </span>
              )}
            </label>
            <input
              type="date"
              value={profile.birth_date || ""}
              onChange={(e) => updateField("birth_date", e.target.value || null)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 業務開始年月 + 総経験年数リアルタイム表示 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>業務開始年月</span>
              {totalExpMonths !== null && totalExpMonths > 0 && (
                <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.2 rounded">
                  総経験 {formatMonthsJa(totalExpMonths)}
                </span>
              )}
            </label>
            <input
              type="month"
              value={profile.career_start_ym || ""}
              onChange={(e) => updateField("career_start_ym", e.target.value || null)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 最寄り駅 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>最寄り駅</span>
            </label>
            <input
              type="text"
              value={profile.nearest_station || ""}
              onChange={(e) => updateField("nearest_station", e.target.value)}
              placeholder="例: JR山手線 新宿駅"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 現住所（都道府県セレクト） */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>現住所（都道府県）</span>
              <span className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">
                マスク時も表示
              </span>
            </label>
            <select
              value={profile.address_prefecture || ""}
              onChange={(e) => updateField("address_prefecture", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">-- 都道府県を選択 --</option>
              {PREFECTURES.map((pref) => (
                <option key={pref} value={pref}>
                  {pref}
                </option>
              ))}
            </select>
          </div>

          {/* 現住所（市区町村以降） */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>現住所（市区町村以降・任意）</span>
              <span className="text-[10px] font-normal text-slate-400">
                マスク時は自動で非表示になります
              </span>
            </label>
            <input
              type="text"
              value={profile.address_detail || ""}
              onChange={(e) => updateField("address_detail", e.target.value)}
              placeholder="例: 新宿区西新宿 1-1-1（マスクON時は出力されません）"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* 学歴 */}
          <div className="space-y-1.5 md:col-span-2 lg:col-span-3">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
              <span>最終学歴</span>
            </label>
            <input
              type="text"
              value={profile.education || ""}
              onChange={(e) => updateField("education", e.target.value)}
              placeholder="例: 〇〇大学 情報工学部 卒業"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* 自己アピールセクション（シート1相当） */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>自己アピール・強み（シート1：アピール）</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              得意分野・これまでの成果・チームでの立ち回り・今後の志向などを記載してください（全職種共通）。
            </p>
          </div>
          <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
            {targetUserId && (
              <button
                type="button"
                onClick={handleClickGenerateDraft}
                disabled={isGeneratingDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isGeneratingDraft ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {isGeneratingDraft ? "作成中..." : "参画実績・スキルからたたき台を作成"}
                </span>
              </button>
            )}
            <span className="text-xs font-mono text-slate-400 shrink-0">{selfPrLen} 文字</span>
          </div>
        </div>

        <textarea
          value={profile.self_pr || ""}
          onChange={(e) => updateField("self_pr", e.target.value)}
          rows={5}
          placeholder="例: Webアプリケーションの設計〜運用まで一貫して携わってきました。要件整理段階からビジネス部門・顧客と密にコミュニケーションを取り、品質とスピードを両立した開発推進が強みです..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 p-3.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        />
      </div>

      <ConfirmDialog
        open={confirmOverwriteOpen}
        onClose={() => {
          if (!isGeneratingDraft) setConfirmOverwriteOpen(false);
        }}
        onConfirm={executeGenerateDraft}
        variant="primary"
        loading={isGeneratingDraft}
        title="自己PRをたたき台で上書きしますか？"
        description="現在入力されている自己PRの内容を、参画実績・保有スキル・資格から生成したたたき台で上書きします。"
        confirmLabel="上書きして作成"
      />
    </div>
  );
}
