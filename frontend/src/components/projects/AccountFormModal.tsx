"use client";

import React, { useEffect, useState } from "react";
import {
  AccountItem,
  AccountPayload,
  MasterOptionItem,
  SupervisorSimple,
  createAccountApi,
  fetchMasterOptions,
  updateAccountApi,
} from "@/lib/api";
import { IMPORTANCE_META } from "./projectConstants";
import { X, AlertCircle, Save, Building2 } from "lucide-react";

interface AccountFormModalProps {
  isOpen: boolean;
  initialAccount: AccountItem | null;
  users: SupervisorSimple[];
  viewerId: number;
  onClose: () => void;
  onSaved: (saved?: AccountItem) => Promise<void>;
}

export default function AccountFormModal({
  isOpen,
  initialAccount,
  users,
  viewerId,
  onClose,
  onSaved,
}: AccountFormModalProps) {
  if (!isOpen) return null;
  return (
    <AccountFormModalInner
      key={initialAccount ? `edit-${initialAccount.id}` : "new"}
      initialAccount={initialAccount}
      users={users}
      viewerId={viewerId}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function AccountFormModalInner({
  initialAccount,
  users,
  viewerId,
  onClose,
  onSaved,
}: Omit<AccountFormModalProps, "isOpen">) {
  const isEdit = Boolean(initialAccount);

  const [name, setName] = useState(initialAccount?.name || "");
  const [importance, setImportance] = useState(initialAccount?.importance || "B");
  const [industry, setIndustry] = useState(initialAccount?.industry || "");
  const [isInhouse, setIsInhouse] = useState(Boolean(initialAccount?.is_inhouse));
  const [salesOwnerId, setSalesOwnerId] = useState<string>(
    initialAccount?.sales_owner_id ? String(initialAccount.sales_owner_id) : ""
  );
  const [location, setLocation] = useState(initialAccount?.location || "");
  const [websiteUrl, setWebsiteUrl] = useState(initialAccount?.website_url || "");
  const [description, setDescription] = useState(initialAccount?.description || "");
  const [internalNotes, setInternalNotes] = useState(initialAccount?.internal_notes || "");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [industryOptions, setIndustryOptions] = useState<MasterOptionItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetchMasterOptions("industry")
      .then((items) => {
        if (!cancelled) setIndustryOptions(items);
      })
      .catch(() => {
        // マスタ未取得時は自由入力のみ維持
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("アカウント名（顧客名・社内区分）を入力してください。");
      return;
    }

    const payload: AccountPayload = {
      name: name.trim(),
      importance,
      industry: industry.trim() || null,
      is_inhouse: isInhouse,
      sales_owner_id: salesOwnerId ? Number(salesOwnerId) : null,
      location: location.trim() || null,
      website_url: websiteUrl.trim() || null,
      description: description.trim() || null,
      internal_notes: internalNotes.trim() || null,
    };

    setSubmitting(true);
    setError(null);
    try {
      const saved =
        isEdit && initialAccount
          ? await updateAccountApi(initialAccount.id, payload, viewerId)
          : await createAccountApi(payload, viewerId);
      await onSaved(saved);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "アカウント情報の保存に失敗しました。"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#121824] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {isEdit ? "アカウント情報の編集" : "新規 アカウント登録"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                顧客企業（または自社区分）のアカウント重要度・担当営業・基本情報を管理します
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 基本情報 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                アカウント名（顧客企業名・自社区分） <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例: 株式会社アークリテール / 自社（社内）"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                アカウント重要度 <span className="text-rose-500">*</span>
              </label>
              <select
                value={importance}
                onChange={(e) => setImportance(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {Object.entries(IMPORTANCE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                業種
              </label>
              <input
                type="text"
                list="account-industry-options"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="例: 流通・EC / 金融・保険 / 製造・物流"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <datalist id="account-industry-options">
                {industryOptions.map((opt) => (
                  <option key={opt.id} value={opt.label} />
                ))}
              </datalist>
            </div>
          </div>

          {/* 自社フラグ・担当営業 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                主担当営業
              </label>
              <select
                value={salesOwnerId}
                onChange={(e) => setSalesOwnerId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">未指定</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 cursor-pointer">
              <input
                type="checkbox"
                checked={isInhouse}
                onChange={(e) => setIsInhouse(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-200">自社・社内案件アカウント</span>
                <p className="text-[10px] text-slate-400">社内開発・自社プロダクト用区分の場合にチェック</p>
              </div>
            </label>
          </div>

          {/* 所在地・Webサイト */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                所在地・拠点
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="例: 東京都港区 / 大阪市北区"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Webサイト URL
              </label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* 概要・社内限定メモ */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              アカウント概要・取引背景
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="顧客の事業領域、取引規模、主要システムの傾向など"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-bold text-rose-700 dark:text-rose-300 mb-1">
              営業・管理職限定メモ（一般社員には非公開）
            </label>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="口座開拓方針、契約条件の注意点、キーマン情報など"
              className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? "保存中..." : isEdit ? "更新する" : "アカウントを登録する"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
