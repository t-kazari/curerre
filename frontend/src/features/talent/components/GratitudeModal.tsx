"use client";

import React from "react";
import { Heart, X, CheckCircle2 } from "lucide-react";
import type { UserPublicProfile } from "@/lib/api";

const BADGE_OPTIONS = [
  { id: "helpful", title: "的確な助言", desc: "疑問がスッキリ解決した" },
  { id: "expert", title: "エキスパート", desc: "高い技術知見を学べた" },
  { id: "kind", title: "親身なサポート", desc: "丁寧に寄り添ってくれた" },
  {
    id: "inspiring",
    title: "刺激・モチベーション",
    desc: "学習のやる気が湧いた",
  },
] as const;

interface GratitudeModalProps {
  open: boolean;
  activeUser: UserPublicProfile | null;
  selectedBadgeType: string;
  onChangeBadgeType: (value: string) => void;
  gratitudeMessage: string;
  onChangeGratitudeMessage: (value: string) => void;
  gratitudeSuccess: boolean;
  isSending: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function GratitudeModal({
  open,
  activeUser,
  selectedBadgeType,
  onChangeBadgeType,
  gratitudeMessage,
  onChangeGratitudeMessage,
  gratitudeSuccess,
  isSending,
  onClose,
  onSubmit,
}: GratitudeModalProps) {
  if (!open || !activeUser) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
            <span>{activeUser.name} さんに感謝バッジを贈る</span>
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {gratitudeSuccess ? (
          <div className="text-center py-8 space-y-2">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto animate-bounce" />
            <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
              感謝バッジを贈呈しました！
            </h4>
            <p className="text-xs text-slate-500">
              {activeUser.name} さんのダッシュボードに反映されました。
            </p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                バッジの種類を選択
              </label>
              <div className="grid grid-cols-2 gap-2">
                {BADGE_OPTIONS.map((b) => (
                  <label
                    key={b.id}
                    className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                      selectedBadgeType === b.id
                        ? "bg-rose-50 border-rose-300 text-rose-900 ring-2 ring-rose-200"
                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="badge"
                      value={b.id}
                      checked={selectedBadgeType === b.id}
                      onChange={(e) => onChangeBadgeType(e.target.value)}
                      className="sr-only"
                    />
                    <div className="font-bold">{b.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{b.desc}</div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                感謝のメッセージ（相談のお礼）
              </label>
              <textarea
                required
                rows={3}
                value={gratitudeMessage}
                onChange={(e) => onChangeGratitudeMessage(e.target.value)}
                placeholder="例: Docker環境のトラブルシュートに親身に付き合ってくださり、無事解決しました！"
                className="w-full rounded-lg border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 border focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={isSending || !gratitudeMessage.trim()}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm disabled:opacity-50 flex items-center gap-1.5"
              >
                <Heart className="w-3.5 h-3.5 fill-white" />
                <span>{isSending ? "送信中..." : "バッジを贈る"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
