"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useUrlQueryState } from "@/hooks/useUrlQueryState";
import { canAccessAnalytics } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchAnalyticsDashboard,
  AnalyticsDashboardResponse,
} from "@/lib/api";

export type AnalyticsTabKey = "organization" | "learning" | "knowledge";

function isValidAnalyticsTab(value: string): value is AnalyticsTabKey {
  return value === "organization" || value === "learning" || value === "knowledge";
}

export function useAnalyticsDashboard() {
  const { currentUser } = useCurrentUser();
  const [data, setData] = useState<AnalyticsDashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useUrlQueryState<AnalyticsTabKey>(
    "tab",
    "organization",
    isValidAnalyticsTab
  );

  const hasAccess = canAccessAnalytics(currentUser);

  const loadAnalytics = useCallback(async () => {
    if (!currentUser || !hasAccess) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAnalyticsDashboard(currentUser.id);
      setData(res);
    } catch (e) {
      console.error("Failed to load analytics dashboard:", e);
      setError(getErrorMessage(e, "全社統合アナリティクスデータの取得に失敗しました"));
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, hasAccess]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAnalytics();
    });
    return () => {
      active = false;
    };
  }, [loadAnalytics]);

  return {
    data,
    error,
    isLoading,
    activeTab,
    setActiveTab,
    loadAnalytics,
  };
}
