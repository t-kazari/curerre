"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { canAccessAnalytics } from "@/lib/auth/rbac";
import {
  fetchAnalyticsDashboard,
  AnalyticsDashboardResponse,
} from "@/lib/api";

export type AnalyticsTabKey = "organization" | "learning" | "knowledge";

export function useAnalyticsDashboard() {
  const { currentUser } = useCurrentUser();
  const [data, setData] = useState<AnalyticsDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AnalyticsTabKey>("organization");

  const hasAccess = canAccessAnalytics(currentUser);

  const loadAnalytics = useCallback(async () => {
    if (!currentUser || !hasAccess) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetchAnalyticsDashboard(currentUser.id);
      setData(res);
    } catch (e) {
      console.error("Failed to load analytics dashboard:", e);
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
    isLoading,
    activeTab,
    setActiveTab,
    loadAnalytics,
  };
}
