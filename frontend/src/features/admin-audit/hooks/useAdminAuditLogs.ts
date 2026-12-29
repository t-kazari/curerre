"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrentUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { useDebounce } from "@/hooks/useDebounce";
import { readUrlQueryParam, updateUrlQueryParams } from "@/hooks/useUrlQueryState";
import { isAdmin } from "@/lib/auth/rbac";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchAdminAuditLogs,
  downloadAdminAuditLogsCsv,
  type AdminAuditLogsResponse,
} from "@/lib/api";
import type { AuditLogFilters } from "../types";

const PAGE_SIZE = 50;

const INITIAL_FILTERS: AuditLogFilters = {
  keyword: "",
  action: "",
  targetEntity: "",
  operatorId: "",
  dateFrom: "",
  dateTo: "",
};

export function useAdminAuditLogs() {
  const { currentUser, allUsers } = useCurrentUser();
  const { showToast } = useToast();
  const authorized = isAdmin(currentUser);

  const [filters, setFiltersState] = useState<AuditLogFilters>(() => ({
    ...INITIAL_FILTERS,
    keyword: readUrlQueryParam("keyword") ?? "",
    action: readUrlQueryParam("action") ?? "",
    targetEntity: readUrlQueryParam("target_entity") ?? "",
  }));
  const debouncedKeyword = useDebounce(filters.keyword, 250);
  const [page, setPage] = useState(0);

  const [data, setData] = useState<AdminAuditLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setFilters = useCallback((next: AuditLogFilters) => {
    setFiltersState(next);
    setPage(0);
    updateUrlQueryParams({
      keyword: next.keyword || null,
      action: next.action || null,
      target_entity: next.targetEntity || null,
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFiltersState(INITIAL_FILTERS);
    setPage(0);
    updateUrlQueryParams({
      keyword: null,
      action: null,
      target_entity: null,
    });
  }, []);

  const buildParams = useCallback(
    (includePagination: boolean) => ({
      keyword: debouncedKeyword || undefined,
      action: filters.action || undefined,
      target_entity: filters.targetEntity || undefined,
      operator_id: filters.operatorId ? Number(filters.operatorId) : undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      ...(includePagination ? { limit: PAGE_SIZE, offset: page * PAGE_SIZE } : {}),
    }),
    [
      debouncedKeyword,
      filters.action,
      filters.targetEntity,
      filters.operatorId,
      filters.dateFrom,
      filters.dateTo,
      page,
    ]
  );

  const loadLogs = useCallback(async () => {
    if (!currentUser || !authorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminAuditLogs(buildParams(true));
      setData(res);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "監査ログの読み込みに失敗しました。");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [currentUser, authorized, buildParams, showToast]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !authorized) return;

    fetchAdminAuditLogs(buildParams(true))
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = getErrorMessage(err, "監査ログの読み込みに失敗しました。");
          setError(msg);
          showToast(msg, "error");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, authorized, buildParams, showToast]);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await downloadAdminAuditLogsCsv(buildParams(false));
      showToast("監査ログ CSV をダウンロードしました。", "success");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "CSV エクスポートに失敗しました。"), "error");
    } finally {
      setExportingCsv(false);
    }
  };

  const totalCount = data?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return {
    allUsers,
    filters,
    setFilters,
    resetFilters,
    page,
    setPage,
    pageSize: PAGE_SIZE,
    totalPages,
    data,
    loading,
    exportingCsv,
    error,
    loadLogs,
    handleExportCsv,
  };
}
