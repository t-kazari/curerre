"use client";

import React, { useState, useEffect } from "react";
import {
  AccountItem,
  ProjectItem,
  ProjectPayload,
  Skill,
  SupervisorSimple,
  createProjectApi,
  updateProjectApi,
} from "@/lib/api";
import {
  CONTRACT_TYPE_META,
  IMPORTANCE_META,
  PROJECT_STATUS_META,
  WORK_STYLE_META,
} from "./projectConstants";
import { X, Plus, Tag, Layers, AlertCircle, Save } from "lucide-react";

interface ProjectFormModalProps {
  isOpen: boolean;
  initialProject: ProjectItem | null;
  accounts: AccountItem[];
  defaultAccountId?: number | null;
  skills: Skill[];
  users: SupervisorSimple[];
  viewerId: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export default function ProjectFormModal({
  isOpen,
  initialProject,
  accounts,
  defaultAccountId,
  skills,
  users,
  viewerId,
  onClose,
  onSaved,
}: ProjectFormModalProps) {
  const isEdit = Boolean(initialProject);

  const [accountId, setAccountId] = useState<string>("");
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [importance, setImportance] = useState("B");
  const [status, setStatus] = useState("active");
  const [contractType, setContractType] = useState("ses");
  const [workStyle, setWorkStyle] = useState("hybrid");
  const [location, setLocation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [contractAmount, setContractAmount] = useState("");
  const [salesOwnerId, setSalesOwnerId] = useState<string>("");
  const [managerId, setManagerId] = useState<string>("");
  const [selectedSkillIds, setSelectedSkillIds] = useState<number[]>([]);
  const [customTechs, setCustomTechs] = useState<string[]>([]);
  const [techInput, setTechInput] = useState("");
  const [environment, setEnvironment] = useState("");
  const [description, setDescription] = useState("");
  const [internalNotes, setInternalNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setTechInput("");
    if (initialProject) {
      setAccountId(initialProject.account_id ? String(initialProject.account_id) : "");
      setName(initialProject.name || "");
      setIndustry(initialProject.industry || "");
      setImportance(initialProject.importance || "B");
      setStatus(initialProject.status || "active");
      setContractType(initialProject.contract_type || "ses");
      setWorkStyle(initialProject.work_style || "hybrid");
      setLocation(initialProject.location || "");
      setStartDate(initialProject.start_date || "");
      setEndDate(initialProject.end_date || "");
      setContractAmount(
        initialProject.contract_amount !== null && initialProject.contract_amount !== undefined
          ? String(initialProject.contract_amount)
          : ""
      );
      setSalesOwnerId(initialProject.sales_owner_id ? String(initialProject.sales_owner_id) : "");
      setManagerId(initialProject.manager_id ? String(initialProject.manager_id) : "");
      setSelectedSkillIds(initialProject.skills.map((s) => s.skill_id));
      setCustomTechs(initialProject.custom_technologies || []);
      setEnvironment(initialProject.environment || "");
      setDescription(initialProject.description || "");
      setInternalNotes(initialProject.internal_notes || "");
    } else {
      setAccountId(
        defaultAccountId
          ? String(defaultAccountId)
          : accounts.length === 1
          ? String(accounts[0].id)
          : ""
      );
      setName("");
      setIndustry("");
      setImportance("B");
      setStatus("active");
      setContractType("ses");
      setWorkStyle("hybrid");
      setLocation("");
      setStartDate("");
      setEndDate("");
      setContractAmount("");
      setSalesOwnerId("");
      setManagerId("");
      setSelectedSkillIds([]);
      setCustomTechs([]);
      setEnvironment("");
      setDescription("");
      setInternalNotes("");
    }
  }, [isOpen, initialProject, defaultAccountId, accounts]);

  if (!isOpen) return null;

  const toggleSkill = (sid: number) => {
    setSelectedSkillIds((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const handleAddTech = () => {
    const tokens = techInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setCustomTechs((prev) => {
      const next = [...prev];
      for (const t of tokens) {
        if (!next.includes(t)) next.push(t);
      }
      return next;
    });
    setTechInput("");
  };

  const handleRemoveTech = (tech: string) => {
    setCustomTechs((prev) => prev.filter((t) => t !== tech));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId) {
      setError("紐づけるアカウント（顧客・自社区分）を選択してください。");
      return;
    }
    if (!name.trim()) {
      setError("案件・現場名を入力してください。");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError("終了日は開始日以降の日付を指定してください。");
      return;
    }

    const parsedAmount = contractAmount.trim() ? Number(contractAmount.trim()) : null;
    if (parsedAmount !== null && (Number.isNaN(parsedAmount) || parsedAmount < 0)) {
      setError("受注額・予算は0以上の数値で入力してください。");
      return;
    }

    const payload: ProjectPayload = {
      account_id: Number(accountId),
      name: name.trim(),
      industry: industry.trim() || null,
      importance,
      status,
      contract_type: contractType,
      work_style: workStyle,
      location: location.trim() || null,
      start_date: startDate || null,
      end_date: endDate || null,
      contract_amount: parsedAmount,
      sales_owner_id: salesOwnerId ? Number(salesOwnerId) : null,
      manager_id: managerId ? Number(managerId) : null,
      skill_ids: selectedSkillIds,
      custom_technologies: customTechs,
      environment: environment.trim() || null,
      description: description.trim() || null,
      internal_notes: internalNotes.trim() || null,
    };

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit && initialProject) {
        await updateProjectApi(initialProject.id, payload, viewerId);
      } else {
        await createProjectApi(payload, viewerId);
      }
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "現場・案件の保存に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  const priceHint = CONTRACT_TYPE_META[contractType]?.priceHint || "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#121824] rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {isEdit ? "現場・案件情報の編集" : "新規 現場・案件登録"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              重要度（S/A/B/C）・複数技術・契約形態ごとの金額情報を登録できます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 text-xs">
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
                所属アカウント（顧客・自社区分） <span className="text-rose-500">*</span>
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">アカウントを選択してください</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} (重要度{acc.importance})
                    {acc.is_inhouse ? " [自社]" : ""}
                  </option>
                ))}
              </select>
              {accounts.length === 0 && (
                <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                  先に「新規アカウント登録」からアカウントを作成してください。
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                現場・プロジェクト名 <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例: 次世代ECクラウド基盤モダナイゼーション"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                業種（空欄時はアカウント業種を継承）
              </label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="例: 金融・保険 / 流通・EC / 情報通信"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* 案件重要度・ステータス・契約形態・勤務形態 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                案件重要度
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
                ステータス
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                契約形態
              </label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {Object.entries(CONTRACT_TYPE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                勤務形態
              </label>
              <select
                value={workStyle}
                onChange={(e) => setWorkStyle(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {Object.entries(WORK_STYLE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 期間・勤務地・契約金額 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                開始日
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                終了予定日
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                勤務地・稼働場所
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="例: 東京都千代田区 / フルリモート"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* 契約金額・担当者 */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
              💡 {priceHint}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  案件全体の受注額・予算（円・任意）
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={contractAmount}
                  onChange={(e) => setContractAmount(e.target.value)}
                  placeholder="例: 12000000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  営業担当者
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
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  現場責任者 / PM
                </label>
                <select
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">未指定</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.department || u.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 使用技術（Currere スキルマスタ複数選択 ＋ 自由技術タグ複数入力） */}
          <div className="space-y-3">
            <div>
              <label className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                <span>Currere 登録スキルとの紐付け（複数選択可）</span>
              </label>
              <div className="flex flex-wrap gap-1.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 max-h-36 overflow-y-auto">
                {skills.map((sk) => {
                  const active = selectedSkillIds.includes(sk.id);
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => toggleSkill(sk.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                        active
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                          : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                      }`}
                    >
                      {sk.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-500" />
                <span>その他の使用技術・FW・ツール（複数追加可・カンマ区切り対応）</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTech();
                    }
                  }}
                  placeholder="例: Spring Boot, Next.js, Terraform"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleAddTech}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 dark:bg-slate-700 text-white font-bold cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>追加</span>
                </button>
              </div>
              {customTechs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {customTechs.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold"
                    >
                      <span>{t}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTech(t)}
                        className="hover:text-rose-500 cursor-pointer"
                        aria-label={`${t} を削除`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 環境・概要・社内メモ */}
          <div className="space-y-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                機種・OS・クラウド環境・DB
              </label>
              <input
                type="text"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                placeholder="例: AWS (ECS, RDS PostgreSQL) / Linux"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                案件概要・業務内容
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="プロジェクトの目的や業務範囲を記載（参画メンバーへの共有および経歴書取り込み時にも活用）"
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
                placeholder="契約更新見込み、価格交渉メモ、要員増員予定など"
                className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20 text-slate-900 dark:text-slate-100"
              />
            </div>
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
              <span>{submitting ? "保存中..." : isEdit ? "更新する" : "案件を登録する"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
