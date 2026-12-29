"use client";

import React, { useId } from "react";
import { Modal } from "@/components/ui";
import type { ThresholdModalState } from "../types";

interface ThresholdModalProps {
  modal: ThresholdModalState;
  onChange: React.Dispatch<React.SetStateAction<ThresholdModalState>>;
  onSave: () => void;
}

export function ThresholdModal({ modal, onChange, onSave }: ThresholdModalProps) {
  const baseId = useId();
  const closeModal = () => onChange((prev) => ({ ...prev, isOpen: false }));

  return (
    <Modal
      open={modal.isOpen && Boolean(modal.skill)}
      onClose={closeModal}
      size="lg"
      title={modal.skill ? `「${modal.skill.name}」レベル判定閾値 (1〜5)` : undefined}
      subtitle="チェック項目合計得点に応じて到達するレベル境界値（最小点〜最大点）を指定します。"
      footer={
        <>
          <button
            type="button"
            onClick={closeModal}
            className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
          >
            閾値を保存する
          </button>
        </>
      }
    >
      <div className="space-y-3 py-1">
        <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 px-2">
          <div className="col-span-3">レベル</div>
          <div className="col-span-4">最小点 (min)</div>
          <div className="col-span-1 text-center">〜</div>
          <div className="col-span-4">最大点 (max)</div>
        </div>

        {modal.thresholds.map((th, idx) => {
          const minId = `${baseId}-min-${th.level}`;
          const maxId = `${baseId}-max-${th.level}`;

          return (
            <div key={th.level} className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/70 p-2 rounded-lg">
              <div className="col-span-3 flex items-center gap-1">
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                  {th.level}
                </span>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Lv.{th.level}</span>
              </div>
              <div className="col-span-4">
                <label htmlFor={minId} className="sr-only">
                  Lv.{th.level} 最小点 (min)
                </label>
                <input
                  id={minId}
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
                <label htmlFor={maxId} className="sr-only">
                  Lv.{th.level} 最大点 (max)
                </label>
                <input
                  id={maxId}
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
          );
        })}
      </div>
    </Modal>
  );
}
