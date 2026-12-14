"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  searchTalent,
  fetchSkillCategories,
  fetchCertifications,
  sendMentorGratitude,
  UserPublicProfile,
  SkillCategory,
  Certification,
} from "@/lib/api";
import SkillRadarChart from "@/components/SkillRadarChart";
import { useDebounce } from "@/hooks/useDebounce";
import { AVAILABILITY_META } from "@/components/projects/projectConstants";
import {
  Search,
  Filter,
  Sparkles,
  MessageSquare,
  Award,
  Layers,
  Lock,
  Unlock,
  X,
  ChevronRight,
  Heart,
  CheckCircle2,
  FileText,
  Briefcase,
} from "lucide-react";

function TalentSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useCurrentUser();

  const [talents, setTalents] = useState<UserPublicProfile[]>([]);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // 検索条件
  const [keyword, setKeyword] = useState(searchParams.get("q") || "");
  const [selectedSkillId, setSelectedSkillId] = useState<number | "">(
    searchParams.get("skill") ? Number(searchParams.get("skill")) : ""
  );
  const [selectedMinLevel, setSelectedMinLevel] = useState<number | "">(
    searchParams.get("min") ? Number(searchParams.get("min")) : ""
  );
  const [selectedCertId, setSelectedCertId] = useState<number | "">(
    searchParams.get("cert") ? Number(searchParams.get("cert")) : ""
  );
  const [isMentorOnly, setIsMentorOnly] = useState(searchParams.get("mentor") === "true");
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("dept") || "");
  const [selectedAvailability, setSelectedAvailability] = useState(searchParams.get("avail") || "");

  const isManagerRole =
    currentUser?.role === "admin" ||
    currentUser?.role === "manager" ||
    currentUser?.role === "sales";

  // デバウンス適用（300ms）
  const debouncedKeyword = useDebounce(keyword, 300);

  // 詳細モーダル表示中のユーザー
  const [activeUser, setActiveUser] = useState<UserPublicProfile | null>(null);

  // ピアボーナス（感謝バッジ）モーダル
  const [isGratitudeModalOpen, setIsGratitudeModalOpen] = useState(false);
  const [selectedBadgeType, setSelectedBadgeType] = useState("helpful");
  const [gratitudeMessage, setGratitudeMessage] = useState("");
  const [gratitudeSuccess, setGratitudeSuccess] = useState(false);
  const [isSendingGratitude, setIsSendingGratitude] = useState(false);

  const loadFilterMasters = useCallback(async () => {
    try {
      const [cats, certs] = await Promise.all([
        fetchSkillCategories(),
        fetchCertifications(),
      ]);
      setCategories(cats);
      setCertifications(certs);
    } catch (e) {
      console.error("Failed to load filter masters:", e);
    }
  }, []);

  const handleSearch = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const data = await searchTalent(currentUser.id, {
        keyword: debouncedKeyword || undefined,
        skill_id: selectedSkillId ? Number(selectedSkillId) : undefined,
        min_level: selectedMinLevel ? Number(selectedMinLevel) : undefined,
        certification_id: selectedCertId ? Number(selectedCertId) : undefined,
        is_mentor_only: isMentorOnly || undefined,
        department: selectedDepartment || undefined,
        availability: isManagerRole && selectedAvailability ? selectedAvailability : undefined,
      });
      setTalents(data);

      // URLクエリの同期
      const params = new URLSearchParams();
      if (debouncedKeyword) params.set("q", debouncedKeyword);
      if (selectedSkillId) params.set("skill", selectedSkillId.toString());
      if (selectedMinLevel) params.set("min", selectedMinLevel.toString());
      if (selectedCertId) params.set("cert", selectedCertId.toString());
      if (isMentorOnly) params.set("mentor", "true");
      if (selectedDepartment) params.set("dept", selectedDepartment);
      if (isManagerRole && selectedAvailability) params.set("avail", selectedAvailability);
      router.replace(`/talent?${params.toString()}`, { scroll: false });
    } catch (e) {
      console.error("Search failed:", e);
    } finally {
      setIsLoading(false);
    }
  }, [
    currentUser,
    isManagerRole,
    debouncedKeyword,
    selectedSkillId,
    selectedMinLevel,
    selectedCertId,
    isMentorOnly,
    selectedDepartment,
    selectedAvailability,
    router,
  ]);

  useEffect(() => {
    loadFilterMasters();
  }, [loadFilterMasters]);

  useEffect(() => {
    handleSearch();
  }, [handleSearch]);

  const handleSendGratitude = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !activeUser || !gratitudeMessage.trim()) return;
    setIsSendingGratitude(true);
    try {
      await sendMentorGratitude(
        currentUser.id,
        activeUser.id,
        selectedBadgeType,
        gratitudeMessage.trim()
      );
      setGratitudeSuccess(true);
      setTimeout(() => {
        setGratitudeSuccess(false);
        setIsGratitudeModalOpen(false);
        setGratitudeMessage("");
      }, 2000);
    } catch (e: any) {
      alert("送信に失敗しました: " + e.message);
    } finally {
      setIsSendingGratitude(false);
    }
  };

  const allSkills = categories.flatMap((c) => c.skills);

  return (
    <div className="space-y-8">
      {/* ページタイトル */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Search className="w-7 h-7 text-blue-600" />
          <span>社内タレント・スキル検索</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          全社のスキル保持者、保有資格、メンター受付中の社員を横断検索できます。
          （※一般社員同士の閲覧時はプライバシーに配慮し、素点などの機密情報は自動的に非公開となります）
        </p>
      </div>

      {/* 検索・絞り込みフィルターバー */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* キーワード（デバウンス検索） */}
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="社員名、部署、キャリア志向で検索 (自動検索)..."
              className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-900"
            />
          </div>

          {/* 部署 */}
          <div>
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="w-full py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-900"
            >
              <option value="">すべての部署</option>
              <option value="第一システム開発部">第一システム開発部</option>
              <option value="クラウド推進部">クラウド推進部</option>
              <option value="システム開発本部">システム開発本部</option>
              <option value="人事情報システム部">人事情報システム部</option>
            </select>
          </div>

          {/* 資格フィルター */}
          <div>
            <select
              value={selectedCertId}
              onChange={(e) => setSelectedCertId(e.target.value ? Number(e.target.value) : "")}
              className="w-full py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-900"
            >
              <option value="">保有資格で絞り込み（全て）</option>
              {certifications.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* スキルレベル & メンター絞り込み */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> スキル条件:
            </span>
            <select
              value={selectedSkillId}
              onChange={(e) => setSelectedSkillId(e.target.value ? Number(e.target.value) : "")}
              className="py-1.5 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 focus:bg-white dark:focus:bg-slate-900"
            >
              <option value="">スキルを選択</option>
              {allSkills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {selectedSkillId && (
              <select
                value={selectedMinLevel}
                onChange={(e) => setSelectedMinLevel(e.target.value ? Number(e.target.value) : "")}
                className="py-1.5 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 focus:bg-white dark:focus:bg-slate-900 font-medium"
              >
                <option value="">レベル指定なし</option>
                <option value="2">Lv.2 以上</option>
                <option value="3">Lv.3 以上</option>
                <option value="4">Lv.4 以上</option>
                <option value="5">Lv.5 (最高水準)</option>
              </select>
            )}

            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors">
              <input
                type="checkbox"
                checked={isMentorOnly}
                onChange={(e) => setIsMentorOnly(e.target.checked)}
                className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
              />
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>メンター受付中のみ表示</span>
            </label>

            {isManagerRole && (
              <select
                value={selectedAvailability}
                onChange={(e) => setSelectedAvailability(e.target.value)}
                className="py-1.5 px-2.5 rounded-md border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200 bg-indigo-50/70 dark:bg-indigo-950/50"
              >
                <option value="">稼働状況: すべて</option>
                <option value="available">アサイン可能（待機＋空き）</option>
                <option value="bench">待機中 (0%)</option>
                <option value="partial">空きあり (1〜99%)</option>
                <option value="releasing_soon">60日以内リリース予定</option>
                <option value="full">満稼働 (100%)</option>
                <option value="overloaded">過負荷 (&gt;100%)</option>
              </select>
            )}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            該当件数: <span className="font-bold text-slate-900 dark:text-slate-100">{talents.length}</span> 名
          </div>
        </div>
      </div>

      {/* 社員カードグリッド */}
      {isLoading ? (
        <div className="text-center py-20 text-slate-400">検索中...</div>
      ) : talents.length === 0 ? (
        <div className="text-center py-20 bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400">
          該当する社員は見つかりませんでした。条件を変更してお試しください。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {talents.map((user) => (
            <div
              key={user.id}
              className="bg-white dark:bg-[#121824] rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow p-6 flex flex-col justify-between"
            >
              <div>
                {/* ヘッダー */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-slate-700 to-slate-900 text-white font-bold text-lg flex items-center justify-center">
                      {user.name.slice(0, 1)}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">{user.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{user.department || "未設定"}</p>
                    </div>
                  </div>
                  {user.is_mentor && (
                    <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                      <Sparkles className="w-3 h-3 text-emerald-500" />
                      メンター可
                    </span>
                  )}
                </div>

                {/* キャリア志向・目標 */}
                {user.target_career_notes && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/60 line-clamp-2 mb-3">
                    {user.target_career_notes}
                  </p>
                )}

                {/* 参画状況・稼働率サマリ（営業・管理職・管理者・本人のみ表示） */}
                {user.assignment_summary && (
                  <div className="mb-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        <Briefcase className="w-3 h-3 text-indigo-500" />
                        稼働 {user.assignment_summary.total_allocation_pct}%
                      </span>
                      <div className="flex items-center gap-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${
                            (AVAILABILITY_META[user.assignment_summary.availability_status] ||
                              AVAILABILITY_META.bench).badgeClass
                          }`}
                        >
                          {(AVAILABILITY_META[user.assignment_summary.availability_status] ||
                            AVAILABILITY_META.bench).label}
                        </span>
                        {user.assignment_summary.is_releasing_soon && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                            終了間近
                          </span>
                        )}
                      </div>
                    </div>
                    {user.assignment_summary.active_projects.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {user.assignment_summary.active_projects.slice(0, 2).map((ap) => (
                          <span
                            key={ap.assignment_id}
                            className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 truncate max-w-full"
                          >
                            {ap.importance ? `[${ap.importance}] ` : ""}
                            {ap.account_name ? `${ap.account_name} / ` : ""}
                            {ap.project_name} ({ap.allocation_percentage}%)
                          </span>
                        ))}
                        {user.assignment_summary.active_projects.length > 2 && (
                          <span className="text-[10px] text-slate-400">
                            +{user.assignment_summary.active_projects.length - 2}件
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 主要スキルレベル */}
                <div className="space-y-1.5 mb-3">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    主要スキルレベル:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {user.skills.slice(0, 6).map((sk) => (
                      <span
                        key={sk.skill_id}
                        className={`text-xs px-2 py-0.5 rounded-md font-medium flex items-center gap-1 ${
                          sk.level >= 4
                            ? "bg-blue-600 text-white"
                            : sk.level >= 3
                            ? "bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        <span>{sk.skill_name}</span>
                        <span className="opacity-80 text-xs">Lv.{sk.level}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* 資格バッジ */}
                {user.certifications.length > 0 && (
                  <div className="space-y-1.5 mb-3">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Award className="w-3 h-3 text-amber-500" /> 保有資格 ({user.certifications.length}):
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {user.certifications.slice(0, 2).map((c) => (
                        <span
                          key={c.id}
                          className="text-[11px] bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded"
                        >
                          {c.name}
                        </span>
                      ))}
                      {user.certifications.length > 2 && (
                        <span className="text-xs text-slate-400 self-center">
                          +{user.certifications.length - 2}件
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* フッターアクション */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 mt-2 flex-wrap">
                {user.teams_id ? (
                  <a
                    href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(user.teams_id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors border border-transparent dark:border-indigo-800/60"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Teams</span>
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">Teams未登録</span>
                )}

                <div className="flex items-center gap-2">
                  {user.can_view_career_sheet && (
                    <Link
                      href={`/career/${user.id}`}
                      className="text-xs bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>業務経歴書</span>
                    </Link>
                  )}

                  <button
                    onClick={() => setActiveUser(user)}
                    className="text-xs bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white font-medium px-3.5 py-2 rounded-lg flex items-center gap-1 transition-colors shadow-xs cursor-pointer"
                  >
                    <span>詳細・レーダー</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 社員詳細モーダル */}
      {activeUser && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 my-8 space-y-6">
            {/* モーダルヘッダー */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white font-bold text-xl flex items-center justify-center shadow">
                  {activeUser.name.slice(0, 1)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{activeUser.name}</h2>
                    <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded font-medium">
                      {activeUser.department}
                    </span>
                    {activeUser.is_mentor && (
                      <span className="text-xs bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-full font-bold">
                        メンター受付中
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{activeUser.email}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveUser(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 権限バナー */}
            {activeUser.has_full_access ? (
              <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-300">
                <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">【フルアクセス権限】</span>
                  <span>
                    あなたは本人、直属の上司、または管理職・管理者であるため、素点およびチェック項目の詳細を閲覧可能です。
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-300">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">【一般社員向け公開プロフィール】</span>
                  <span>
                    一般社員同士の閲覧のため、素点（点数）やチェック項目の生データはプライバシー保護のため非公開です。
                  </span>
                </div>
              </div>
            )}

            {/* レーダーチャート（新SkillRadarChartを使用） */}
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
              <SkillRadarChart
                userSkills={activeUser.skills}
                categories={categories}
              />
            </div>

            {/* スキル詳細一覧 */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">スキル詳細一覧</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeUser.skills.map((sk) => (
                  <div
                    key={sk.skill_id}
                    className="p-2.5 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">{sk.skill_name}</span>
                      <span className="text-xs text-slate-500 ml-2">({sk.category_name})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/50 dark:border-blue-800/50 px-2 py-0.5 rounded">
                        Lv.{sk.level}
                      </span>
                      {activeUser.has_full_access && sk.total_point !== null && (
                        <span className="font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded font-semibold">
                          {sk.total_point} pt
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 保有資格一覧 */}
            {activeUser.certifications.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>保有資格</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {activeUser.certifications.map((c) => (
                    <span
                      key={c.id}
                      className="text-xs bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300 px-3 py-1 rounded-lg font-medium"
                    >
                      {c.name} {c.acquired_date && `(${c.acquired_date})`}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* フッターアクション: Teams連絡 ＆ 感謝バッジを贈るボタン */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {/* ピアボーナス・感謝バッジボタン */}
                {currentUser && currentUser.id !== activeUser.id && (
                  <button
                    onClick={() => setIsGratitudeModalOpen(true)}
                    className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Heart className="w-4 h-4 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400" />
                    <span>感謝バッジを贈る</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {activeUser.can_view_career_sheet && (
                  <Link
                    href={`/career/${activeUser.id}`}
                    onClick={() => setActiveUser(null)}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    <span>業務経歴書を見る・出力</span>
                  </Link>
                )}
                {activeUser.teams_id && (
                  <a
                    href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(activeUser.teams_id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Teamsで連絡する</span>
                  </a>
                )}
                <button
                  onClick={() => setActiveUser(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* メンター感謝バッジ（ピアボーナス）贈呈モーダル */}
      {isGratitudeModalOpen && activeUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#161d2d] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                <span>{activeUser.name} さんに感謝バッジを贈る</span>
              </h3>
              <button onClick={() => setIsGratitudeModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {gratitudeSuccess ? (
              <div className="text-center py-8 space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto animate-bounce" />
                <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">感謝バッジを贈呈しました！</h4>
                <p className="text-xs text-slate-500">{activeUser.name} さんのダッシュボードに反映されました。</p>
              </div>
            ) : (
              <form onSubmit={handleSendGratitude} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">バッジの種類を選択</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "helpful", title: "的確な助言", desc: "疑問がスッキリ解決した" },
                      { id: "expert", title: "エキスパート", desc: "高い技術知見を学べた" },
                      { id: "kind", title: "親身なサポート", desc: "丁寧に寄り添ってくれた" },
                      { id: "inspiring", title: "刺激・モチベーション", desc: "学習のやる気が湧いた" },
                    ].map((b) => (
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
                          onChange={(e) => setSelectedBadgeType(e.target.value)}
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
                    onChange={(e) => setGratitudeMessage(e.target.value)}
                    placeholder="例: Docker環境のトラブルシュートに親身に付き合ってくださり、無事解決しました！"
                    className="w-full rounded-lg border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 border focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsGratitudeModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                  >
                    キャンセル
                  </button>
                  <button
                    type="submit"
                    disabled={isSendingGratitude || !gratitudeMessage.trim()}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Heart className="w-3.5 h-3.5 fill-white" />
                    <span>{isSendingGratitude ? "送信中..." : "バッジを贈る"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TalentSearchPage() {
  return (
    <Suspense fallback={<div className="text-center py-20 text-slate-400">検索画面を読み込み中...</div>}>
      <TalentSearchContent />
    </Suspense>
  );
}
