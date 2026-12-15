import { request, downloadFile } from "./client";
import type { UserCertification } from "./skills";

export interface CareerProfileData {
  company_name?: string | null;
  full_name?: string | null;
  full_name_kana?: string | null;
  initial?: string | null;
  employee_code?: string | null;
  gender?: string | null;
  birth_date?: string | null;
  address_prefecture?: string | null;
  address_detail?: string | null;
  nearest_station?: string | null;
  education?: string | null;
  career_start_ym?: string | null;
  self_pr?: string | null;
  updated_at?: string | null;
}

export interface CareerSkillItem {
  id?: number;
  skill_id?: number | null;
  skill_name: string;
  category_name?: string | null;
  experience_years: number;
  note?: string | null;
  is_visible: boolean;
  sort_order: number;
  currere_level?: number | null;
}

export interface CareerProjectItem {
  id?: number;
  sort_order: number;
  start_ym: string;
  end_ym?: string | null;
  industry?: string | null;
  project_title?: string | null;
  project_summary: string;
  environment?: string | null;
  languages_tools?: string | null;
  role_name?: string | null;
  team_size?: string | null;
  phases: string[];
  duration_months?: number | null;
  duration_label?: string;
  source_assignment_id?: number | null;
}

export interface CareerCurrereSkillCandidate {
  skill_id: number;
  skill_name: string;
  category_name: string;
  level: number;
  total_point?: number | null;
}

export interface CareerSheetResponse {
  user_id: number;
  user_name: string;
  user_email: string;
  department?: string | null;
  role: string;
  profile: CareerProfileData;
  career_skills: CareerSkillItem[];
  currere_skills: CareerCurrereSkillCandidate[];
  certifications: UserCertification[];
  projects: CareerProjectItem[];
  age?: number | null;
  total_experience_months?: number | null;
  can_view: boolean;
  can_edit: boolean;
}

export interface CareerSheetUpdatePayload {
  profile: Omit<CareerProfileData, "updated_at">;
  career_skills: Array<{
    skill_id?: number | null;
    skill_name: string;
    category_name?: string | null;
    experience_years: number;
    note?: string | null;
    is_visible: boolean;
    sort_order: number;
  }>;
  projects: Array<{
    sort_order: number;
    start_ym: string;
    end_ym?: string | null;
    industry?: string | null;
    project_title?: string | null;
    project_summary: string;
    environment?: string | null;
    languages_tools?: string | null;
    role_name?: string | null;
    team_size?: string | null;
    phases: string[];
    source_assignment_id?: number | null;
  }>;
}

export type CareerSyncStatus = "new" | "outdated" | "synced";

export interface CareerSyncAssignmentPreview {
  assignment_id: number;
  project_id: number;
  project_name: string;
  assignment_status: string;
  status: CareerSyncStatus;
  existing_history_id: number | null;
  changed_fields: string[];
  proposed: CareerProjectItem;
}

export interface CareerSyncSuggestedSkill {
  skill_id: number;
  skill_name: string;
  category_name: string;
  currere_level: number | null;
  suggested_experience_years: number;
  source_project_names: string[];
}

export interface CareerSyncPreviewResponse {
  user_id: number;
  new_count: number;
  outdated_count: number;
  synced_count: number;
  assignments: CareerSyncAssignmentPreview[];
  suggested_skills: CareerSyncSuggestedSkill[];
}

export interface CareerSyncAssignmentsPayload {
  assignment_ids?: number[] | null;
  sync_skills?: boolean;
}

export interface CareerPrDraftResponse {
  draft_text: string;
}

export async function fetchCareerSheetApi(
  userId: number,
  viewerId?: number
): Promise<CareerSheetResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<CareerSheetResponse>(`/api/users/${userId}/career-sheet${query}`);
}

export async function saveCareerSheetApi(
  userId: number,
  payload: CareerSheetUpdatePayload,
  viewerId?: number
): Promise<CareerSheetResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<CareerSheetResponse>(`/api/users/${userId}/career-sheet${query}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function exportCareerSheetApi(
  userId: number,
  format: "xlsx" | "pdf",
  masked: boolean,
  viewerId?: number
): Promise<void> {
  const params = new URLSearchParams({
    format,
    masked: masked ? "true" : "false",
  });
  if (viewerId) params.set("viewer_id", String(viewerId));
  const fallback = `career_sheet_${userId}.${format}`;
  await downloadFile(`/api/users/${userId}/career-sheet/export?${params.toString()}`, fallback);
}

export async function fetchCareerSyncPreviewApi(
  userId: number,
  viewerId?: number
): Promise<CareerSyncPreviewResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<CareerSyncPreviewResponse>(`/api/users/${userId}/career-sheet/sync-preview${query}`);
}

export async function syncCareerAssignmentsApi(
  userId: number,
  payload: CareerSyncAssignmentsPayload = {},
  viewerId?: number
): Promise<CareerSheetResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<CareerSheetResponse>(`/api/users/${userId}/career-sheet/sync-assignments${query}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function generateCareerPrDraftApi(
  userId: number,
  viewerId?: number
): Promise<CareerPrDraftResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<CareerPrDraftResponse>(`/api/users/${userId}/career-sheet/generate-pr-draft${query}`, {
    method: "POST",
  });
}
