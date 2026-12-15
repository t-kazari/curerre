import { request, getApiBase, downloadFile } from "./client";

export interface SkillItem {
  id: number;
  skill_id: number;
  title: string;
  point: number;
}

export interface SkillThreshold {
  id: number;
  skill_id: number;
  level: number;
  min_point: number;
  max_point: number;
}

export interface Skill {
  id: number;
  name: string;
  description?: string;
  category_id: number;
  items: SkillItem[];
  thresholds: SkillThreshold[];
}

export interface SkillCategory {
  id: number;
  name: string;
  sort_order: number;
  skills: Skill[];
}

export interface JobTypeSkill {
  id: number;
  job_type_id: number;
  skill_id: number;
  target_level: number;
  skill_name?: string;
}

export interface JobType {
  id: number;
  name: string;
  description?: string;
  benchmarks: JobTypeSkill[];
}

export interface Certification {
  id: number;
  name: string;
  issuer?: string;
}

export interface UserCertification {
  id: number;
  certification_id: number;
  name: string;
  issuer?: string;
  acquired_date?: string;
}

export interface UserSkillSummary {
  skill_id: number;
  skill_name: string;
  category_id: number;
  category_name: string;
  level: number;
  total_point?: number | null;
  checked_item_ids?: number[] | null;
}

export async function fetchSkillCategories(): Promise<SkillCategory[]> {
  return request<SkillCategory[]>("/api/skills/categories");
}

export async function fetchJobTypes(): Promise<JobType[]> {
  return request<JobType[]>("/api/job-types");
}

export async function fetchCertifications(): Promise<Certification[]> {
  return request<Certification[]>("/api/certifications");
}

export interface SkillCategoryCreateInput {
  name: string;
  sort_order?: number;
}

export interface SkillCategoryUpdateInput {
  name?: string;
  sort_order?: number;
}

export interface SkillCreateInput {
  category_id: number;
  name: string;
  description?: string;
}

export interface SkillUpdateInput {
  category_id?: number;
  name?: string;
  description?: string;
}

export interface SkillItemCreateInput {
  title: string;
  point: number;
}

export interface SkillItemUpdateInput {
  title?: string;
  point?: number;
}

export interface SkillThresholdUpsertItem {
  level: number;
  min_point: number;
  max_point: number;
}

export interface JobTypeCreateInput {
  name: string;
  description?: string;
}

export interface JobTypeUpdateInput {
  name?: string;
  description?: string;
}

export interface JobTypeBenchmarkInput {
  skill_id: number;
  target_level: number;
}

// 1. スキルカテゴリ CMS

export async function createSkillCategory(
  data: SkillCategoryCreateInput,
  viewerId?: number
): Promise<SkillCategory> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<SkillCategory>(`/api/cms/skill-categories${query}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateSkillCategory(
  id: number,
  data: SkillCategoryUpdateInput,
  viewerId?: number
): Promise<SkillCategory> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<SkillCategory>(`/api/cms/skill-categories/${id}${query}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteSkillCategory(
  id: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/cms/skill-categories/${id}${query}`, {
    method: "DELETE",
  });
}

// 2. スキル CMS

export async function createSkill(
  data: SkillCreateInput,
  viewerId?: number
): Promise<Skill> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<Skill>(`/api/cms/skills${query}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateSkill(
  id: number,
  data: SkillUpdateInput,
  viewerId?: number
): Promise<Skill> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<Skill>(`/api/cms/skills/${id}${query}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteSkill(
  id: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/cms/skills/${id}${query}`, {
    method: "DELETE",
  });
}

// 3. スキル項目 (SkillItem) CMS

export async function createSkillItem(
  skillId: number,
  data: SkillItemCreateInput,
  viewerId?: number
): Promise<SkillItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<SkillItem>(`/api/cms/skills/${skillId}/items${query}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateSkillItem(
  itemId: number,
  data: SkillItemUpdateInput,
  viewerId?: number
): Promise<SkillItem> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<SkillItem>(`/api/cms/skill-items/${itemId}${query}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteSkillItem(
  itemId: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/cms/skill-items/${itemId}${query}`, {
    method: "DELETE",
  });
}

// 4. スキル判定閾値 (SkillThreshold) CMS

export async function upsertSkillThresholds(
  skillId: number,
  thresholds: SkillThresholdUpsertItem[],
  viewerId?: number
): Promise<SkillThreshold[]> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<SkillThreshold[]>(`/api/cms/skills/${skillId}/thresholds${query}`, {
    method: "PUT",
    body: JSON.stringify({ thresholds }),
  });
}

// 5. 職種 (JobType) CMS

export async function createJobType(
  data: JobTypeCreateInput,
  viewerId?: number
): Promise<JobType> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<JobType>(`/api/cms/job-types${query}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateJobType(
  id: number,
  data: JobTypeUpdateInput,
  viewerId?: number
): Promise<JobType> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<JobType>(`/api/cms/job-types/${id}${query}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteJobType(
  id: number,
  viewerId?: number
): Promise<{ message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string }>(`/api/cms/job-types/${id}${query}`, {
    method: "DELETE",
  });
}

// 6. 職種目標ベンチマーク (JobTypeSkill) CMS

export async function upsertJobTypeBenchmarks(
  jobTypeId: number,
  benchmarks: JobTypeBenchmarkInput[],
  viewerId?: number
): Promise<JobTypeSkill[]> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<JobTypeSkill[]>(`/api/cms/job-types/${jobTypeId}/benchmarks${query}`, {
    method: "PUT",
    body: JSON.stringify({ benchmarks }),
  });
}

export interface SkillMatrixSkillHeader {
  id: number;
  name: string;
  category_id: number;
  category_name: string;
}

export interface SkillMatrixCell {
  skill_id: number;
  level: number;
  target_level?: number | null;
  gap?: number | null;
}

export interface SkillMatrixRow {
  user_id: number;
  user_name: string;
  email: string;
  role: string;
  department: string;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  is_mentor: boolean;
  avg_level: number;
  cells: { [skillId: string]: SkillMatrixCell };
}

export interface SkillCategorySummary {
  id: number;
  name: string;
  skill_count: number;
}

export interface JobTypeSimple {
  id: number;
  name: string;
}

export interface SkillMatrixResponse {
  skills: SkillMatrixSkillHeader[];
  categories: SkillCategorySummary[];
  rows: SkillMatrixRow[];
  departments: string[];
  job_types: JobTypeSimple[];
  total_users: number;
}

export interface DepartmentHeatmapCell {
  department: string;
  skill_id: number;
  skill_name: string;
  category_name: string;
  avg_level: number;
  user_count: number;
}

export interface DepartmentHeatmapResponse {
  departments: string[];
  skills: SkillMatrixSkillHeader[];
  cells: DepartmentHeatmapCell[];
}

export async function fetchSkillMatrix(
  viewerId?: number,
  department?: string,
  jobTypeId?: number
): Promise<SkillMatrixResponse> {
  const q: string[] = [];
  if (viewerId) q.push(`viewer_id=${viewerId}`);
  if (department) q.push(`department=${encodeURIComponent(department)}`);
  if (jobTypeId) q.push(`job_type_id=${jobTypeId}`);
  const queryStr = q.length > 0 ? `?${q.join("&")}` : "";
  return request<SkillMatrixResponse>(`/api/matrix/skills${queryStr}`);
}

export async function fetchDepartmentHeatmap(
  viewerId?: number
): Promise<DepartmentHeatmapResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<DepartmentHeatmapResponse>(`/api/matrix/department-heatmap${query}`);
}

export function getSkillMatrixCsvUrl(
  viewerId?: number,
  department?: string,
  jobTypeId?: number
): string {
  const base = getApiBase();
  const q: string[] = [];
  if (viewerId) q.push(`viewer_id=${viewerId}`);
  if (department) q.push(`department=${encodeURIComponent(department)}`);
  if (jobTypeId) q.push(`job_type_id=${jobTypeId}`);
  const queryStr = q.length > 0 ? `?${q.join("&")}` : "";
  return `${base}/api/matrix/export-csv${queryStr}`;
}

export async function downloadSkillMatrixCsv(
  viewerId?: number,
  department?: string,
  jobTypeId?: number
): Promise<void> {
  const q: string[] = [];
  if (viewerId) q.push(`viewer_id=${viewerId}`);
  if (department) q.push(`department=${encodeURIComponent(department)}`);
  if (jobTypeId) q.push(`job_type_id=${jobTypeId}`);
  const queryStr = q.length > 0 ? `?${q.join("&")}` : "";
  await downloadFile(`/api/matrix/export-csv${queryStr}`, "skill_matrix_export.csv");
}
