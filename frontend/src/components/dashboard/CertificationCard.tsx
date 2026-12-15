"use client";

import React, { useState } from "react";
import { UserCertification, Certification } from "@/lib/api";
import { Award, Plus, Trash2, X } from "lucide-react";

interface CertificationCardProps {
  userCertifications: UserCertification[];
  allCertifications: Certification[];
  onAddCert: (certId: number, acquiredDate?: string) => Promise<void>;
  onDeleteCert: (userCertId: number) => Promise<void> | void;
}

export default function CertificationCard({
  userCertifications,
  allCertifications,
  onAddCert,
  onDeleteCert,
}: CertificationCardProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCertId, setSelectedCertId] = useState<number | "">("");
  const [acquiredDate, setAcquiredDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCertId) return;
    setIsSubmitting(true);
    try {
      await onAddCert(Number(selectedCertId), acquiredDate);
      setIsModalOpen(false);
      setSelectedCertId("");
      setAcquiredDate("");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>公的・業界認定資格</span>
        </h2>
        <button
          onClick={() => setIsModalOpen(true)}
          className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> 資格を追加
        </button>
      </div>

      {userCertifications.length === 0 ? (
        <div className="text-center py-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/30">
          <p className="text-xs text-slate-400">登録されている資格はありません</p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="mt-2 text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
          >
            資格を登録する
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {userCertifications.map((uc) => (
            <div
              key={uc.id}
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{uc.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {uc.issuer} {uc.acquired_date ? `(取得: ${uc.acquired_date})` : ""}
                </div>
              </div>
              <button
                onClick={() => onDeleteCert(uc.id)}
                className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg transition-colors cursor-pointer"
                title="資格登録を解除"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 資格追加モーダル */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">資格の登録</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  資格を選択
                </label>
                <select
                  value={selectedCertId}
                  onChange={(e) => setSelectedCertId(e.target.value ? Number(e.target.value) : "")}
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">-- 資格を選択してください --</option>
                  {allCertifications.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.issuer})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  取得年月 (任意)
                </label>
                <input
                  type="date"
                  value={acquiredDate}
                  onChange={(e) => setAcquiredDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedCertId}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {isSubmitting ? "追加中..." : "登録する"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
