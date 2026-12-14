"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  AccountItem,
  MyProjectsResponse,
  ProjectAssignmentItem,
  ProjectDashboardResponse,
  ProjectItem,
  Skill,
  SupervisorSimple,
  deleteAccountApi,
  deleteProjectApi,
  deleteProjectAssignmentApi,
  fetchAccountsApi,
  fetchMyProjectsApi,
  fetchProjectDashboardApi,
  fetchSkillCategories,
  fetchUsers,
  importAssignmentToCareerSheetApi,
  updateMyAssignmentNoteApi,
} from "@/lib/api";
import {
  ASSIGNMENT_STATUS_META,
  AVAILABILITY_META,
  CONTRACT_TYPE_META,
  IMPORTANCE_META,
  PROJECT_PHASES,
  PROJECT_STATUS_META,
  WORK_STYLE_META,
  formatManYen,
  formatYen,
} from "@/components/projects/projectConstants";
import AccountFormModal from "@/components/projects/AccountFormModal";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import AssignmentFormModal from "@/components/projects/AssignmentFormModal";
import {
  Briefcase,
  Building2,
  Plus,
  Search,
  Users,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Trash2,
  UserPlus,
  MapPin,
  Calendar,
  FileText,
  ChevronDown,
  ChevronUp,
  Save,
  ArrowLeft,
  Sparkles,
  JapaneseYen,
  ShieldAlert,
  ExternalLink,
  FolderPlus,
} from "lucide-react";

type ManagerTabKey = "accounts" | "projects" | "members" | "releasing";

export default function ProjectsPage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, isLoading: isAuthLoading } = useCurrentUser();

  const isManagerRole =
    currentUser?.role === "admin" ||
    currentUser?.role === "manager" ||
    currentUser?.role === "sales";

  const [dashboard, setDashboard] = useState<ProjectDashboardResponse | null>(null);
  const [allAccounts, setAllAccounts] = useState<AccountItem[]>([]);
  const [myProjects, setMyProjects] = useState<MyProjectsResponse | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [users, setUsers] = useState<SupervisorSimple[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 管理画面タブ & フィルタ
  const [activeTab, setActiveTab] = useState<ManagerTabKey>("accounts");
  const [keyword, setKeyword] = useState("");
  const [filterAccountImportance, setFilterAccountImportance] = useState("");
  const [filterAccountId, setFilterAccountId] = useState<string>("");
  const [filterImportance, setFilterImportance] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterContractType, setFilterContractType] = useState("");
  const [filterSkillId, setFilterSkillId] = useState<string>("");
  const [memberFilterAvail, setMemberFilterAvail] = useState<string>("");
  const [expandedAccounts, setExpandedAccounts] = useState<Record<number, boolean>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<number, boolean>>({});

  // モーダル制御
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [defaultAccountIdForProject, setDefaultAccountIdForProject] = useState<number | null>(null);
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [assignmentProject, setAssignmentProject] = useState<ProjectItem | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<ProjectAssignmentItem | null>(null);

  // 一般社員の業務メモ・フェーズ編集用ステート
  const [editingSelfId, setEditingSelfId] = useState<number | null>(null);
  const [selfMemo, setSelfMemo] = useState("");
  const [selfPhases, setSelfPhases] = useState<string[]>([]);
  const [savingSelf, setSavingSelf] = useState(false);
  const [importingId, setImportingId] = useState<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthLoading, isAuthenticated, router]);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      if (isManagerRole) {
        const isProjectsTab = activeTab === "projects";
        const [dashRes, accountsRes, catsRes, usersRes] = await Promise.all([
          fetchProjectDashboardApi(
            {
              keyword: keyword.trim() || undefined,
              account_importance: filterAccountImportance || undefined,
              account_id: isProjectsTab && filterAccountId ? Number(filterAccountId) : undefined,
              importance: isProjectsTab ? filterImportance || undefined : undefined,
              status: isProjectsTab ? filterStatus || undefined : undefined,
              contract_type: isProjectsTab ? filterContractType || undefined : undefined,
              skill_id: isProjectsTab && filterSkillId ? Number(filterSkillId) : undefined,
            },
            currentUser.id
          ),
          fetchAccountsApi(currentUser.id),
          fetchSkillCategories(),
          fetchUsers(),
        ]);
        setDashboard(dashRes);
        setAllAccounts(accountsRes);
        setSkills(catsRes.flatMap((c) => c.skills || []));
        setUsers(usersRes);
        setExpandedAccounts((prev) => {
          const next = { ...prev };
          for (const acc of dashRes.accounts || []) {
            if (next[acc.id] === undefined) {
              next[acc.id] = acc.active_project_count > 0 || acc.project_count > 0;
            }
          }
          return next;
        });
        // デフォルトで稼働中案件を展開状態に初期化（未設定のもののみ）
        setExpandedProjects((prev) => {
          const next = { ...prev };
          for (const p of dashRes.projects) {
            if (next[p.id] === undefined) {
              next[p.id] = p.status === "active";
            }
          }
          return next;
        });
      } else {
        const myRes = await fetchMyProjectsApi(currentUser.id);
        setMyProjects(myRes);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "プロジェクト情報の取得に失敗しました。");
    } finally {
      setLoading(false);
    }
  }, [
    currentUser,
    isManagerRole,
    activeTab,
    keyword,
    filterAccountImportance,
    filterAccountId,
    filterImportance,
    filterStatus,
    filterContractType,
    filterSkillId,
  ]);

  useEffect(() => {
    if (isAuthenticated && currentUser) {
      loadData();
    }
  }, [isAuthenticated, currentUser, loadData]);

  const filteredMemberUtilizations = useMemo(() => {
    const list = dashboard?.member_utilizations || [];
    if (!memberFilterAvail) return list;
    if (memberFilterAvail === "releasing_soon") {
      return list.filter((m) => m.is_releasing_soon);
    }
    return list.filter((m) => m.availability_status === memberFilterAvail);
  }, [dashboard, memberFilterAvail]);

  const handleDeleteAccount = async (acc: AccountItem) => {
    if (!currentUser) return;
    if (acc.project_count > 0) {
      alert(
        `アカウント「${acc.name}」には配下に ${acc.project_count} 件の案件が紐づいているため削除できません。先に配下の案件を削除または別アカウントへ移動してください。`
      );
      return;
    }
    if (!confirm(`アカウント「${acc.name}」を削除しますか？`)) {
      return;
    }
    try {
      await deleteAccountApi(acc.id, currentUser.id);
      showToast(`アカウント「${acc.name}」を削除しました`);
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "アカウントの削除に失敗しました。");
    }
  };

  const openNewProjectModal = (defaultAccId?: number) => {
    setEditingProject(null);
    setDefaultAccountIdForProject(defaultAccId ?? null);
    setProjectModalOpen(true);
  };

  const handleDeleteProject = async (proj: ProjectItem) => {
    if (!currentUser) return;
    if (
      !confirm(
        `現場・案件「${proj.name}」と紐づくアサイン情報をすべて削除しますか？\n※すでに業務経歴書へ取り込み済みの履歴は維持されます。`
      )
    ) {
      return;
    }
    try {
      await deleteProjectApi(proj.id, currentUser.id);
      showToast(`案件「${proj.name}」を削除しました`);
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "削除に失敗しました。");
    }
  };

  const handleDeleteAssignment = async (assign: ProjectAssignmentItem) => {
    if (!currentUser) return;
    if (!confirm(`${assign.user_name} さんの「${assign.project_name}」アサインを解除しますか？`)) {
      return;
    }
    try {
      await deleteProjectAssignmentApi(assign.id, currentUser.id);
      showToast(`${assign.user_name} さんのアサインを削除しました`);
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "アサイン削除に失敗しました。");
    }
  };

  const startEditSelf = (a: ProjectAssignmentItem) => {
    setEditingSelfId(a.id);
    setSelfMemo(a.work_memo || "");
    setSelfPhases(a.phases || []);
  };

  const handleSaveSelfNote = async (assignmentId: number) => {
    if (!currentUser) return;
    setSavingSelf(true);
    try {
      await updateMyAssignmentNoteApi(
        assignmentId,
        { work_memo: selfMemo, phases: selfPhases },
        currentUser.id
      );
      setEditingSelfId(null);
      showToast("業務メモ・担当フェーズを保存しました");
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "保存に失敗しました。");
    } finally {
      setSavingSelf(false);
    }
  };

  const handleImportToCareer = async (assign: ProjectAssignmentItem) => {
    if (!currentUser) return;
    setImportingId(assign.id);
    try {
      await importAssignmentToCareerSheetApi(currentUser.id, assign.id, currentUser.id);
      showToast(`「${assign.project_name}」を業務経歴書へ取り込みました（顧客実名は除外済み）`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "業務経歴書への取り込みに失敗しました。");
    } finally {
      setImportingId(null);
    }
  };

  const renderProjectCard = (proj: ProjectItem, showAccountBadge: boolean) => {
    const imp = IMPORTANCE_META[proj.importance] || IMPORTANCE_META.B;
    const accImp = IMPORTANCE_META[proj.account_importance] || IMPORTANCE_META.B;
    const st = PROJECT_STATUS_META[proj.status] || PROJECT_STATUS_META.active;
    const ct = CONTRACT_TYPE_META[proj.contract_type] || CONTRACT_TYPE_META.other;
    const ws = WORK_STYLE_META[proj.work_style] || { label: proj.work_style };
    const isExpanded = Boolean(expandedProjects[proj.id]);

    return (
      <div
        key={proj.id}
        className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
      >
        {/* 案件ヘッダ */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {showAccountBadge && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${accImp.badgeClass}`}
                  >
                    <Building2 className="w-3 h-3" />
                    <span>
                      アカウント: {proj.account_name} (重要度{proj.account_importance})
                    </span>
                    {proj.account_is_inhouse && <span className="ml-0.5">[自社]</span>}
                  </span>
                )}
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${imp.badgeClass}`}
                >
                  案件重要度 {proj.importance}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}
                >
                  {st.label}
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {ct.label}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <MapPin className="w-3 h-3" />
                  {ws.label}
                </span>
                {proj.releasing_soon_count > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                    <AlertTriangle className="w-3 h-3" />
                    終了間近 {proj.releasing_soon_count}名
                  </span>
                )}
              </div>

              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                {proj.name}
              </h3>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {proj.industry && <span>業種: {proj.industry}</span>}
                {proj.location && <span>場所: {proj.location}</span>}
                {(proj.start_date || proj.end_date) && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {proj.start_date || "未定"} 〜 {proj.end_date || "継続"}
                  </span>
                )}
              </div>
            </div>

            {/* 操作ボタン */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAssignmentProject(proj);
                  setEditingAssignment(null);
                  setAssignmentModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>メンバー追加</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingProject(proj);
                  setDefaultAccountIdForProject(proj.account_id);
                  setProjectModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>編集</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteProject(proj)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                title="案件削除"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setExpandedProjects((prev) => ({ ...prev, [proj.id]: !isExpanded }))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {proj.active_member_count}名 ({proj.total_allocation_fte}人月)
                </span>
                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* 使用技術タグ & 金額サマリ */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {proj.skills.map((s) => (
                <span
                  key={`sk-${s.skill_id}`}
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                >
                  {s.skill_name}
                </span>
              ))}
              {proj.custom_technologies.map((ctName) => (
                <span
                  key={`ct-${ctName}`}
                  className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                >
                  {ctName}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              {proj.contract_amount !== null && proj.contract_amount !== undefined && (
                <span className="inline-flex items-center gap-1">
                  <JapaneseYen className="w-3.5 h-3.5 text-emerald-500" />
                  受注/予算: <strong>{formatManYen(proj.contract_amount)}</strong>
                </span>
              )}
              {proj.monthly_revenue_estimate > 0 && (
                <span>
                  月間請求見込: <strong>{formatYen(proj.monthly_revenue_estimate)}</strong>
                </span>
              )}
              {proj.gross_margin_pct !== null && proj.gross_margin_pct !== undefined && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  粗利率 {proj.gross_margin_pct}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 展開エリア：概要・社内メモ・参画メンバー一覧 */}
        {isExpanded && (
          <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 sm:p-5 space-y-4">
            {(proj.description || proj.environment || proj.internal_notes || proj.sales_owner_name || proj.manager_name) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  {proj.description && (
                    <p className="text-slate-700 dark:text-slate-300">{proj.description}</p>
                  )}
                  {proj.environment && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <strong>環境:</strong> {proj.environment}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                    {proj.sales_owner_name && <span>営業担当: {proj.sales_owner_name}</span>}
                    {proj.manager_name && <span>PM/責任者: {proj.manager_name}</span>}
                  </div>
                </div>

                {proj.internal_notes && (
                  <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                    <strong className="block mb-0.5">🔒 営業・管理職限定メモ</strong>
                    {proj.internal_notes}
                  </div>
                )}
              </div>
            )}

            {/* 参画メンバーテーブル */}
            {proj.assignments.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                まだメンバーがアサインされていません。「メンバー追加」から割り当てられます。
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3.5 py-2.5">メンバー</th>
                      <th className="px-3 py-2.5">状態</th>
                      <th className="px-3 py-2.5">稼働率</th>
                      <th className="px-3 py-2.5">役割 / フェーズ</th>
                      <th className="px-3 py-2.5">参画期間</th>
                      <th className="px-3 py-2.5">単価 / 原価 (100%換算)</th>
                      <th className="px-3 py-2.5 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {proj.assignments.map((a) => {
                      const ast = ASSIGNMENT_STATUS_META[a.status] || ASSIGNMENT_STATUS_META.active;
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                          <td className="px-3.5 py-2.5">
                            <Link
                              href={`/career/${a.user_id}`}
                              className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400"
                            >
                              {a.user_name}
                            </Link>
                            <div className="text-[11px] text-slate-400">{a.user_department || a.user_role}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ast.badgeClass}`}>
                              {ast.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-extrabold text-slate-800 dark:text-slate-200">
                            {a.allocation_percentage}%
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              {a.role_name || "-"}
                            </div>
                            {a.phases.length > 0 && (
                              <div className="text-[10px] text-slate-400">
                                {a.phases.join("・")}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <div>
                              {a.start_date} 〜 {a.end_date || "継続"}
                            </div>
                            {a.is_releasing_soon && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                <AlertTriangle className="w-3 h-3" />
                                残り{a.days_until_release}日
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[11px]">
                            <div>請求: {formatYen(a.billing_unit_price)}</div>
                            <div className="text-slate-400">原価: {formatYen(a.cost_unit_price)}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignmentProject(proj);
                                  setEditingAssignment(a);
                                  setAssignmentModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                                title="アサイン編集"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAssignment(a)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                title="アサイン解除"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (isAuthLoading || (!isAuthenticated && !currentUser)) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-500 dark:text-slate-400">認証状態を確認しています...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* トースト通知 */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 dark:bg-emerald-950 text-white border border-slate-700 dark:border-emerald-700 shadow-xl text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* ヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>マイダッシュボードへ戻る</span>
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2.5 tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Briefcase className="w-5 h-5" />
            </span>
            <span>{isManagerRole ? "アカウント・案件管理" : "マイ参画現場・プロジェクト"}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isManagerRole
              ? "アカウント（顧客・自社区分）配下の案件・参画体制（N:N兼務）・重要度・稼働率・リリース予定・契約金額を一元管理できます。"
              : "現在あなたが参画している現場・プロジェクトの確認、業務メモ更新、業務経歴書への安全なワンクリック転記を行えます。"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/?tab=career"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <FileText className="w-4 h-4 text-indigo-500" />
            <span>業務経歴書を開く</span>
          </Link>

          {isManagerRole && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingAccount(null);
                  setAccountModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer"
              >
                <Building2 className="w-4 h-4" />
                <span>新規アカウント登録</span>
              </button>
              <button
                type="button"
                onClick={() => openNewProjectModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>新規案件登録</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            再読込
          </button>
        </div>
      )}

      {/* =================================================
          パターンA：営業 / 管理職 / 管理者向け 統合管理画面
          ================================================= */}
      {isManagerRole ? (
        <>
          {/* KPIカード */}
          {dashboard && (
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">アカウント数</p>
                <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
                  {dashboard.kpis.account_count}
                  <span className="text-xs font-normal text-slate-400 ml-1">社</span>
                </p>
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                  重要度 S/A: {dashboard.kpis.high_importance_account_count}社
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">稼働中案件</p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                  {dashboard.kpis.active_project_count}
                  <span className="text-xs font-normal text-slate-400 ml-1">件</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">案件重要度 S / A</p>
                <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                  {dashboard.kpis.high_importance_count}
                  <span className="text-xs font-normal text-slate-400 ml-1">件</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">待機 / 空きあり</p>
                <p className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
                  {dashboard.kpis.bench_member_count}
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 ml-1.5">
                    (+{dashboard.kpis.partial_member_count}名空き)
                  </span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">60日以内終了予定</p>
                <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                  {dashboard.kpis.releasing_soon_count}
                  <span className="text-xs font-normal text-slate-400 ml-1">件</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">過負荷 (&gt;100%)</p>
                <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                  {dashboard.kpis.overloaded_member_count}
                  <span className="text-xs font-normal text-slate-400 ml-1">名</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">SES月次 / 請負総額</p>
                <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
                  月 {formatManYen(dashboard.kpis.monthly_ses_revenue_total)}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  受注 {formatManYen(dashboard.kpis.contract_amount_total)}
                </p>
              </div>
            </div>
          )}

          {/* 4タブ切り替え */}
          <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab("accounts")}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === "accounts"
                  ? "border-indigo-600 text-indigo-700 dark:text-indigo-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              アカウント一覧（配下案件ツリー）（{dashboard?.accounts?.length ?? 0}社）
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("projects")}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === "projects"
                  ? "border-indigo-600 text-indigo-700 dark:text-indigo-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              案件一覧（横断）（{dashboard?.projects.length ?? 0}件）
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("members")}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === "members"
                  ? "border-indigo-600 text-indigo-700 dark:text-indigo-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              メンバー稼働状況（{dashboard?.member_utilizations.length ?? 0}名）
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("releasing")}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === "releasing"
                  ? "border-indigo-600 text-indigo-700 dark:text-indigo-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              <span>リリース予定アラート</span>
              {(dashboard?.releasing_soon.length ?? 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  {dashboard?.releasing_soon.length}
                </span>
              )}
            </button>
          </div>

          {/* タブ1：アカウント一覧（配下案件ツリー） */}
          {activeTab === "accounts" && (
            <div className="space-y-4">
              {/* フィルタバー */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="relative sm:col-span-2">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="アカウント名・業種・配下案件名・技術・社員名で検索"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <select
                  value={filterAccountImportance}
                  onChange={(e) => setFilterAccountImportance(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">すべてのアカウント重要度</option>
                  {Object.entries(IMPORTANCE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      アカウント {v.label}
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <div className="py-20 text-center text-xs text-slate-400">アカウント一覧を読み込み中...</div>
              ) : (dashboard?.accounts?.length || 0) === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 space-y-3">
                  <p>条件に一致するアカウントが見つかりませんでした。</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccount(null);
                      setAccountModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>新規アカウントを登録する</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {dashboard?.accounts.map((acc) => {
                    const accImp = IMPORTANCE_META[acc.importance] || IMPORTANCE_META.B;
                    const isExpanded = Boolean(expandedAccounts[acc.id]);
                    const hasSafeUrl =
                      Boolean(acc.website_url) &&
                      (acc.website_url!.startsWith("http://") ||
                        acc.website_url!.startsWith("https://"));

                    return (
                      <div
                        key={acc.id}
                        className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden"
                      >
                        {/* アカウントヘッダ */}
                        <div className="p-5 space-y-3 bg-gradient-to-r from-slate-50/70 via-white to-white dark:from-slate-900/60 dark:via-[#121824] dark:to-[#121824]">
                          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${accImp.badgeClass}`}
                                >
                                  アカウント重要度 {acc.importance}
                                </span>
                                {acc.is_inhouse && (
                                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                                    自社
                                  </span>
                                )}
                                {acc.industry && (
                                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                    {acc.industry}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                                  {acc.name}
                                </h2>
                                {hasSafeUrl && (
                                  <a
                                    href={acc.website_url!}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Web</span>
                                  </a>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span>
                                  主担当営業:{" "}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {acc.sales_owner_name || "未設定"}
                                  </strong>
                                </span>
                                {acc.location && <span>拠点: {acc.location}</span>}
                                <span>
                                  配下案件:{" "}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {acc.project_count}件
                                  </strong>
                                  （稼働中 {acc.active_project_count}件）
                                </span>
                                <span>
                                  稼働メンバー:{" "}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {acc.active_member_count}名
                                  </strong>
                                </span>
                              </div>
                            </div>

                            {/* アカウント操作ボタン */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openNewProjectModal(acc.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs cursor-pointer"
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                                <span>+ 配下に案件を追加</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAccount(acc);
                                  setAccountModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>編集</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAccount(acc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                                title={
                                  acc.project_count > 0
                                    ? "配下案件があるため削除不可"
                                    : "アカウント削除"
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedAccounts((prev) => ({
                                    ...prev,
                                    [acc.id]: !isExpanded,
                                  }))
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                <span>配下案件 ({acc.projects.length})</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* 金額サマリ */}
                          {(acc.monthly_revenue_estimate > 0 || acc.contract_amount_total > 0) && (
                            <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600 dark:text-slate-300 pt-1">
                              {acc.monthly_revenue_estimate > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <JapaneseYen className="w-3.5 h-3.5 text-emerald-500" />
                                  月次SES見込合計:{" "}
                                  <strong className="text-emerald-600 dark:text-emerald-400">
                                    {formatYen(acc.monthly_revenue_estimate)}
                                  </strong>
                                </span>
                              )}
                              {acc.contract_amount_total > 0 && (
                                <span>
                                  受注/予算合計:{" "}
                                  <strong>{formatManYen(acc.contract_amount_total)}</strong>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 展開されたアカウント配下の詳細＆案件ツリー */}
                        {isExpanded && (
                          <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 sm:p-5 space-y-4">
                            {(acc.description || acc.internal_notes) && (
                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                                {acc.description && (
                                  <p className="text-slate-700 dark:text-slate-300 bg-white dark:bg-[#121824] p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                                    {acc.description}
                                  </p>
                                )}
                                {acc.internal_notes && (
                                  <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                                    <strong className="block mb-0.5">🔒 アカウント限定メモ（営業・管理職）</strong>
                                    {acc.internal_notes}
                                  </div>
                                )}
                              </div>
                            )}

                            {acc.projects.length === 0 ? (
                              <div className="p-6 rounded-xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 space-y-2">
                                <p>このアカウント配下に登録されている案件はまだありません。</p>
                                <button
                                  type="button"
                                  onClick={() => openNewProjectModal(acc.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>配下に案件を追加</span>
                                </button>
                              </div>
                            ) : (
                              <div className="pl-2 sm:pl-4 border-l-2 border-indigo-200 dark:border-indigo-900/70 space-y-3">
                                {acc.projects.map((proj) => renderProjectCard(proj, false))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* タブ2：案件一覧（横断） */}
          {activeTab === "projects" && (
            <div className="space-y-4">
              {/* フィルタバー */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 text-xs">
                <div className="relative xl:col-span-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="案件・アカウント・技術・社員"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <select
                  value={filterAccountId}
                  onChange={(e) => setFilterAccountId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">すべてのアカウント</option>
                  {allAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} (重要度{acc.importance})
                    </option>
                  ))}
                </select>
                <select
                  value={filterAccountImportance}
                  onChange={(e) => setFilterAccountImportance(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">アカウント重要度: すべて</option>
                  {Object.entries(IMPORTANCE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      顧客 {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterImportance}
                  onChange={(e) => setFilterImportance(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">案件重要度: すべて</option>
                  {Object.entries(IMPORTANCE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      案件 {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">すべてのステータス</option>
                  {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterContractType}
                  onChange={(e) => setFilterContractType(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">すべての契約形態</option>
                  {Object.entries(CONTRACT_TYPE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterSkillId}
                  onChange={(e) => setFilterSkillId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">すべての使用スキル</option>
                  {skills.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.name}
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <div className="py-20 text-center text-xs text-slate-400">案件一覧を読み込み中...</div>
              ) : (dashboard?.projects.length || 0) === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                  条件に一致する現場・プロジェクトが見つかりませんでした。
                </div>
              ) : (
                <div className="space-y-4">
                  {dashboard?.projects.map((proj) => renderProjectCard(proj, true))}
                </div>
              )}
            </div>
          )}

          {/* タブ2：メンバー稼働・兼務状況 */}
          {activeTab === "members" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: "", label: "全員" },
                  { key: "bench", label: "待機中 (0%)" },
                  { key: "partial", label: "空きあり (1〜99%)" },
                  { key: "full", label: "満稼働 (100%)" },
                  { key: "overloaded", label: "過負荷 (>100%)" },
                  { key: "releasing_soon", label: "60日以内リリース予定" },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setMemberFilterAvail(f.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                      memberFilterAvail === f.key
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white dark:bg-[#121824] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMemberUtilizations.map((m) => {
                  const av = AVAILABILITY_META[m.availability_status] || AVAILABILITY_META.bench;
                  const barPct = Math.min(100, m.total_allocation_pct);
                  return (
                    <div
                      key={m.user_id}
                      className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {m.user_name}
                            </h3>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${av.badgeClass}`}>
                              {av.label}
                            </span>
                            {m.is_releasing_soon && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                                終了間近
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {m.department || "未設定"} / {m.role} / {m.email}
                          </p>
                        </div>
                        <Link
                          href={`/career/${m.user_id}`}
                          className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                        >
                          業務経歴書 →
                        </Link>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-slate-500">合算稼働率（参画 {m.active_project_count}件）</span>
                          <span className={m.total_allocation_pct > 100 ? "text-rose-600 font-bold" : "text-slate-800 dark:text-slate-200"}>
                            {m.total_allocation_pct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              m.total_allocation_pct > 100
                                ? "bg-rose-500"
                                : m.total_allocation_pct === 100
                                ? "bg-emerald-500"
                                : m.total_allocation_pct > 0
                                ? "bg-amber-500"
                                : "bg-slate-300"
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>

                      {m.active_assignments.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">現在稼働中のアサインはありません。</p>
                      ) : (
                        <div className="space-y-1.5">
                          {m.active_assignments.map((a) => {
                            const imp = a.project_importance
                              ? IMPORTANCE_META[a.project_importance] || IMPORTANCE_META.B
                              : null;
                            const accountLabel = a.account_name || a.project_client_name;
                            return (
                              <div
                                key={a.id}
                                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    {imp && (
                                      <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${imp.badgeClass}`}>
                                        {a.project_importance}
                                      </span>
                                    )}
                                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                      {a.project_name}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {accountLabel ? `${accountLabel} / ` : ""}
                                    {a.role_name || "担当"} / {a.start_date} 〜 {a.end_date || "継続"}
                                  </div>
                                </div>
                                <span className="font-extrabold text-indigo-600 dark:text-indigo-400 shrink-0">
                                  {a.allocation_percentage}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* タブ3：リリース予定アラート */}
          {activeTab === "releasing" && (
            <div className="space-y-3">
              {(dashboard?.releasing_soon.length || 0) === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                  60日以内に終了予定のアサインはありません。
                </div>
              ) : (
                dashboard?.releasing_soon.map((a) => (
                  <div
                    key={a.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-amber-200 dark:border-amber-900/60 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>あと {a.days_until_release} 日（{a.end_date} 終了予定）</span>
                        </span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {a.user_name}
                        </span>
                        <span className="text-xs text-slate-500">（稼働 {a.allocation_percentage}%）</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        案件: <strong>{a.project_name}</strong>
                        {a.account_name || a.project_client_name
                          ? ` / アカウント: ${a.account_name || a.project_client_name}`
                          : ""}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {a.skills.map((s) => (
                          <span
                            key={s.skill_id}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            {s.skill_name}
                          </span>
                        ))}
                        {a.custom_technologies.map((t) => (
                          <span
                            key={t}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/career/${a.user_id}`}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                      >
                        経歴書を確認・提案準備
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* モーダル群 */}
          <AccountFormModal
            isOpen={accountModalOpen}
            initialAccount={editingAccount}
            users={users}
            viewerId={currentUser?.id || 0}
            onClose={() => setAccountModalOpen(false)}
            onSaved={async (saved) => {
              await loadData();
              if (saved) {
                setExpandedAccounts((prev) => ({ ...prev, [saved.id]: true }));
              }
            }}
          />
          <ProjectFormModal
            isOpen={projectModalOpen}
            initialProject={editingProject}
            accounts={allAccounts}
            defaultAccountId={defaultAccountIdForProject}
            skills={skills}
            users={users}
            viewerId={currentUser?.id || 0}
            onClose={() => {
              setProjectModalOpen(false);
              setDefaultAccountIdForProject(null);
            }}
            onSaved={loadData}
          />
          <AssignmentFormModal
            isOpen={assignmentModalOpen}
            project={assignmentProject}
            initialAssignment={editingAssignment}
            memberUtilizations={dashboard?.member_utilizations || []}
            viewerId={currentUser?.id || 0}
            onClose={() => setAssignmentModalOpen(false)}
            onSaved={loadData}
          />
        </>
      ) : (
        /* =================================================
           パターンB：一般社員 / 作成者向け マイ参画案件ビュー
           ================================================= */
        <div className="space-y-6">
          {loading ? (
            <div className="py-20 text-center text-xs text-slate-400">参画案件情報を読み込み中...</div>
          ) : (
            <>
              <div className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">現在の合計稼働率</span>
                    {myProjects && (
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                          (AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench).badgeClass
                        }`}
                      >
                        {myProjects.total_allocation_pct}%（
                        {(AVAILABILITY_META[myProjects.availability_status] || AVAILABILITY_META.bench).label}）
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    業務メモや担当フェーズを更新でき、「業務経歴書へ取り込む」ボタンから顧客実名を除いて安全に経歴書へ転記できます。
                  </p>
                </div>
                <div className="text-xs font-semibold text-slate-500">
                  稼働中 {myProjects?.active_assignments.length || 0}件 / 予定 {myProjects?.planned_assignments.length || 0}件 / 終了 {myProjects?.ended_assignments.length || 0}件
                </div>
              </div>

              {[
                { title: "稼働中の現場・プロジェクト", list: myProjects?.active_assignments || [] },
                { title: "参画予定のプロジェクト", list: myProjects?.planned_assignments || [] },
                { title: "参画終了したプロジェクト", list: myProjects?.ended_assignments || [] },
              ].map((section) =>
                section.list.length === 0 ? null : (
                  <div key={section.title} className="space-y-3">
                    <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                      {section.title}（{section.list.length}件）
                    </h2>
                    <div className="space-y-3">
                      {section.list.map((a) => {
                        const ws = WORK_STYLE_META[a.project_work_style] || { label: a.project_work_style };
                        const accountLabel = a.account_name || a.project_client_name;
                        const isSelfEditing = editingSelfId === a.id;

                        return (
                          <div
                            key={a.id}
                            className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                    稼働 {a.allocation_percentage}%
                                  </span>
                                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    {ws.label}
                                  </span>
                                  {a.is_releasing_soon && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                                      <AlertTriangle className="w-3 h-3" />
                                      あと{a.days_until_release}日で終了予定
                                    </span>
                                  )}
                                </div>
                                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                                  {a.project_name}
                                </h3>
                                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                  {accountLabel && <span>顧客・現場: {accountLabel}</span>}
                                  {a.role_name && <span>役割: {a.role_name}</span>}
                                  <span>
                                    期間: {a.start_date} 〜 {a.end_date || "継続"}
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleImportToCareer(a)}
                                  disabled={importingId === a.id}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs disabled:opacity-50 cursor-pointer"
                                  title="顧客実名を除いて業務経歴書へ転記します"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{importingId === a.id ? "取込中..." : "業務経歴書へ取り込む"}</span>
                                </button>
                                {!isSelfEditing && (
                                  <button
                                    type="button"
                                    onClick={() => startEditSelf(a)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>メモ・フェーズ編集</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {a.project_description && (
                              <p className="text-xs text-slate-600 dark:text-slate-300">{a.project_description}</p>
                            )}

                            {/* 使用技術 */}
                            <div className="flex flex-wrap gap-1.5">
                              {a.skills.map((s) => (
                                <span
                                  key={s.skill_id}
                                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                                >
                                  {s.skill_name}
                                </span>
                              ))}
                              {a.custom_technologies.map((ctName) => (
                                <span
                                  key={ctName}
                                  className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                >
                                  {ctName}
                                </span>
                              ))}
                            </div>

                            {/* メモ・フェーズ表示 or インライン編集 */}
                            {isSelfEditing ? (
                              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                                <div>
                                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                    担当フェーズ
                                  </label>
                                  <div className="flex flex-wrap gap-1.5">
                                    {PROJECT_PHASES.map((ph) => {
                                      const active = selfPhases.includes(ph);
                                      return (
                                        <button
                                          key={ph}
                                          type="button"
                                          onClick={() =>
                                            setSelfPhases((prev) =>
                                              prev.includes(ph) ? prev.filter((x) => x !== ph) : [...prev, ph]
                                            )
                                          }
                                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                                            active
                                              ? "bg-indigo-600 text-white border-indigo-600"
                                              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                          }`}
                                        >
                                          {ph}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                <div>
                                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    自分の担当業務メモ
                                  </label>
                                  <textarea
                                    rows={3}
                                    value={selfMemo}
                                    onChange={(e) => setSelfMemo(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                  />
                                </div>

                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingSelfId(null)}
                                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                                  >
                                    キャンセル
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveSelfNote(a.id)}
                                    disabled={savingSelf}
                                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    <span>{savingSelf ? "保存中..." : "保存する"}</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1">
                                <div className="text-[11px] text-slate-500">
                                  <strong>担当フェーズ:</strong>{" "}
                                  {a.phases.length > 0 ? a.phases.join("・") : "未設定"}
                                </div>
                                <div className="text-slate-700 dark:text-slate-300">
                                  <strong>業務メモ:</strong> {a.work_memo || "未記入"}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              )}

              {(myProjects?.active_assignments.length || 0) === 0 &&
                (myProjects?.planned_assignments.length || 0) === 0 &&
                (myProjects?.ended_assignments.length || 0) === 0 && (
                  <div className="p-10 rounded-2xl bg-white dark:bg-[#121824] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                    現在登録されている参画現場・プロジェクトはありません。
                  </div>
                )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
