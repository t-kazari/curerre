import { request } from "./client";

export interface StudyGroupMember {
  id: number;
  group_id: number;
  user_id: number;
  user_name: string;
  department?: string | null;
  avatar_url?: string | null;
  role: string;
  joined_at: string;
}

export interface StudyGroupSummary {
  id: number;
  name: string;
  description: string;
  category_id?: number | null;
  category_name?: string | null;
  leader_id: number;
  leader_name: string;
  icon: string;
  activity_summary?: string | null;
  chat_channel_url?: string | null;
  is_active: boolean;
  member_count: number;
  upcoming_event_count: number;
  is_member: boolean;
  is_leader: boolean;
  created_at: string;
}

export interface StudyGroupDetail extends StudyGroupSummary {
  members: StudyGroupMember[];
  upcoming_events: StudyEvent[];
}

export interface StudyGroupCreateInput {
  name: string;
  description: string;
  category_id?: number | null;
  icon?: string;
  activity_summary?: string | null;
  chat_channel_url?: string | null;
}

export interface StudyEventParticipant {
  id: number;
  user_id: number;
  user_name: string;
  department?: string | null;
  registered_at: string;
}

export interface StudyEvent {
  id: number;
  title: string;
  description: string;
  event_type: "study" | "lt" | "handson" | "mokumoku" | "cert_prep" | "other" | string;
  group_id?: number | null;
  group_name?: string | null;
  organizer_id: number;
  organizer_name: string;
  start_time: string;
  end_time: string;
  location_type: "online" | "offline" | "hybrid" | string;
  location_url?: string | null;
  capacity?: number | null;
  skill_id?: number | null;
  skill_name?: string | null;
  status?: "upcoming" | "completed" | "canceled" | string;
  completed_at?: string | null;
  participant_count: number;
  is_participating: boolean;
  is_organizer: boolean;
  is_full: boolean;
  participants: StudyEventParticipant[];
  created_at: string;
}

export interface StudyEventCreateInput {
  title: string;
  description: string;
  event_type: string;
  group_id?: number | null;
  start_time: string;
  end_time: string;
  location_type: string;
  location_url?: string | null;
  capacity?: number | null;
  skill_id?: number | null;
}

export interface StudyEventCompleteResult {
  event_id: number;
  status: string;
  organizer_id: number;
  organizer_name: string;
  organizer_points_added: number;
  participant_points_added: number;
  participants_updated_count: number;
  badge_awarded_to_organizer?: string | null;
  message: string;
}

export async function fetchStudyGroups(viewerId?: number): Promise<StudyGroupSummary[]> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<StudyGroupSummary[]>(`/api/study-groups${query}`);
}

export async function fetchStudyGroupDetail(groupId: number, viewerId?: number): Promise<StudyGroupDetail> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<StudyGroupDetail>(`/api/study-groups/${groupId}${query}`);
}

export async function createStudyGroup(data: StudyGroupCreateInput, viewerId?: number): Promise<StudyGroupSummary> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<StudyGroupSummary>(`/api/study-groups${query}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function joinStudyGroup(groupId: number, viewerId?: number): Promise<{ message: string; is_member: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; is_member: boolean }>(`/api/study-groups/${groupId}/join${query}`, {
    method: "POST",
  });
}

export async function leaveStudyGroup(groupId: number, viewerId?: number): Promise<{ message: string; is_member: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; is_member: boolean }>(`/api/study-groups/${groupId}/leave${query}`, {
    method: "POST",
  });
}

export async function fetchStudyEvents(params?: {
  year?: number;
  month?: number;
  group_id?: number;
  skill_id?: number;
  my_events_only?: boolean;
  viewer_id?: number;
}): Promise<StudyEvent[]> {
  const q: string[] = [];
  if (params?.year) q.push(`year=${params.year}`);
  if (params?.month) q.push(`month=${params.month}`);
  if (params?.group_id) q.push(`group_id=${params.group_id}`);
  if (params?.skill_id) q.push(`skill_id=${params.skill_id}`);
  if (params?.my_events_only) q.push(`my_events_only=true`);
  if (params?.viewer_id) q.push(`viewer_id=${params.viewer_id}`);
  const queryStr = q.length > 0 ? `?${q.join("&")}` : "";
  return request<StudyEvent[]>(`/api/study-events${queryStr}`);
}

export async function fetchStudyEventDetail(eventId: number, viewerId?: number): Promise<StudyEvent> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<StudyEvent>(`/api/study-events/${eventId}${query}`);
}

export async function createStudyEvent(data: StudyEventCreateInput, viewerId?: number): Promise<StudyEvent> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<StudyEvent>(`/api/study-events${query}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function toggleStudyEventParticipation(
  eventId: number,
  viewerId?: number
): Promise<{ event_id: number; is_participating: boolean; participant_count: number; is_full: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ event_id: number; is_participating: boolean; participant_count: number; is_full: boolean }>(
    `/api/study-events/${eventId}/participate${query}`,
    {
      method: "POST",
    }
  );
}

export async function completeStudyEvent(
  eventId: number,
  viewerId?: number
): Promise<StudyEventCompleteResult> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<StudyEventCompleteResult>(`/api/study-events/${eventId}/complete${query}`, {
    method: "POST",
  });
}
