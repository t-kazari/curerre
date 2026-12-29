"use client";

import React, { useState, useEffect, useCallback, useMemo, useId } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { LoadingState } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  ROLE_GROUPS,
  isManagerOrAdmin,
  hasAnyRole,
  getRoleMeta,
} from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchAllSupervisorRelations,
  assignSupervisor,
  unassignSupervisor,
  UserPublicProfile,
} from "@/lib/api";
import { Users, UserPlus, Trash2, CheckCircle2, Search, X } from "lucide-react";

export default function SupervisorManagementPage() {
  const { currentUser, allUsers } = useCurrentUser();
  const subordinateSelectId = useId();
  const supervisorSelectId = useId();
  const unassignedCheckboxId = useId();
  const [profiles, setProfiles] = useState<UserPublicProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // フィルター状態
  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);

  // URLパラメータ (?unassigned=1) からの初期値反映（SSRセーフ）
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("unassigned") === "1") {
      void Promise.resolve().then(() => setOnlyUnassigned(true));
    }
  }, []);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const p of profiles) {
      if (p.department && p.department.trim()) {
        set.add(p.department.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ja"));
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (onlyUnassigned && p.supervisors.length > 0) return false;
      if (departmentFilter && (p.department || "") !== departmentFilter) return false;
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchEmail = p.email.toLowerCase().includes(q);
        if (!matchName && !matchEmail) return false;
      }
      return true;
    });
  }, [profiles, searchQuery, departmentFilter, onlyUnassigned]);

  const hasActiveFilter = Boolean(
    searchQuery.trim() || departmentFilter || onlyUnassigned
  );

  const clearFilters = () => {
    setSearchQuery("");
    setDepartmentFilter("");
    setOnlyUnassigned(false);
  };

  // 新規割り当てフォーム状態
  const [selectedSubordinateId, setSelectedSubordinateId] = useState<number | "">("");
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<number | "">("");
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [unassignTarget, setUnassignTarget] = useState<{
    subordinateId: number;
    supervisorId: number;
  } | null>(null);
  const [unassigning, setUnassigning] = useState(false);

  const hasAccess = isManagerOrAdmin(currentUser);

  const loadAllProfiles = useCallback(async () => {
    if (!currentUser || !hasAccess) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      // 1リクエストで全リレーションを一括取得（N+1解消）
      const profs = await fetchAllSupervisorRelations(currentUser.id);
      setProfiles(profs);
    } catch (e) {
      console.error("Failed to load profiles:", e);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, hasAccess]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAllProfiles();
    });
    return () => {
      active = false;
    };
  }, [loadAllProfiles]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedSubordinateId || !selectedSupervisorId) return;

    if (selectedSubordinateId === selectedSupervisorId) {
      setMessage({ text: "自分自身を上司として割り当てることはできません", isError: true });
      return;
    }

    try {
      await assignSupervisor(
        Number(selectedSubordinateId),
        Number(selectedSupervisorId),
        currentUser.id
      );
      setMessage({ text: "上司を設定しました！" });
      setSelectedSubordinateId("");
      setSelectedSupervisorId("");
      await loadAllProfiles();
      setTimeout(() => setMessage(null), 3000);
    } catch (e: unknown) {
      setMessage({ text: "設定に失敗しました: " + getErrorMessage(e), isError: true });
    }
  };

  const handleUnassign = (subordinateId: number, supervisorId: number) => {
    if (!currentUser) return;
    setUnassignTarget({ subordinateId, supervisorId });
  };

  const confirmUnassign = async () => {
    if (!currentUser || !unassignTarget) return;
    setUnassigning(true);
    try {
      await unassignSupervisor(
        unassignTarget.subordinateId,
        unassignTarget.supervisorId,
        currentUser.id
      );
      setMessage({ text: "上司の割り当てを解除しました" });
      setUnassignTarget(null);
      await loadAllProfiles();
      setTimeout(() => setMessage(null), 3000);
    } catch (e: unknown) {
      setMessage({ text: "解除に失敗しました: " + getErrorMessage(e), isError: true });
    } finally {
      setUnassigning(false);
    }
  };

  return (
    <RoleGuard
      allow={ROLE_GROUPS.MANAGERS}
      title="アクセス権限がありません"
      description="上司・部下（組織リレーション）の設定は、システム管理者または管理職ロールのアカウントのみ操作可能です。"
    >
      <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Users className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
          <span>上司・部下（組織リレーション）設定</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          N:N（複数上司・メンター兼務）の階層関係を設定・管理します。上司に設定された社員は、部下の詳細スキルや素点を閲覧できるようになります。
        </p>
      </div>

      {/* メッセージ通知 */}
      {message && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-2 text-sm ${
            message.isError
              ? "bg-red-50 dark:bg-rose-950/50 border-red-200 dark:border-rose-800/70 text-red-800 dark:text-rose-200"
              : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200"
          }`}
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{message.text}</span>
        </div>
      )}

      {/* 新規割り当てフォーム */}
      <div className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-6">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <span>新規の上司割り当て</span>
        </h2>
        <form onSubmit={handleAssign} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label
              htmlFor={subordinateSelectId}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              部下となる社員
            </label>
            <select
              id={subordinateSelectId}
              required
              value={selectedSubordinateId}
              onChange={(e) => setSelectedSubordinateId(e.target.value ? Number(e.target.value) : "")}
              className="w-full rounded-lg border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-slate-100 border focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">-- 社員を選択 --</option>
              {allUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.department || "未設定"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={supervisorSelectId}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              上司・メンターとなる社員
            </label>
            <select
              id={supervisorSelectId}
              required
              value={selectedSupervisorId}
              onChange={(e) => setSelectedSupervisorId(e.target.value ? Number(e.target.value) : "")}
              className="w-full rounded-lg border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-slate-100 border focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">-- 上司を選択 --</option>
              {allUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({hasAnyRole(u.role, ROLE_GROUPS.MANAGERS) ? getRoleMeta(u.role).label : u.department || "一般"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="submit"
              disabled={!selectedSubordinateId || !selectedSupervisorId}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold transition-colors shadow-sm disabled:opacity-50"
            >
              関係を紐付ける
            </button>
          </div>
        </form>
      </div>

      {/* 現在の組織リレーション一覧 */}
      <div className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            全社員の上司・部下設定状況
          </h2>
          {!isLoading && (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredProfiles.length} / {profiles.length} 名を表示
            </span>
          )}
        </div>

        {/* 検索・フィルタバー */}
        <div className="flex flex-col md:flex-row md:items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="氏名・メールアドレスで検索..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="部署フィルタ"
            className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          >
            <option value="">すべての部署</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <label
            htmlFor={unassignedCheckboxId}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none whitespace-nowrap"
          >
            <input
              id={unassignedCheckboxId}
              type="checkbox"
              checked={onlyUnassigned}
              onChange={(e) => setOnlyUnassigned(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
            />
            <span>上司未割当のみ</span>
          </label>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>クリア</span>
            </button>
          )}
        </div>

        {isLoading ? (
          <LoadingState message="組織リレーションを読み込み中..." />
        ) : filteredProfiles.length === 0 ? (
          <div className="text-center py-12 space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              条件に一致する社員が見つかりませんでした
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>フィルタをクリア</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProfiles.map((p) => (
              <div key={p.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="w-64">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">{p.name}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">({p.department || "未設定"})</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">{p.email}</span>
                </div>

                {/* 上司リスト */}
                <div className="flex-1">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">設定中の上司 ({p.supervisors.length}名):</div>
                  {p.supervisors.length === 0 ? (
                    <span className="text-xs text-slate-400 dark:text-slate-500 italic">上司なし（直属リーダー未割当）</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {p.supervisors.map((s) => (
                        <span
                          key={s.id}
                          className="inline-flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/70 text-indigo-900 dark:text-indigo-200 text-xs px-2.5 py-1 rounded-lg"
                        >
                          <span className="font-semibold">{s.name}</span>
                          <span className="text-[10px] text-indigo-600 dark:text-indigo-400">({s.department || "未設定"})</span>
                          <button
                            onClick={() => handleUnassign(p.id, s.id)}
                            className="text-indigo-400 hover:text-red-600 dark:hover:text-rose-400 p-0.5 cursor-pointer transition-colors"
                            title="解除"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={unassignTarget !== null}
        onClose={() => setUnassignTarget(null)}
        onConfirm={confirmUnassign}
        title="上司・部下の割り当て解除"
        description="この上司・部下の割り当てを解除しますか？"
        confirmLabel="解除する"
        variant="danger"
        loading={unassigning}
      />
      </div>
    </RoleGuard>
  );
}
