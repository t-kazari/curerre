import { request } from "./client";

export type MasterOptionCategoryKey = "project_phase" | "industry" | "project_role";

export interface MasterOptionItem {
  id: number;
  category_key: MasterOptionCategoryKey | string;
  group_name?: string | null;
  label: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AdminDepartmentItem {
  id: number;
  name: string;
  sort_order: number;
  is_active: boolean;
  user_count: number;
  created_at: string;
  updated_at: string;
}

export interface DepartmentCreateInput {
  name: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface DepartmentUpdateInput {
  name?: string;
  sort_order?: number;
  is_active?: boolean;
  sync_users?: boolean;
}

export interface AdminCertificationItem {
  id: number;
  name: string;
  issuer?: string | null;
  holder_count: number;
}

export interface CertificationCreateInput {
  name: string;
  issuer?: string | null;
}

export interface CertificationUpdateInput {
  name?: string;
  issuer?: string | null;
}

export interface AdminTrackCourseItem {
  course_id: number;
  title: string;
  sort_order: number;
  is_published: boolean;
}

export interface AdminLearningTrackItem {
  id: number;
  title: string;
  description?: string | null;
  icon_name: string;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  sort_order: number;
  is_published: boolean;
  courses: AdminTrackCourseItem[];
}

export interface LearningTrackCreateInput {
  title: string;
  description?: string | null;
  icon_name?: string;
  target_job_type_id?: number | null;
  sort_order?: number;
  is_published?: boolean;
}

export interface LearningTrackUpdateInput {
  title?: string;
  description?: string | null;
  icon_name?: string;
  target_job_type_id?: number | null;
  sort_order?: number;
  is_published?: boolean;
}

export interface AdminStudyGroupItem {
  id: number;
  name: string;
  description: string;
  category_id?: number | null;
  category_name?: string | null;
  leader_id: number;
  leader_name: string;
  icon_name: string;
  is_active: boolean;
  member_count: number;
  event_count: number;
  created_at: string;
}

export interface AdminStudyGroupUpdateInput {
  name?: string;
  description?: string;
  category_id?: number | null;
  icon_name?: string;
  is_active?: boolean;
}

export interface MasterOptionCreateInput {
  category_key: MasterOptionCategoryKey | string;
  group_name?: string | null;
  label: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface MasterOptionUpdateInput {
  group_name?: string | null;
  label?: string;
  sort_order?: number;
  is_active?: boolean;
}

// ==========================================================
// 1. 認証済み全ロール参照 API
// ==========================================================

export async function fetchMasterOptions(
  categoryKey?: MasterOptionCategoryKey | string,
  includeInactive = false
): Promise<MasterOptionItem[]> {
  const params = new URLSearchParams();
  if (categoryKey) params.set("category_key", categoryKey);
  if (includeInactive) params.set("include_inactive", "true");
  const qs = params.toString();
  return request<MasterOptionItem[]>(`/api/masters/options${qs ? `?${qs}` : ""}`);
}

// ==========================================================
// 2. 部署マスタ CRUD (/api/admin/masters/departments)
// ==========================================================

export async function fetchAdminDepartments(): Promise<AdminDepartmentItem[]> {
  return request<AdminDepartmentItem[]>("/api/admin/masters/departments");
}

export async function createAdminDepartment(
  payload: DepartmentCreateInput
): Promise<AdminDepartmentItem> {
  return request<AdminDepartmentItem>("/api/admin/masters/departments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminDepartment(
  deptId: number,
  payload: DepartmentUpdateInput
): Promise<AdminDepartmentItem> {
  return request<AdminDepartmentItem>(`/api/admin/masters/departments/${deptId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminDepartment(
  deptId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/masters/departments/${deptId}`, {
    method: "DELETE",
  });
}

// ==========================================================
// 3. 保有資格マスタ CRUD (/api/admin/masters/certifications)
// ==========================================================

export async function fetchAdminCertifications(): Promise<AdminCertificationItem[]> {
  return request<AdminCertificationItem[]>("/api/admin/masters/certifications");
}

export async function createAdminCertification(
  payload: CertificationCreateInput
): Promise<AdminCertificationItem> {
  return request<AdminCertificationItem>("/api/admin/masters/certifications", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminCertification(
  certId: number,
  payload: CertificationUpdateInput
): Promise<AdminCertificationItem> {
  return request<AdminCertificationItem>(`/api/admin/masters/certifications/${certId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminCertification(
  certId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/masters/certifications/${certId}`, {
    method: "DELETE",
  });
}

// ==========================================================
// 4. ラーニングトラックマスタ CRUD (/api/admin/masters/tracks)
// ==========================================================

export async function fetchAdminTracks(): Promise<AdminLearningTrackItem[]> {
  return request<AdminLearningTrackItem[]>("/api/admin/masters/tracks");
}

export async function createAdminTrack(
  payload: LearningTrackCreateInput
): Promise<AdminLearningTrackItem> {
  return request<AdminLearningTrackItem>("/api/admin/masters/tracks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminTrack(
  trackId: number,
  payload: LearningTrackUpdateInput
): Promise<AdminLearningTrackItem> {
  return request<AdminLearningTrackItem>(`/api/admin/masters/tracks/${trackId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminTrack(
  trackId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/masters/tracks/${trackId}`, {
    method: "DELETE",
  });
}

export async function updateAdminTrackCourses(
  trackId: number,
  courseIds: number[]
): Promise<AdminLearningTrackItem> {
  return request<AdminLearningTrackItem>(`/api/admin/masters/tracks/${trackId}/courses`, {
    method: "PUT",
    body: JSON.stringify({ course_ids: courseIds }),
  });
}

// ==========================================================
// 5. 勉強会グループ管理 CRUD (/api/admin/masters/study-groups)
// ==========================================================

export async function fetchAdminStudyGroups(): Promise<AdminStudyGroupItem[]> {
  return request<AdminStudyGroupItem[]>("/api/admin/masters/study-groups");
}

export async function updateAdminStudyGroup(
  groupId: number,
  payload: AdminStudyGroupUpdateInput
): Promise<AdminStudyGroupItem> {
  return request<AdminStudyGroupItem>(`/api/admin/masters/study-groups/${groupId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminStudyGroup(
  groupId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/masters/study-groups/${groupId}`, {
    method: "DELETE",
  });
}

// ==========================================================
// 6. 汎用選択肢マスタ CRUD (/api/admin/masters/options)
// ==========================================================

export async function fetchAdminMasterOptions(
  categoryKey?: MasterOptionCategoryKey | string
): Promise<MasterOptionItem[]> {
  const params = new URLSearchParams();
  if (categoryKey) params.set("category_key", categoryKey);
  const qs = params.toString();
  return request<MasterOptionItem[]>(`/api/admin/masters/options${qs ? `?${qs}` : ""}`);
}

export async function createAdminMasterOption(
  payload: MasterOptionCreateInput
): Promise<MasterOptionItem> {
  return request<MasterOptionItem>("/api/admin/masters/options", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminMasterOption(
  optionId: number,
  payload: MasterOptionUpdateInput
): Promise<MasterOptionItem> {
  return request<MasterOptionItem>(`/api/admin/masters/options/${optionId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminMasterOption(
  optionId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/masters/options/${optionId}`, {
    method: "DELETE",
  });
}
