import { request } from "./client";

export interface GrowthAccessibleMember {
  id: number;
  name: string;
  email: string;
  role: string;
  department?: string | null;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  is_self: boolean;
  relation_label: string;
  pending_endorsements_count?: number;
  goals_in_progress_count?: number;
  latest_condition_score?: number | null;
}

export interface GrowthSkillGapItem {
  skill_id: number;
  skill_name: string;
  current_level: number;
  endorsed_level?: number | null;
  target_level: number;
  gap: number;
}

export interface GrowthRecentSkillHistoryItem {
  id: number;
  skill_id: number;
  skill_name: string;
  previous_level: number;
  new_level: number;
  created_at: string;
}

export interface GrowthActiveProjectBrief {
  assignment_id: number;
  project_id: number;
  project_name: string;
  account_name?: string | null;
  role_name?: string | null;
  allocation_percentage: number;
  end_date?: string | null;
  is_releasing_soon: boolean;
}

export interface GrowthMemberSummary {
  user_id: number;
  user_name: string;
  email: string;
  role: string;
  department?: string | null;
  is_mentor: boolean;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  target_career_notes?: string | null;
  skill_gaps: GrowthSkillGapItem[];
  recent_skill_histories: GrowthRecentSkillHistoryItem[];
  goals_total: number;
  goals_achieved: number;
  goals_in_progress: number;
  avg_goal_progress_pct: number;
  latest_one_on_one_date?: string | null;
  latest_condition_score?: number | null;
  pending_action_items_count: number;
  pending_endorsements_count: number;
  endorsed_skills_count: number;
  active_projects?: GrowthActiveProjectBrief[];
  total_allocation_pct?: number;
  has_releasing_soon_project?: boolean;
}

export type GoalCategory = "skill" | "career" | "project" | "other";

export type GoalStatus = "not_started" | "in_progress" | "achieved" | "paused";

export interface GoalKeyResultItem {
  title: string;
  current: number;
  target: number;
  unit: string;
  done: boolean;
}

export interface UserGoalResponse {
  id: number;
  user_id: number;
  user_name: string;
  period_label: string;
  title: string;
  description?: string | null;
  category: GoalCategory;
  target_skill_id?: number | null;
  target_skill_name?: string | null;
  target_course_id?: number | null;
  target_course_title?: string | null;
  key_results: GoalKeyResultItem[];
  progress_pct: number;
  status: GoalStatus;
  due_date?: string | null;
  created_by_id?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserGoalCreatePayload {
  user_id?: number;
  period_label: string;
  title: string;
  description?: string | null;
  category?: GoalCategory;
  target_skill_id?: number | null;
  target_course_id?: number | null;
  key_results?: GoalKeyResultItem[];
  progress_pct?: number;
  status?: GoalStatus;
  due_date?: string | null;
}

export type UserGoalUpdatePayload = Partial<Omit<UserGoalCreatePayload, "user_id">>;

export interface OneOnOneActionItem {
  title: string;
  owner?: string | null;
  due_date?: string | null;
  done: boolean;
}

export interface OneOnOneLogResponse {
  id: number;
  member_id: number;
  member_name: string;
  supervisor_id?: number | null;
  supervisor_name?: string | null;
  meeting_date: string;
  agenda?: string | null;
  summary: string;
  action_items: OneOnOneActionItem[];
  condition_score?: number | null;
  next_meeting_date?: string | null;
  created_by_id?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OneOnOneCreatePayload {
  member_id?: number;
  supervisor_id?: number | null;
  meeting_date: string;
  agenda?: string | null;
  summary: string;
  action_items?: OneOnOneActionItem[];
  condition_score?: number | null;
  next_meeting_date?: string | null;
}

export type OneOnOneUpdatePayload = Partial<Omit<OneOnOneCreatePayload, "member_id">>;

export type SkillEndorsementStatus = "pending" | "approved" | "rejected";

export type SkillEndorsementScope = "mine" | "reviewable" | "user";

export interface SkillEndorsementResponse {
  id: number;
  user_id: number;
  user_name: string;
  user_department?: string | null;
  skill_id: number;
  skill_name: string;
  category_name?: string | null;
  self_level: number;
  current_endorsed_level?: number | null;
  requested_level: number;
  evidence_note?: string | null;
  evidence_url?: string | null;
  assignment_id?: number | null;
  assignment_project_name?: string | null;
  status: SkillEndorsementStatus;
  reviewer_id?: number | null;
  reviewer_name?: string | null;
  review_comment?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SkillEndorsementCreatePayload {
  skill_id: number;
  requested_level: number;
  evidence_note?: string | null;
  evidence_url?: string | null;
  assignment_id?: number | null;
}

export interface SkillEndorsementReviewPayload {
  decision: "approved" | "rejected";
  review_comment?: string | null;
}

export interface GrowthDeleteResponse {
  message: string;
  id: number;
}

export async function fetchAccessibleGrowthMembersApi(): Promise<GrowthAccessibleMember[]> {
  return request<GrowthAccessibleMember[]>("/api/growth/accessible-members");
}

export async function fetchGrowthMemberSummaryApi(
  userId: number
): Promise<GrowthMemberSummary> {
  return request<GrowthMemberSummary>(`/api/growth/members/${userId}/summary`);
}

export async function fetchGoalsApi(params?: {
  user_id?: number;
  period_label?: string;
  status?: GoalStatus | string;
}): Promise<UserGoalResponse[]> {
  const q = new URLSearchParams();
  if (params?.user_id !== undefined) q.set("user_id", String(params.user_id));
  if (params?.period_label) q.set("period_label", params.period_label);
  if (params?.status) q.set("status", params.status);
  const query = q.toString();
  return request<UserGoalResponse[]>(query ? `/api/growth/goals?${query}` : "/api/growth/goals");
}

export async function createGoalApi(
  payload: UserGoalCreatePayload
): Promise<UserGoalResponse> {
  return request<UserGoalResponse>("/api/growth/goals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateGoalApi(
  goalId: number,
  payload: UserGoalUpdatePayload
): Promise<UserGoalResponse> {
  return request<UserGoalResponse>(`/api/growth/goals/${goalId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteGoalApi(goalId: number): Promise<GrowthDeleteResponse> {
  return request<GrowthDeleteResponse>(`/api/growth/goals/${goalId}`, {
    method: "DELETE",
  });
}

export async function fetchOneOnOneLogsApi(
  userId?: number
): Promise<OneOnOneLogResponse[]> {
  const query = userId !== undefined ? `?user_id=${userId}` : "";
  return request<OneOnOneLogResponse[]>(`/api/growth/one-on-ones${query}`);
}

export async function createOneOnOneLogApi(
  payload: OneOnOneCreatePayload
): Promise<OneOnOneLogResponse> {
  return request<OneOnOneLogResponse>("/api/growth/one-on-ones", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateOneOnOneLogApi(
  logId: number,
  payload: OneOnOneUpdatePayload
): Promise<OneOnOneLogResponse> {
  return request<OneOnOneLogResponse>(`/api/growth/one-on-ones/${logId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteOneOnOneLogApi(
  logId: number
): Promise<GrowthDeleteResponse> {
  return request<GrowthDeleteResponse>(`/api/growth/one-on-ones/${logId}`, {
    method: "DELETE",
  });
}

export async function fetchSkillEndorsementsApi(params?: {
  scope?: SkillEndorsementScope;
  user_id?: number;
  status?: SkillEndorsementStatus | string;
}): Promise<SkillEndorsementResponse[]> {
  const q = new URLSearchParams();
  if (params?.scope) q.set("scope", params.scope);
  if (params?.user_id !== undefined) q.set("user_id", String(params.user_id));
  if (params?.status) q.set("status", params.status);
  const query = q.toString();
  return request<SkillEndorsementResponse[]>(
    query ? `/api/growth/skill-endorsements?${query}` : "/api/growth/skill-endorsements"
  );
}

export async function createSkillEndorsementApi(
  payload: SkillEndorsementCreatePayload
): Promise<SkillEndorsementResponse> {
  return request<SkillEndorsementResponse>("/api/growth/skill-endorsements", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function reviewSkillEndorsementApi(
  requestId: number,
  payload: SkillEndorsementReviewPayload
): Promise<SkillEndorsementResponse> {
  return request<SkillEndorsementResponse>(
    `/api/growth/skill-endorsements/${requestId}/review`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
