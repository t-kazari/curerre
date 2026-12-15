"use client";

import React from "react";
import { X } from "lucide-react";
import type { ThresholdModalState } from "../types";

interface ThresholdModalProps {
  modal: ThresholdModalState;
  onChange: React.Dispatch<React.SetStateAction<ThresholdModalState>>;
  onSave: () => void;
}

export function ThresholdModal({ modal, onChange, onSave }: ThresholdModalProps) {
  if (!modal.isOpen || !modal.skill) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-[#161d2d] rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
              「{modal.skill.name}」レベル判定閾値 (1〜5)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              チェック項目合計得点に応じて到達するレベル境界値（最小点〜最大点）を指定します。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, isOpen: false }))}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 py-2">
          <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-slate-500 px-2">
            <div className="col-span-3">レベル</div>
            <div className="col-span-4">最小点 (min)</div>
            <div className="col-span-1 text-center">〜</div>
            <div className="col-span-4">最大点 (max)</div>
          </div>

          {modal.thresholds.map((th, idx) => (
            <div key={th.level} className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/70 p-2 rounded-lg">
              <div className="col-span-3 flex items-center gap-1">
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                  {th.level}
                </span>
                <span className="text-xs font-semibold text-slate-700">Lv.{th.level}</span>
              </div>
              <div className="col-span-4">
                <input
                  type="number"
                  value={th.min_point}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onChange((prev) => ({
                      ...prev,
                      thresholds: prev.thresholds.map((item, i) =>
                        i === idx ? { ...item, min_point: val } : item
                      ),
                    }));
                  }}
                  className="w-full px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="col-span-1 text-center text-slate-400 text-xs">〜</div>
              <div className="col-span-4">
                <input
                  type="number"
                  value={th.max_point}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onChange((prev) => ({
                      ...prev,
                      thresholds: prev.thresholds.map((item, i) =>
                        i === idx ? { ...item, max_point: val } : item
                      ),
                    }));
                  }}
                  className="w-full px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, isOpen: false }))}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
          >
            閾値を保存する
          </button>
        </div>
      </div>
    </div>
  );
}
