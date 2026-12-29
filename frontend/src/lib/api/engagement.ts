import { request } from "./client";
import type { AuthUser } from "./auth";
import type { OnboardingStatus } from "./types/common";

export interface OnboardingSkillInput {
  skill_id: number;
  checked_item_ids: number[];
}

export interface OnboardingCertificationInput {
  certification_id: number;
  acquired_date?: string | null;
}

export interface OnboardingSubmitPayload {
  action: "save_progress" | "complete" | "skip";
  target_job_type_id?: number | null;
  target_career_notes?: string | null;
  is_mentor?: boolean;
  teams_id?: string | null;
  skills?: OnboardingSkillInput[];
  certifications?: OnboardingCertificationInput[];
}

export async function submitOnboardingApi(
  payload: OnboardingSubmitPayload,
  viewerId?: number
): Promise<AuthUser> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<AuthUser>(`/api/users/me/onboarding${query}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface CourseBrief {
  id: number;
  title: string;
  skill_id?: number | null;
  skill_name?: string | null;
  difficulty_level: string;
  estimated_minutes: number;
  user_status: "not_started" | "in_progress" | "completed";
}

export interface NextActionOnboardingInfo {
  status: OnboardingStatus;
  has_target_job_type: boolean;
  checked_skills_count: number;
}

export interface NextActionInProgressCourse {
  course_id: number;
  title: string;
  skill_id?: number | null;
  skill_name?: string | null;
  difficulty_level: string;
  estimated_minutes: number;
  progress_percentage: number;
  completed_lessons_count: number;
  total_lessons_count: number;
  next_lesson_id?: number | null;
  next_lesson_title?: string | null;
}

export interface NextActionUpcomingEvent {
  id: number;
  title: string;
  event_type: string;
  start_time: string;
  end_time: string;
  location_type: string;
  skill_id?: number | null;
  skill_name?: string | null;
  is_participating: boolean;
  participant_count: number;
  capacity?: number | null;
}

export interface NextActionSkillGap {
  skill_id: number;
  skill_name: string;
  current_level: number;
  target_level: number;
  gap: number;
  related_courses: CourseBrief[];
}

export interface NextActionRoleSummary {
  role: string;
  subordinates_count: number;
  incomplete_onboarding_subordinates_count: number;
  draft_courses_count: number;
  pending_drafts_count?: number;
  pending_endorsements_count?: number;
  overloaded_members_count?: number;
  releasing_soon_count?: number;
  unassigned_supervisor_users_count?: number;
}

export interface NextActionsResponse {
  onboarding: NextActionOnboardingInfo;
  in_progress_courses: NextActionInProgressCourse[];
  recommended_courses: CourseBrief[];
  upcoming_events: NextActionUpcomingEvent[];
  skill_gaps: NextActionSkillGap[];
  skill_course_map: Record<string, CourseBrief[]>;
  role_summary: NextActionRoleSummary;
}

export async function fetchNextActionsApi(viewerId?: number): Promise<NextActionsResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<NextActionsResponse>(`/api/users/me/next-actions${query}`);
}

export interface NotificationItem {
  id: number;
  user_id: number;
  sender_id?: number | null;
  sender_name?: string | null;
  notification_type: "article_like" | "mentor_gratitude" | "badge_earned" | "course_published" | string;
  title: string;
  message: string;
  link_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  unread_count: number;
}

export async function fetchNotifications(viewerId?: number): Promise<NotificationListResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<NotificationListResponse>(`/api/notifications${query}`);
}

export async function markNotificationAsRead(
  notificationId: number,
  viewerId?: number
): Promise<{ success: boolean; message: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ success: boolean; message: string }>(`/api/notifications/${notificationId}/read${query}`, {
    method: "POST",
  });
}

export async function markAllNotificationsAsRead(
  viewerId?: number
): Promise<{ success: boolean; message: string; read_count: number }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ success: boolean; message: string; read_count: number }>(`/api/notifications/read-all${query}`, {
    method: "POST",
  });
}

export interface BookmarkItem {
  id: number;
  target_type: "article" | "snippet";
  target_id: number;
  title: string;
  description?: string | null;
  author_name: string;
  skill_name?: string | null;
  detail_url: string;
  extra_info?: string | null;
  created_at: string;
}

export interface BookmarkListResponse {
  bookmarks: BookmarkItem[];
  total_count: number;
}

export interface BookmarkToggleResult {
  target_type: string;
  target_id: number;
  has_bookmarked: boolean;
}

export async function fetchBookmarks(
  viewerId?: number,
  targetType?: "article" | "snippet"
): Promise<BookmarkListResponse> {
  const queryParts: string[] = [];
  if (viewerId) queryParts.push(`viewer_id=${viewerId}`);
  if (targetType) queryParts.push(`target_type=${targetType}`);
  const q = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return request<BookmarkListResponse>(`/api/bookmarks${q}`);
}

export async function toggleBookmark(
  targetType: "article" | "snippet",
  targetId: number,
  viewerId?: number
): Promise<BookmarkToggleResult> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<BookmarkToggleResult>(`/api/bookmarks/toggle${query}`, {
    method: "POST",
    body: JSON.stringify({
      target_type: targetType,
      target_id: targetId,
    }),
  });
}
