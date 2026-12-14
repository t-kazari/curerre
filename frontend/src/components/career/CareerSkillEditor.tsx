"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  CareerCurrereSkillCandidate,
  CareerSkillItem,
  UserCertification,
} from "@/lib/api";
import {
  Layers,
  Sparkles,
  Plus,
  Trash2,
  Award,
  ArrowUpRight,
  Eye,
  EyeOff,
  Download,
} from "lucide-react";

interface CareerSkillEditorProps {
  careerSkills: CareerSkillItem[];
  currereSkills: CareerCurrereSkillCandidate[];
  certifications: UserCertification[];
  isOwnSheet: boolean;
  onChange: (next: CareerSkillItem[]) => void;
}

export default function CareerSkillEditor({
  careerSkills,
  currereSkills,
  certifications,
  isOwnSheet,
  onChange,
}: CareerSkillEditorProps) {
  const [newSkillName, setNewSkillName] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newYears, setNewYears] = useState("1.0");
  const [newNote, setNewNote] = useState("");

  const linkedSkillIds = useMemo(
    () => new Set(careerSkills.map((s) => s.skill_id).filter((id): id is number => id != null)),
    [careerSkills]
  );

  // 未取り込みの Currere 登録スキル（Lv.2以上またはポイント獲得済みを優先）
  const unlinkedCandidates = useMemo(
    () => currereSkills.filter((cs) => !linkedSkillIds.has(cs.skill_id)),
    [currereSkills, linkedSkillIds]
  );

  const handleImportCandidate = (candidate: CareerCurrereSkillCandidate) => {
    const next: CareerSkillItem[] = [
      ...careerSkills,
      {
        skill_id: candidate.skill_id,
        skill_name: candidate.skill_name,
        category_name: candidate.category_name,
        experience_years: candidate.level >= 4 ? 3.0 : candidate.level >= 3 ? 2.0 : 1.0,
        note: "",
        is_visible: true,
        sort_order: careerSkills.length,
        currere_level: candidate.level,
      },
    ];
    onChange(next);
  };

  const handleImportAllActive = () => {
    const targets = unlinkedCandidates.filter(
      (cs) => cs.level >= 2 || (cs.total_point || 0) > 0
    );
    const listToImport = targets.length > 0 ? targets : unlinkedCandidates;
    if (listToImport.length === 0) return;

    const added: CareerSkillItem[] = listToImport.map((c, idx) => ({
      skill_id: c.skill_id,
      skill_name: c.skill_name,
      category_name: c.category_name,
      experience_years: c.level >= 4 ? 3.0 : c.level >= 3 ? 2.0 : 1.0,
      note: "",
      is_visible: true,
      sort_order: careerSkills.length + idx,
      currere_level: c.level,
    }));
    onChange([...careerSkills, ...added]);
  };

  const handleAddCustomSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    const parsedYears = Math.max(0, Number(newYears) || 0);

    const next: CareerSkillItem[] = [
      ...careerSkills,
      {
        skill_id: null,
        skill_name: trimmed,
        category_name: newCategoryName.trim() || "その他・業務スキル",
        experience_years: parsedYears,
        note: newNote.trim() || "",
        is_visible: true,
        sort_order: careerSkills.length,
        currere_level: null,
      },
    ];
    onChange(next);
    setNewSkillName("");
    setNewCategoryName("");
    setNewYears("1.0");
    setNewNote("");
  };

  const handleUpdateSkill = (index: number, patch: Partial<CareerSkillItem>) => {
    const next = careerSkills.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  const handleRemoveSkill = (index: number) => {
    const next = careerSkills
      .filter((_, i) => i !== index)
      .map((item, idx) => ({ ...item, sort_order: idx }));
    onChange(next);
  };

  return (
    <div className="space-y-6">
      {/* スキルセット＆経験年数 */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>スキルセット・経験年数（シート1）</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Currere に登録済みのスキルをワンクリック連携し、経験年数（0.5年刻み）を追記できます。IT以外の業務スキルも自由に追加可能です。
            </p>
          </div>
          {unlinkedCandidates.length > 0 && (
            <button
              type="button"
              onClick={handleImportAllActive}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold transition-colors shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Currere保有スキルを一括取込</span>
            </button>
          )}
        </div>

        {/* Currere登録スキルからのワンクリック連携候補 */}
        {unlinkedCandidates.length > 0 && (
          <div className="p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-800/60 space-y-2">
            <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Currere 登録スキルから追加（クリックで下の表へ取り込み）</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {unlinkedCandidates.map((cand) => (
                <button
                  key={cand.skill_id}
                  type="button"
                  onClick={() => handleImportCandidate(cand)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800/80 hover:border-indigo-400 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                  <span>{cand.skill_name}</span>
                  <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    Lv.{cand.level}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 登録済みスキルセットテーブル */}
        {careerSkills.length === 0 ? (
          <div className="text-center py-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              経歴書に掲載するスキルがまだ登録されていません。上の Currere 登録スキルを取り込むか、下のフォームから追加してください。
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-2">スキル名 / 連携</th>
                  <th className="py-2 px-2 w-36">カテゴリ</th>
                  <th className="py-2 px-2 w-28">経験年数</th>
                  <th className="py-2 px-2">補足・レベル感（任意）</th>
                  <th className="py-2 px-2 w-20 text-center">出力</th>
                  <th className="py-2 px-2 w-12 text-center">削除</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {careerSkills.map((sk, idx) => (
                  <tr
                    key={`${sk.skill_id ?? "custom"}-${idx}`}
                    className={!sk.is_visible ? "opacity-55" : ""}
                  >
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={sk.skill_name}
                          onChange={(e) => handleUpdateSkill(idx, { skill_name: e.target.value })}
                          className="w-full min-w-[120px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                        />
                        {sk.skill_id && sk.currere_level && (
                          <span
                            className="text-[10px] font-mono font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 rounded shrink-0"
                            title="Currere スキル評価と連携中"
                          >
                            Lv.{sk.currere_level}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={sk.category_name || ""}
                        onChange={(e) => handleUpdateSkill(idx, { category_name: e.target.value })}
                        placeholder="カテゴリ"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step={0.5}
                          value={sk.experience_years}
                          onChange={(e) =>
                            handleUpdateSkill(idx, {
                              experience_years: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                        />
                        <span className="text-slate-400">年</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={sk.note || ""}
                        onChange={(e) => handleUpdateSkill(idx, { note: e.target.value })}
                        placeholder="例: 設計・レビュー経験あり"
                        className="w-full min-w-[140px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleUpdateSkill(idx, { is_visible: !sk.is_visible })}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                          sk.is_visible
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
                        }`}
                        title={sk.is_visible ? "帳票に出力する（クリックで非表示）" : "帳票に出力しない（クリックで表示）"}
                      >
                        {sk.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="スキルを削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 自由スキル追加フォーム */}
        <form
          onSubmit={handleAddCustomSkill}
          className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
        >
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
            自由スキルを追加（Currere マスタ外の技術・ツール・営業/業務スキルなど）
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="スキル名（例: SAP / Figma / 法人営業）"
              className="sm:col-span-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="カテゴリ（任意）"
              className="sm:col-span-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
            <div className="sm:col-span-2 flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={newYears}
                onChange={(e) => setNewYears(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <span className="text-xs text-slate-400 shrink-0">年</span>
            </div>
            <button
              type="submit"
              disabled={!newSkillName.trim()}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>スキルを追加</span>
            </button>
          </div>
        </form>
      </div>

      {/* 取得資格（既存 user_certification 自動連携） */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <span>取得資格（自動連携）</span>
            </h3>
            <span className="text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
              資格・実績タブと自動同期中（{certifications.length}件）
            </span>
          </div>
          {isOwnSheet && (
            <Link
              href="/?tab=achievements"
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
            >
              <span>資格を追加・編集する</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {certifications.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500">
            登録済みの資格はありません。資格・実績タブから登録すると、自動的に業務経歴書へ反映されます。
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {certifications.map((cert) => (
              <div
                key={cert.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-xs"
              >
                <span className="font-bold text-slate-900 dark:text-slate-100">{cert.name}</span>
                {cert.acquired_date && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    ({cert.acquired_date})
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
