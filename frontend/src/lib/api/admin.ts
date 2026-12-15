import { request, downloadFile } from "./client";

export interface AdminUserItem {
  id: number;
  name: string;
  name_kana?: string | null;
  email: string;
  role: string;
  department?: string | null;
  is_mentor: boolean;
  is_active: boolean;
  deactivated_at?: string | null;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  teams_id?: string | null;
  onboarding_status?: string;
  login_count: number;
  last_login_at?: string | null;
  created_at: string;
  active_pat_count: number;
  active_assignment_count: number;
}

export interface AdminUsersSummary {
  total_count: number;
  active_count: number;
  inactive_count: number;
  role_counts: Record<string, number>;
}

export interface AdminUsersResponse {
  total_count: number;
  active_count: number;
  inactive_count: number;
  role_counts: Record<string, number>;
  users: AdminUserItem[];
}

export interface AdminUserFilterParams {
  keyword?: string;
  role?: string;
  department?: string;
  include_inactive?: boolean;
}

export interface AdminUserCreateInput {
  name: string;
  name_kana?: string | null;
  email: string;
  role: string;
  department?: string | null;
  is_mentor?: boolean;
  target_job_type_id?: number | null;
  teams_id?: string | null;
  initial_password?: string | null;
}

export interface AdminUserCreateResponse {
  user: AdminUserItem;
  generated_password?: string | null;
  message?: string;
}

export interface AdminUserUpdateInput {
  name?: string;
  name_kana?: string | null;
  email?: string;
  role?: string;
  department?: string | null;
  is_mentor?: boolean;
  target_job_type_id?: number | null;
  teams_id?: string | null;
}

export interface AdminUserDeactivateInput {
  end_active_assignments?: boolean;
}

export interface AdminUserDeactivateResponse {
  user: AdminUserItem;
  revoked_token_count: number;
  ended_assignment_count: number;
  message: string;
}

export interface AdminUserResetPasswordInput {
  new_password?: string | null;
}

export interface AdminUserResetPasswordResponse {
  user_id: number;
  generated_password: string;
  message: string;
}

export interface AdminAuditLogItem {
  id: number;
  operator_id?: number | null;
  operator_name?: string | null;
  operator_email?: string | null;
  action: string;
  target_entity: string;
  target_id?: number | null;
  details?: string | null;
  created_at: string;
}

export interface AdminAuditLogFilterParams {
  action?: string;
  target_entity?: string;
  operator_id?: number;
  keyword?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
  offset?: number;
}

export interface AdminAuditLogsResponse {
  logs: AdminAuditLogItem[];
  total_count: number;
  limit: number;
  offset: number;
  available_actions: string[];
  available_entities: string[];
}

function buildAuditLogQueryString(
  filters: AdminAuditLogFilterParams,
  includePagination: boolean
): string {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.target_entity) params.set("target_entity", filters.target_entity);
  if (typeof filters.operator_id === "number") {
    params.set("operator_id", String(filters.operator_id));
  }
  if (filters.keyword?.trim()) params.set("keyword", filters.keyword.trim());
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);
  if (includePagination) {
    if (typeof filters.limit === "number") params.set("limit", String(filters.limit));
    if (typeof filters.offset === "number") params.set("offset", String(filters.offset));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchAdminUsers(
  filters: AdminUserFilterParams = {}
): Promise<AdminUsersResponse> {
  const params = new URLSearchParams();
  if (filters.keyword?.trim()) params.set("keyword", filters.keyword.trim());
  if (filters.role) params.set("role", filters.role);
  if (filters.department) params.set("department", filters.department);
  if (typeof filters.include_inactive === "boolean") {
    params.set("include_inactive", String(filters.include_inactive));
  }
  const qs = params.toString();
  return request<AdminUsersResponse>(`/api/admin/users${qs ? `?${qs}` : ""}`);
}

export async function createAdminUser(
  payload: AdminUserCreateInput
): Promise<AdminUserCreateResponse> {
  return request<AdminUserCreateResponse>("/api/admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUser(
  userId: number,
  payload: AdminUserUpdateInput
): Promise<AdminUserItem> {
  return request<AdminUserItem>(`/api/admin/users/${userId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deactivateAdminUser(
  userId: number,
  payload: AdminUserDeactivateInput = { end_active_assignments: true }
): Promise<AdminUserDeactivateResponse> {
  return request<AdminUserDeactivateResponse>(`/api/admin/users/${userId}/deactivate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function reactivateAdminUser(
  userId: number
): Promise<AdminUserItem> {
  return request<AdminUserItem>(`/api/admin/users/${userId}/reactivate`, {
    method: "POST",
  });
}

export async function resetAdminUserPassword(
  userId: number,
  payload: AdminUserResetPasswordInput = {}
): Promise<AdminUserResetPasswordResponse> {
  return request<AdminUserResetPasswordResponse>(
    `/api/admin/users/${userId}/reset-password`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchAdminAuditLogs(
  filters: AdminAuditLogFilterParams = {}
): Promise<AdminAuditLogsResponse> {
  const qs = buildAuditLogQueryString(filters, true);
  return request<AdminAuditLogsResponse>(`/api/admin/audit-logs${qs}`);
}

export async function downloadAdminAuditLogsCsv(
  filters: Omit<AdminAuditLogFilterParams, "limit" | "offset"> = {}
): Promise<void> {
  const qs = buildAuditLogQueryString(filters, false);
  return downloadFile(`/api/admin/audit-logs/export-csv${qs}`, "currere_audit_logs.csv");
}
