import { request } from "./client";
import type { CareerProjectItem } from "./career";

export type ProjectImportance = "S" | "A" | "B" | "C";

export type ProjectStatus = "planned" | "active" | "on_hold" | "completed";

export type ContractType = "ses" | "dispatch" | "contract" | "inhouse" | "other";

export type WorkStyle = "onsite" | "remote" | "hybrid" | "inhouse";

export type AssignmentStatus = "planned" | "active" | "ended";

export interface ProjectSkillItem {
  skill_id: number;
  skill_name: string;
  category_name: string;
}

export interface ProjectAssignmentItem {
  id: number;
  project_id: number;
  project_name: string;
  account_id?: number | null;
  account_name?: string | null;
  account_importance?: string | null;
  project_importance?: ProjectImportance | string | null;
  project_status: ProjectStatus | string;
  project_contract_type: ContractType | string;
  project_work_style: WorkStyle | string;
  project_client_name?: string | null;
  user_id: number;
  user_name: string;
  user_department?: string | null;
  user_role: string;
  status: AssignmentStatus | string;
  allocation_percentage: number;
  role_name?: string | null;
  phases: string[];
  start_date: string;
  end_date?: string | null;
  days_until_release?: number | null;
  is_releasing_soon: boolean;
  billing_unit_price?: number | null;
  cost_unit_price?: number | null;
  work_memo?: string | null;
  skills: ProjectSkillItem[];
  custom_technologies: string[];
  environment?: string | null;
  industry?: string | null;
  project_description?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectItem {
  id: number;
  name: string;
  account_id: number;
  account_name: string;
  account_importance: ProjectImportance | string;
  account_industry?: string | null;
  account_is_inhouse: boolean;
  client_name?: string | null;
  industry?: string | null;
  importance: ProjectImportance | string;
  status: ProjectStatus | string;
  contract_type: ContractType | string;
  work_style: WorkStyle | string;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  contract_amount?: number | null;
  sales_owner_id?: number | null;
  sales_owner_name?: string | null;
  manager_id?: number | null;
  manager_name?: string | null;
  skills: ProjectSkillItem[];
  custom_technologies: string[];
  environment?: string | null;
  description?: string | null;
  internal_notes?: string | null;
  assignments: ProjectAssignmentItem[];
  active_member_count: number;
  total_allocation_fte: number;
  releasing_soon_count: number;
  monthly_revenue_estimate: number;
  monthly_cost_estimate: number;
  monthly_gross_profit: number;
  gross_margin_pct?: number | null;
  created_at: string;
  updated_at: string;
}

export interface AccountItem {
  id: number;
  name: string;
  importance: ProjectImportance | string;
  industry?: string | null;
  is_inhouse: boolean;
  sales_owner_id?: number | null;
  sales_owner_name?: string | null;
  location?: string | null;
  website_url?: string | null;
  description?: string | null;
  internal_notes?: string | null;
  projects: ProjectItem[];
  project_count: number;
  active_project_count: number;
  active_member_count: number;
  monthly_revenue_estimate: number;
  contract_amount_total: number;
  created_at: string;
  updated_at: string;
}

export interface AccountPayload {
  name: string;
  importance: string;
  industry?: string | null;
  is_inhouse: boolean;
  sales_owner_id?: number | null;
  location?: string | null;
  website_url?: string | null;
  description?: string | null;
  internal_notes?: string | null;
}

export interface MemberUtilizationSummary {
  user_id: number;
  user_name: string;
  email: string;
  department?: string | null;
  role: string;
  total_allocation_pct: number;
  active_project_count: number;
  planned_project_count: number;
  availability_status: "bench" | "partial" | "full" | "overloaded" | string;
  nearest_release_date?: string | null;
  is_releasing_soon: boolean;
  active_assignments: ProjectAssignmentItem[];
}

export interface ProjectDashboardKpis {
  account_count: number;
  high_importance_account_count: number;
  active_project_count: number;
  high_importance_count: number;
  bench_member_count: number;
  partial_member_count: number;
  overloaded_member_count: number;
  releasing_soon_count: number;
  monthly_ses_revenue_total: number;
  contract_amount_total: number;
}

export interface ProjectDashboardResponse {
  kpis: ProjectDashboardKpis;
  accounts: AccountItem[];
  projects: ProjectItem[];
  member_utilizations: MemberUtilizationSummary[];
  releasing_soon: ProjectAssignmentItem[];
}

export interface MyProjectsResponse {
  total_allocation_pct: number;
  availability_status: "bench" | "partial" | "full" | "overloaded" | string;
  active_assignments: ProjectAssignmentItem[];
  planned_assignments: ProjectAssignmentItem[];
  ended_assignments: ProjectAssignmentItem[];
}

export interface ProjectPayload {
  account_id: number;
  name: string;
  industry?: string | null;
  importance: string;
  status: string;
  contract_type: string;
  work_style: string;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  contract_amount?: number | null;
  sales_owner_id?: number | null;
  manager_id?: number | null;
  skill_ids: number[];
  custom_technologies: string[];
  environment?: string | null;
  description?: string | null;
  internal_notes?: string | null;
}

export interface ProjectAssignmentPayload {
  user_id?: number;
  status: string;
  allocation_percentage: number;
  role_name?: string | null;
  phases: string[];
  start_date: string;
  end_date?: string | null;
  billing_unit_price?: number | null;
  cost_unit_price?: number | null;
  work_memo?: string | null;
}

export async function fetchAccountsApi(viewerId?: number): Promise<AccountItem[]> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<AccountItem[]>(`/api/accounts${query}`);
}

export async function createAccountApi(
  payload: AccountPayload,
  viewerId?: number
): Promise<AccountItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<AccountItem>(`/api/accounts${query}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAccountApi(
  accountId: number,
  payload: Partial<AccountPayload>,
  viewerId?: number
): Promise<AccountItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<AccountItem>(`/api/accounts/${accountId}${query}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAccountApi(
  accountId: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/accounts/${accountId}${query}`, {
    method: "DELETE",
  });
}

export async function fetchProjectDashboardApi(
  filters?: {
    keyword?: string;
    importance?: string;
    account_id?: number;
    account_importance?: string;
    status?: string;
    contract_type?: string;
    skill_id?: number;
  },
  viewerId?: number
): Promise<ProjectDashboardResponse> {
  const params = new URLSearchParams();
  if (viewerId) params.set("viewer_id", String(viewerId));
  if (filters?.keyword) params.set("keyword", filters.keyword);
  if (filters?.importance) params.set("importance", filters.importance);
  if (filters?.account_id) params.set("account_id", String(filters.account_id));
  if (filters?.account_importance) params.set("account_importance", filters.account_importance);
  if (filters?.status) params.set("status", filters.status);
  if (filters?.contract_type) params.set("contract_type", filters.contract_type);
  if (filters?.skill_id) params.set("skill_id", String(filters.skill_id));
  const q = params.toString();
  return request<ProjectDashboardResponse>(q ? `/api/projects?${q}` : `/api/projects`);
}

export async function fetchMyProjectsApi(viewerId?: number): Promise<MyProjectsResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<MyProjectsResponse>(`/api/projects/my${query}`);
}

export async function createProjectApi(
  payload: ProjectPayload,
  viewerId?: number
): Promise<ProjectItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ProjectItem>(`/api/projects${query}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateProjectApi(
  projectId: number,
  payload: Partial<ProjectPayload>,
  viewerId?: number
): Promise<ProjectItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ProjectItem>(`/api/projects/${projectId}${query}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteProjectApi(
  projectId: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/projects/${projectId}${query}`, {
    method: "DELETE",
  });
}

export async function createProjectAssignmentApi(
  projectId: number,
  payload: ProjectAssignmentPayload & { user_id: number },
  viewerId?: number
): Promise<ProjectAssignmentItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ProjectAssignmentItem>(`/api/projects/${projectId}/assignments${query}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateProjectAssignmentApi(
  assignmentId: number,
  payload: ProjectAssignmentPayload,
  viewerId?: number
): Promise<ProjectAssignmentItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ProjectAssignmentItem>(`/api/projects/assignments/${assignmentId}${query}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteProjectAssignmentApi(
  assignmentId: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/projects/assignments/${assignmentId}${query}`, {
    method: "DELETE",
  });
}

export async function updateMyAssignmentNoteApi(
  assignmentId: number,
  payload: { work_memo?: string | null; phases?: string[] },
  viewerId?: number
): Promise<ProjectAssignmentItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ProjectAssignmentItem>(`/api/projects/assignments/${assignmentId}/self-note${query}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function importAssignmentToCareerSheetApi(
  targetUserId: number,
  assignmentId: number,
  viewerId?: number
): Promise<CareerProjectItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<CareerProjectItem>(
    `/api/users/${targetUserId}/career-sheet/import-assignment/${assignmentId}${query}`,
    {
      method: "POST",
    }
  );
}
