"use client";

import React, { useState, useEffect, useMemo, useCallback, useId } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ErrorState, LoadingState, Tabs, type TabItem } from "@/components/ui";
import { RoleBadge } from "@/components/ui/RoleBadge";
import {
  useUrlQueryState,
  readUrlQueryParam,
  updateUrlQueryParams,
} from "@/hooks/useUrlQueryState";
import { ROLE_GROUPS, isManagerOrAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchSkillMatrix,
  fetchDepartmentHeatmap,
  downloadSkillMatrixCsv,
  SkillMatrixResponse,
  DepartmentHeatmapResponse,
} from "@/lib/api";
import {
  Grid,
  BarChart3,
  Download,
  Search,
  RefreshCw,
  Info,
  Check,
  FileText,
  Target,
} from "lucide-react";

type MatrixTabKey = "matrix" | "heatmap";

function isValidMatrixTab(value: string): value is MatrixTabKey {
  return value === "matrix" || value === "heatmap";
}

export default function SkillMatrixPage() {
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();
  const gapCheckboxId = useId();

  // 権限チェック: admin または manager
  const isAuthorized = isManagerOrAdmin(currentUser);

  // タブ状態（URLクエリ同期）
  const [activeTab, setActiveTab] = useUrlQueryState<MatrixTabKey>(
    "tab",
    "matrix",
    isValidMatrixTab
  );

  // データ状態
  const [matrixData, setMatrixData] = useState<SkillMatrixResponse | null>(null);
  const [heatmapData, setHeatmapData] = useState<DepartmentHeatmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // フィルター状態（URLクエリパラメータから初期値復元・SSRセーフ）
  const [selectedDepartment, setSelectedDepartment] = useState<string>(
    () => readUrlQueryParam("department") ?? ""
  );
  const [selectedJobTypeId, setSelectedJobTypeId] = useState<string>(
    () => readUrlQueryParam("job_type_id") ?? ""
  );
  const [searchQuery, setSearchQuery] = useState<string>(
    () => readUrlQueryParam("q") ?? ""
  );
  const [showGapMode, setShowGapMode] = useState(false);

  const handleDepartmentChange = useCallback((value: string) => {
    setSelectedDepartment(value);
    updateUrlQueryParams({ department: value || null });
  }, []);

  const handleJobTypeChange = useCallback((value: string) => {
    setSelectedJobTypeId(value);
    updateUrlQueryParams({ job_type_id: value || null });
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    updateUrlQueryParams({ q: value || null });
  }, []);

  // データロード
  const loadData = useCallback(async () => {
    if (!currentUser || !isAuthorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [mat, heat] = await Promise.all([
        fetchSkillMatrix(
          currentUser.id,
          selectedDepartment || undefined,
          selectedJobTypeId ? Number(selectedJobTypeId) : undefined
        ),
        fetchDepartmentHeatmap(currentUser.id),
      ]);
      setMatrixData(mat);
      setHeatmapData(heat);
    } catch (err: unknown) {
      console.error("Failed to fetch matrix data:", err);
      setError(getErrorMessage(err, "スキルマトリクスデータの取得に失敗しました"));
    } finally {
      setLoading(false);
    }
  }, [currentUser, isAuthorized, selectedDepartment, selectedJobTypeId]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [currentUser, loadData]);

  // 検索クエリによる行フィルタリング
  const filteredRows = useMemo(() => {
    if (!matrixData) return [];
    if (!searchQuery.trim()) return matrixData.rows;
    const q = searchQuery.toLowerCase().trim();
    return matrixData.rows.filter(
      (r) =>
        r.user_name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        (r.target_job_type_name && r.target_job_type_name.toLowerCase().includes(q))
    );
  }, [matrixData, searchQuery]);

  // CSVダウンロード処理（Bearer JWT認証付き）
  const [exportingCsv, setExportingCsv] = useState(false);
  const handleExportCsv = async () => {
    if (!currentUser || exportingCsv) return;
    setExportingCsv(true);
    try {
      await downloadSkillMatrixCsv(
        currentUser.id,
        selectedDepartment || undefined,
        selectedJobTypeId ? Number(selectedJobTypeId) : undefined
      );
    } catch (err) {
      console.error("Failed to export CSV:", err);
      showToast(getErrorMessage(err, "CSVエクスポートに失敗しました"), "error");
    } finally {
      setExportingCsv(false);
    }
  };

  // レベルカラー算出
  const getLevelColorClass = (level: number) => {
    switch (level) {
      case 5:
        return "bg-amber-500 text-white font-bold shadow-xs";
      case 4:
        return "bg-purple-600 text-white font-bold";
      case 3:
        return "bg-indigo-600 text-white font-semibold";
      case 2:
        return "bg-sky-500 text-white";
      case 1:
      default:
        return "bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60";
    }
  };

  // ギャップカラー算出 (level - target_level)
  const getGapColorClass = (gap: number | null | undefined) => {
    if (gap === null || gap === undefined) {
      return "bg-slate-50 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-800";
    }
    if (gap > 0) {
      return "bg-emerald-500 dark:bg-emerald-950/70 text-white dark:text-emerald-300 dark:border dark:border-emerald-800/60 font-bold"; // 目標超過
    } else if (gap === 0) {
      return "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800/50"; // ぴったり達成
    } else if (gap === -1) {
      return "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-800/60"; // あと1不足
    } else {
      return "bg-rose-500 dark:bg-rose-950/70 text-white dark:text-rose-300 font-bold dark:border dark:border-rose-800/60"; // 2以上大幅不足
    }
  };

  // 平均値に応じたヒートマップ背景色（部署ヒートマップ用）
  const getHeatmapColor = (avg: number) => {
    if (avg >= 4.0) return "bg-purple-600 dark:bg-purple-950/70 text-white dark:text-purple-300 dark:border dark:border-purple-800/60 font-bold";
    if (avg >= 3.0) return "bg-indigo-500 dark:bg-indigo-950/70 text-white dark:text-indigo-300 dark:border dark:border-indigo-800/60 font-semibold";
    if (avg >= 2.0) return "bg-sky-400 dark:bg-sky-950/70 text-slate-900 dark:text-sky-300 dark:border dark:border-sky-800/60 font-medium";
    if (avg >= 1.5) return "bg-sky-100 dark:bg-slate-800 text-sky-900 dark:text-sky-400 dark:border dark:border-slate-700";
    return "bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 dark:border dark:border-slate-800";
  };

  const tabItems = useMemo<TabItem<MatrixTabKey>[]>(
    () => [
      {
        id: "matrix",
        label: "社員別スキルマトリクス",
        icon: <Grid className="w-4 h-4" />,
        count: matrixData ? matrixData.total_users : undefined,
      },
      {
        id: "heatmap",
        label: "部署別ケイパビリティ・ヒートマップ",
        icon: <BarChart3 className="w-4 h-4" />,
      },
    ],
    [matrixData]
  );

  return (
    <RoleGuard
      allow={ROLE_GROUPS.MANAGERS}
      title="アクセス権限がありません"
      description="全社スキルマトリクスおよびケイパビリティ・ヒートマップは、管理者（admin）または管理職（manager）のみが閲覧可能です。"
    >
      <div className="space-y-6">
      {/* ページヘッダー */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-sm">
              <Grid className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">全社スキルマトリクス & ヒートマップ</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                全社員の保有スキル分布、職種要件とのギャップ、および組織ケイパビリティを一元把握します。
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!currentUser || exportingCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>{exportingCsv ? "出力中..." : "CSVエクスポート"}</span>
          </button>
          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition"
            title="再読み込み"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>更新</span>
          </button>
        </div>
      </div>

      {/* タブ切り替え */}
      <Tabs<MatrixTabKey>
        variant="underline"
        value={activeTab}
        onChange={setActiveTab}
        items={tabItems}
      />

      {loading && !matrixData ? (
        <LoadingState message="全社スキルデータを集計中..." />
      ) : !loading && error && !matrixData ? (
        <ErrorState
          title="スキルマトリクスの読み込みに失敗しました"
          description={error}
          onRetry={() => void loadData()}
        />
      ) : activeTab === "matrix" ? (
        /* ========================================================
           タブ 1: 個人別スキルマトリクス
           ======================================================== */
        <div className="space-y-4">
          {/* コントロール・フィルターバー */}
          <div className="bg-slate-50 dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[300px]">
              {/* 検索入力 */}
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="社員名・部署・職種で検索..."
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* 部署フィルター */}
              <select
                value={selectedDepartment}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">すべての部署</option>
                {matrixData?.departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              {/* 職種フィルター */}
              <select
                value={selectedJobTypeId}
                onChange={(e) => handleJobTypeChange(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">すべての職種</option>
                {matrixData?.job_types.map((jt) => (
                  <option key={jt.id} value={jt.id}>
                    {jt.name}
                  </option>
                ))}
              </select>
            </div>

            {/* ギャップモード切替トグル */}
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 select-none">
              <label
                htmlFor={gapCheckboxId}
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer flex items-center gap-2"
              >
                <input
                  id={gapCheckboxId}
                  type="checkbox"
                  checked={showGapMode}
                  onChange={(e) => setShowGapMode(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                />
                <span>職種目標ギャップ表示</span>
              </label>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 border-l border-slate-200 dark:border-slate-700 pl-2">
                {showGapMode ? "要件との差分を表示中" : "通常レベル表示"}
              </div>
            </div>
          </div>

          {/* 凡例 (Legend) */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300">表示モード:</span>
              <span className="text-slate-500 dark:text-slate-400">
                {showGapMode
                  ? "各社員が目標とする職種ベンチマークとの差分（達成/不足）"
                  : "社員の保有スキルレベル（Lv.1〜5）"}
              </span>
            </div>

            {showGapMode ? (
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-emerald-500 dark:bg-emerald-950/70 dark:border dark:border-emerald-800/60"></span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">+1以上（目標超過）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800/50"></span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">±0（充足達成）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/60"></span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">-1（要強化）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-rose-500 dark:bg-rose-950/70 dark:border dark:border-rose-800/60"></span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">-2以下（大幅不足）</span>
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"></span>
                  <span className="text-slate-600 dark:text-slate-300">Lv.1（初歩）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-sky-500"></span>
                  <span className="text-slate-600 dark:text-slate-300">Lv.2（基礎）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-indigo-600"></span>
                  <span className="text-slate-600 dark:text-slate-300">Lv.3（実務自立）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-purple-600"></span>
                  <span className="text-slate-600 dark:text-slate-300">Lv.4（応用・指導）</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded bg-amber-500"></span>
                  <span className="text-slate-600 dark:text-slate-300">Lv.5（社内専門家）</span>
                </span>
              </div>
            )}
          </div>

          {/* スキルマトリクステーブル */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[700px]">
              <table className="w-full text-left border-collapse text-xs">
                {/* 2段ヘッダー */}
                <thead className="bg-slate-50 dark:bg-[#0e131f] sticky top-0 z-20 shadow-2xs">
                  {/* 上段: カテゴリヘッダー */}
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th
                      rowSpan={2}
                      className="sticky left-0 z-30 bg-slate-100 dark:bg-[#161d2d] p-3 font-bold text-slate-800 dark:text-slate-100 w-[180px] min-w-[180px] max-w-[180px] border-r border-slate-200 dark:border-slate-800 shadow-xs"
                    >
                      社員情報 (氏名 / 部署)
                    </th>
                    <th
                      rowSpan={2}
                      className="sticky left-[180px] z-30 bg-slate-100 dark:bg-[#161d2d] p-3 font-bold text-slate-800 dark:text-slate-100 w-[160px] min-w-[160px] max-w-[160px] border-r border-slate-200 dark:border-slate-800 shadow-xs"
                    >
                      希望職種 / メンター
                    </th>
                    <th
                      rowSpan={2}
                      className="p-3 font-bold text-slate-800 dark:text-slate-100 text-center min-w-[70px] border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e131f]"
                    >
                      平均Lv
                    </th>

                    {/* カテゴリごとのColSpanセル */}
                    {matrixData?.categories.map((cat) => (
                      <th
                        key={cat.id}
                        colSpan={cat.skill_count}
                        className="p-2 text-center font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#161d2d] border-r border-slate-200 dark:border-slate-800 text-[11px]"
                      >
                        {cat.name} ({cat.skill_count})
                      </th>
                    ))}
                  </tr>

                  {/* 下段: スキル名ヘッダー */}
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e131f]">
                    {matrixData?.skills.map((sk) => (
                      <th
                        key={sk.id}
                        className="p-2 text-center font-semibold text-slate-700 dark:text-slate-300 min-w-[85px] max-w-[110px] truncate border-r border-slate-100 dark:border-slate-800"
                        title={`${sk.category_name} - ${sk.name}`}
                      >
                        {sk.name}
                      </th>
                    ))}
                  </tr>
                </thead>

                {/* ボディ */}
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3 + (matrixData?.skills.length || 0)}
                        className="p-12 text-center text-slate-500 dark:text-slate-400"
                      >
                        該当する社員が見つかりませんでした。
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={row.user_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                        {/* 社員情報（固定列 1） */}
                        <td className="sticky left-0 z-10 bg-white dark:bg-[#121824] p-3 w-[180px] min-w-[180px] max-w-[180px] border-r border-slate-200/80 dark:border-slate-800 shadow-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-600 to-blue-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                              {row.user_name.slice(0, 1)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/talent?q=${encodeURIComponent(row.user_name)}`}
                                className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition truncate block"
                                title={`${row.user_name}（タレント検索で開く）`}
                              >
                                {row.user_name}
                              </Link>
                              <div className="flex items-center justify-between gap-1 mt-0.5">
                                <span className="text-[11px] text-slate-400 dark:text-slate-400 block truncate">
                                  {row.department}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <Link
                                    href={`/career/${row.user_id}`}
                                    className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    title="業務経歴書を表示"
                                    aria-label={`${row.user_name}の業務経歴書`}
                                  >
                                    <FileText className="w-3 h-3" />
                                  </Link>
                                  <Link
                                    href={`/growth?userId=${row.user_id}`}
                                    className="text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    title="1on1・目標管理を表示"
                                    aria-label={`${row.user_name}の1on1・目標管理`}
                                  >
                                    <Target className="w-3 h-3" />
                                  </Link>
                                </div>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 希望職種 & メンター（固定列 2） */}
                        <td className="sticky left-[180px] z-10 bg-white dark:bg-[#121824] p-3 w-[160px] min-w-[160px] max-w-[160px] border-r border-slate-200/80 dark:border-slate-800 shadow-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-200 block truncate" title={row.target_job_type_name || "未設定"}>
                            {row.target_job_type_name || "未設定"}
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <RoleBadge
                              role={row.role}
                              short
                              className="text-[10px] px-1.5 py-0"
                            />
                            {row.is_mentor && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800/60">
                                メンター
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 平均レベル */}
                        <td className="p-3 text-center font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/50 dark:border-indigo-800/50 font-mono text-xs">
                            {row.avg_level.toFixed(2)}
                          </span>
                        </td>

                        {/* スキルセル群 */}
                        {matrixData?.skills.map((sk) => {
                          const cell = row.cells[sk.id];
                          const lvl = cell ? cell.level : 1;
                          const tgt = cell ? cell.target_level : null;
                          const gap = cell ? cell.gap : null;

                          return (
                            <td
                              key={sk.id}
                              className="p-1.5 text-center border-r border-slate-100 dark:border-slate-800"
                              title={`${row.user_name} × ${sk.name}
保有Lv: ${lvl}${tgt !== null ? ` / 目標Lv: ${tgt} (差分: ${gap! > 0 ? "+" + gap : gap})` : ""}`}
                            >
                              {showGapMode ? (
                                // 職種ギャップ表示
                                <div
                                  className={`w-full py-1.5 rounded-md text-xs flex items-center justify-center transition ${getGapColorClass(
                                    gap
                                  )}`}
                                >
                                  {gap === null || gap === undefined ? (
                                    <span className="text-[10px] text-slate-400">-</span>
                                  ) : gap > 0 ? (
                                    <span>+{gap}</span>
                                  ) : gap === 0 ? (
                                    <Check className="w-3.5 h-3.5 mx-auto" />
                                  ) : (
                                    <span>{gap}</span>
                                  )}
                                </div>
                              ) : (
                                // 通常レベル表示
                                <div
                                  className={`w-full py-1.5 rounded-md text-xs flex items-center justify-center transition ${getLevelColorClass(
                                    lvl
                                  )}`}
                                >
                                  <span>{lvl}</span>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* ========================================================
           タブ 2: 部署別ケイパビリティ・ヒートマップ
           ======================================================== */
        <div className="space-y-4">
          <div className="bg-slate-50 dark:bg-[#121824] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <Info className="w-4 h-4 text-indigo-500 flex-shrink-0" />
            <span>
              各部署に所属するメンバーの平均保有スキルレベル（1.0〜5.0）をサーモグラフィ形式で可視化しています。
              各組織の強み・育成課題が一目で把握できます。
            </span>
          </div>

          {/* 凡例 */}
          <div className="flex flex-wrap items-center justify-end gap-3 text-xs bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200/80 dark:border-slate-800">
            <span className="font-semibold text-slate-600 dark:text-slate-300">平均レベル基準:</span>
            <span className="flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800"></span>
              <span className="text-slate-600 dark:text-slate-300">1.0〜1.4</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded bg-sky-100 dark:bg-slate-800 text-sky-900 dark:text-sky-400 border border-sky-200 dark:border-slate-700"></span>
              <span className="text-slate-600 dark:text-slate-300">1.5〜1.9</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded bg-sky-400 dark:bg-sky-950/70 dark:border dark:border-sky-800/60"></span>
              <span className="text-slate-600 dark:text-slate-300">2.0〜2.9</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded bg-indigo-500 dark:bg-indigo-950/70 dark:border dark:border-indigo-800/60"></span>
              <span className="text-slate-600 dark:text-slate-300">3.0〜3.9</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded bg-purple-600 dark:bg-purple-950/70 dark:border dark:border-purple-800/60"></span>
              <span className="text-slate-600 dark:text-slate-300">4.0〜5.0</span>
            </span>
          </div>

          {/* ヒートマップテーブル */}
          <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[700px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-[#0e131f] sticky top-0 z-20 shadow-2xs">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="sticky left-0 z-30 bg-slate-100 dark:bg-[#161d2d] p-3 font-bold text-slate-800 dark:text-slate-200 min-w-[200px] border-r border-slate-200 dark:border-slate-800">
                      部署名 (所属人数)
                    </th>
                    {heatmapData?.skills.map((sk) => (
                      <th
                        key={sk.id}
                        className="p-2 text-center font-semibold text-slate-700 dark:text-slate-300 min-w-[85px] max-w-[110px] truncate border-r border-slate-100 dark:border-slate-800"
                        title={`${sk.category_name} - ${sk.name}`}
                      >
                        {sk.name}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {heatmapData?.departments.map((dept) => {
                    const deptCells = heatmapData.cells.filter((c) => c.department === dept);
                    const userCount = deptCells[0]?.user_count || 0;

                    return (
                      <tr key={dept} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
                        <td className="sticky left-0 z-10 bg-white dark:bg-[#121824] p-3 border-r border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span>{dept}</span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-normal">
                              {userCount} 名
                            </span>
                          </div>
                        </td>

                        {heatmapData.skills.map((sk) => {
                          const cell = deptCells.find((c) => c.skill_id === sk.id);
                          const avg = cell ? cell.avg_level : 1.0;

                          return (
                            <td
                              key={sk.id}
                              className="p-1.5 text-center border-r border-slate-100 dark:border-slate-800"
                              title={`${dept} × ${sk.name}
平均: ${avg.toFixed(2)} Lv (所属 ${userCount} 名)`}
                            >
                              <div
                                className={`w-full py-2 rounded-md font-mono text-xs flex items-center justify-center transition shadow-2xs ${getHeatmapColor(
                                  avg
                                )}`}
                              >
                                {avg.toFixed(1)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      </div>
    </RoleGuard>
  );
}
