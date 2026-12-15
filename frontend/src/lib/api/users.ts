import { request } from "./client";
import type { UserCertification, UserSkillSummary } from "./skills";
import type { OnboardingStatus, SupervisorSimple, UserAssignmentSummary, UserBadge } from "./types/common";

declare module "./skills" {
  interface UserSkillSummary {
    endorsed_level?: number | null;
    endorsed_by_name?: string | null;
    endorsed_at?: string | null;
    endorsement_note?: string | null;
    pending_endorsement_id?: number | null;
  }
}

export type { UserSkillSummary };

export interface MentorGratitude {
  id: number;
  sender_id: number;
  sender_name: string;
  mentor_id: number;
  badge_type: string;
  message: string;
  created_at: string;
}

export interface UserPublicProfile {
  id: number;
  name: string;
  name_kana?: string | null;
  email: string;
  role: string;
  department?: string;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  target_career_notes?: string | null;
  is_mentor: boolean;
  teams_id?: string | null;
  onboarding_status?: OnboardingStatus;
  onboarding_completed_at?: string | null;
  certifications: UserCertification[];
  skills: UserSkillSummary[];
  has_full_access: boolean;
  can_view_career_sheet?: boolean;
  supervisors: SupervisorSimple[];
  subordinates: SupervisorSimple[];
  received_gratitudes: MentorGratitude[];
  earned_badges?: UserBadge[];
  assignment_summary?: UserAssignmentSummary | null;
}

export async function fetchUsers(): Promise<SupervisorSimple[]> {
  return request<SupervisorSimple[]>("/api/users");
}

export async function fetchDepartments(): Promise<string[]> {
  return request<string[]>("/api/users/departments");
}

export async function fetchUserProfile(targetId: number, viewerId: number): Promise<UserPublicProfile> {
  return request<UserPublicProfile>(`/api/users/${targetId}?viewer_id=${viewerId}`);
}

export async function updateUserProfile(
  userId: number,
  viewerId: number,
  payload: {
    target_job_type_id?: number;
    target_career_notes?: string;
    is_mentor?: boolean;
    teams_id?: string;
  }
): Promise<UserPublicProfile> {
  return request<UserPublicProfile>(`/api/users/${userId}/profile?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function updateSkillChecks(
  userId: number,
  viewerId: number,
  skillId: number,
  checkedItemIds: number[]
): Promise<UserPublicProfile> {
  return request<UserPublicProfile>(`/api/users/${userId}/skills/check?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify({ skill_id: skillId, checked_item_ids: checkedItemIds }),
  });
}

export async function addUserCertification(
  userId: number,
  viewerId: number,
  certificationId: number,
  acquiredDate?: string
): Promise<UserPublicProfile> {
  return request<UserPublicProfile>(`/api/users/${userId}/certifications?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify({ certification_id: certificationId, acquired_date: acquiredDate || null }),
  });
}

export async function deleteUserCertification(
  userId: number,
  viewerId: number,
  userCertId: number
): Promise<UserPublicProfile> {
  return request<UserPublicProfile>(`/api/users/${userId}/certifications/${userCertId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}

export async function searchTalent(
  viewerId: number,
  filters: {
    keyword?: string;
    skill_id?: number;
    min_level?: number;
    certification_id?: number;
    is_mentor_only?: boolean;
    department?: string;
    availability?: string;
    project_id?: number;
  }
): Promise<UserPublicProfile[]> {
  const params = new URLSearchParams({ viewer_id: viewerId.toString() });
  if (filters.keyword) params.append("keyword", filters.keyword);
  if (filters.skill_id) params.append("skill_id", filters.skill_id.toString());
  if (filters.min_level) params.append("min_level", filters.min_level.toString());
  if (filters.certification_id) params.append("certification_id", filters.certification_id.toString());
  if (filters.is_mentor_only) params.append("is_mentor_only", "true");
  if (filters.department) params.append("department", filters.department);
  if (filters.availability) params.append("availability", filters.availability);
  if (filters.project_id) params.append("project_id", filters.project_id.toString());

  return request<UserPublicProfile[]>(`/api/talent?${params.toString()}`);
}

export async function fetchAllSupervisorRelations(viewerId: number): Promise<UserPublicProfile[]> {
  return request<UserPublicProfile[]>(`/api/supervisors/relations?viewer_id=${viewerId}`);
}

export async function assignSupervisor(subordinateId: number, supervisorId: number, viewerId: number) {
  return request<{ message: string }>(`/api/supervisors/assign?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify({ subordinate_id: subordinateId, supervisor_id: supervisorId }),
  });
}

export async function unassignSupervisor(subordinateId: number, supervisorId: number, viewerId: number) {
  return request<{ message: string }>(`/api/supervisors/unassign?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify({ subordinate_id: subordinateId, supervisor_id: supervisorId }),
  });
}

export async function sendMentorGratitude(
  senderId: number,
  mentorId: number,
  badgeType: string,
  message: string
): Promise<MentorGratitude> {
  return request<MentorGratitude>(`/api/mentors/gratitude?sender_id=${senderId}`, {
    method: "POST",
    body: JSON.stringify({ mentor_id: mentorId, badge_type: badgeType, message: message }),
  });
}
