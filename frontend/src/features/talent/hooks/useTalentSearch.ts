"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { canManageProjects } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  searchTalent,
  fetchSkillCategories,
  fetchCertifications,
  sendMentorGratitude,
  downloadProposalBundleZipApi,
  fetchProjectDashboardApi,
  type ProjectItem,
  UserPublicProfile,
  SkillCategory,
  Certification,
} from "@/lib/api";
import { useDebounce } from "@/hooks/useDebounce";
import { request } from "@/lib/api/client";

export function useTalentSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useCurrentUser();
  const { showToast } = useToast();

  const [talents, setTalents] = useState<UserPublicProfile[]>([]);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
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
  const [isMentorOnly, setIsMentorOnly] = useState(
    searchParams.get("mentor") === "true"
  );
  const [selectedDepartment, setSelectedDepartment] = useState(
    searchParams.get("dept") || ""
  );
  const [selectedAvailability, setSelectedAvailability] = useState(
    searchParams.get("avail") || ""
  );

  const isManagerRole = canManageProjects(currentUser);

  // デバウンス適用（300ms）
  const debouncedKeyword = useDebounce(keyword, 300);

  // 詳細モーダル表示中のユーザー
  const [activeUser, setActiveUser] = useState<UserPublicProfile | null>(null);

  // 営業提案バンドルZIP 選択カート（管理系ロール向け）
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [bundleFormat, setBundleFormat] = useState<"xlsx" | "pdf">("xlsx");
  const [bundleMasked, setBundleMasked] = useState<boolean>(true);
  const [isExportingBundle, setIsExportingBundle] = useState<boolean>(false);
  const [activeProjects, setActiveProjects] = useState<ProjectItem[]>([]);
  const [targetProjectId, setTargetProjectId] = useState<string>("");

  // ピアボーナス（感謝バッジ）モーダル
  const [isGratitudeModalOpen, setIsGratitudeModalOpen] = useState(false);
  const [selectedBadgeType, setSelectedBadgeType] = useState("helpful");
  const [gratitudeMessage, setGratitudeMessage] = useState("");
  const [gratitudeSuccess, setGratitudeSuccess] = useState(false);
  const [isSendingGratitude, setIsSendingGratitude] = useState(false);

  const loadFilterMasters = useCallback(async () => {
    try {
      const [cats, certs, depts] = await Promise.all([
        fetchSkillCategories(),
        fetchCertifications(),
        request<string[]>("/api/users/departments").catch(() => []),
      ]);
      setCategories(cats);
      setCertifications(certs);
      setDepartments(Array.isArray(depts) ? depts : []);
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
        availability:
          isManagerRole && selectedAvailability
            ? selectedAvailability
            : undefined,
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
      if (isManagerRole && selectedAvailability)
        params.set("avail", selectedAvailability);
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
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadFilterMasters();
    });
    return () => {
      active = false;
    };
  }, [loadFilterMasters]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void handleSearch();
    });
    return () => {
      active = false;
    };
  }, [handleSearch]);

  useEffect(() => {
    let cancelled = false;
    if (!isManagerRole || !currentUser) {
      return;
    }
    const loadActiveProjects = async () => {
      try {
        const res = await fetchProjectDashboardApi({ status: "active" }, currentUser.id);
        if (!cancelled) {
          setActiveProjects(Array.isArray(res.projects) ? res.projects : []);
        }
      } catch {
        if (!cancelled) {
          setActiveProjects([]);
        }
      }
    };
    void loadActiveProjects();
    return () => {
      cancelled = true;
    };
  }, [isManagerRole, currentUser]);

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
    } catch (e: unknown) {
      showToast(`送信に失敗しました: ${getErrorMessage(e)}`, "error");
    } finally {
      setIsSendingGratitude(false);
    }
  };

  const toggleSelectUser = useCallback(
    (userId: number) => {
      setSelectedUserIds((prev) => {
        if (prev.includes(userId)) {
          return prev.filter((id) => id !== userId);
        }
        if (prev.length >= 20) {
          showToast("営業提案ZIPは最大20名まで一括出力できます", "error");
          return prev;
        }
        return [...prev, userId];
      });
    },
    [showToast]
  );

  const clearSelectedUsers = useCallback(() => {
    setSelectedUserIds([]);
  }, []);

  const handleExportProposalBundle = useCallback(async () => {
    if (selectedUserIds.length === 0) return;
    setIsExportingBundle(true);
    try {
      const selectedProject = targetProjectId
        ? activeProjects.find((p) => String(p.id) === targetProjectId)
        : undefined;
      await downloadProposalBundleZipApi({
        user_ids: selectedUserIds,
        format: bundleFormat,
        masked: bundleMasked,
        project_id: selectedProject ? selectedProject.id : null,
      });
      const projectSuffix = selectedProject
        ? `（対象案件: ${selectedProject.name}）`
        : "";
      showToast(
        `${selectedUserIds.length}名分の営業提案バンドルZIP（${bundleFormat.toUpperCase()} / ${
          bundleMasked ? "イニシャルマスクON" : "実名表記"
        }）をダウンロードしました${projectSuffix}`,
        "success"
      );
    } catch (e: unknown) {
      showToast(
        `ZIP出力に失敗しました: ${getErrorMessage(e)}`,
        "error"
      );
    } finally {
      setIsExportingBundle(false);
    }
  }, [
    selectedUserIds,
    bundleFormat,
    bundleMasked,
    targetProjectId,
    activeProjects,
    showToast,
  ]);

  const allSkills = useMemo(
    () => categories.flatMap((c) => c.skills),
    [categories]
  );

  return {
    currentUser,
    talents,
    categories,
    certifications,
    departments,
    allSkills,
    isLoading,
    isManagerRole,
    keyword,
    setKeyword,
    selectedSkillId,
    setSelectedSkillId,
    selectedMinLevel,
    setSelectedMinLevel,
    selectedCertId,
    setSelectedCertId,
    isMentorOnly,
    setIsMentorOnly,
    selectedDepartment,
    setSelectedDepartment,
    selectedAvailability,
    setSelectedAvailability,
    activeUser,
    setActiveUser,
    isGratitudeModalOpen,
    setIsGratitudeModalOpen,
    selectedBadgeType,
    setSelectedBadgeType,
    gratitudeMessage,
    setGratitudeMessage,
    gratitudeSuccess,
    isSendingGratitude,
    handleSendGratitude,
    selectedUserIds,
    toggleSelectUser,
    clearSelectedUsers,
    bundleFormat,
    setBundleFormat,
    bundleMasked,
    setBundleMasked,
    isExportingBundle,
    handleExportProposalBundle,
    activeProjects,
    targetProjectId,
    setTargetProjectId,
  };
}
