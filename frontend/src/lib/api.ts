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

export interface SupervisorSimple {
  id: number;
  name: string;
  email: string;
  department?: string;
  role: string;
  is_mentor?: boolean;
}

export interface MentorGratitude {
  id: number;
  sender_id: number;
  sender_name: string;
  mentor_id: number;
  badge_type: string;
  message: string;
  created_at: string;
}

export interface UserActiveProjectBrief {
  assignment_id: number;
  project_id: number;
  project_name: string;
  account_name?: string | null;
  account_importance?: string | null;
  importance?: string | null;
  allocation_percentage: number;
  role_name?: string | null;
  work_style: string;
  end_date?: string | null;
  days_until_release?: number | null;
  is_releasing_soon: boolean;
}

export interface UserAssignmentSummary {
  total_allocation_pct: number;
  active_project_count: number;
  planned_project_count: number;
  availability_status: "bench" | "partial" | "full" | "overloaded" | string;
  nearest_release_date?: string | null;
  is_releasing_soon: boolean;
  active_projects: UserActiveProjectBrief[];
}

export interface UserPublicProfile {
  id: number;
  name: string;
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

export interface SkillDistribution {
  skill_name: string;
  category_name: string;
  avg_level: number;
  level_counts: Record<number, number>;
}

export interface JobTypeCapability {
  job_type_name: string;
  aspiring_count: number;
  avg_readiness_pct: number;
}

export interface AnalyticsSummary {
  total_employees: number;
  total_mentors: number;
  total_gratitude_badges: number;
  skill_distributions: SkillDistribution[];
  job_capabilities: JobTypeCapability[];
  department_skill_averages: Record<string, Record<string, number>>;
}

export function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_BASE) return process.env.NEXT_PUBLIC_API_BASE;
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://127.0.0.1:8000";
    }
    // 本番環境（Cloud Run / AWS / 社内サーバー等）では同一オリジン相対パス（Next.js Rewrites経由）
    return "";
  }
  return process.env.BACKEND_URL || "http://127.0.0.1:8000";
}

const API_BASE = getApiBase();

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const authHeaders: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("currere_token");
    if (token) {
      authHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let detail = "APIエラーが発生しました";
    try {
      const err = await res.json();
      if (err.detail) detail = err.detail;
    } catch {
      detail = res.statusText;
    }
    throw new ApiError(res.status, detail);
  }

  return res.json();
}

export async function fetchUsers(): Promise<SupervisorSimple[]> {
  return request<SupervisorSimple[]>("/api/users");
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

export async function fetchSkillCategories(): Promise<SkillCategory[]> {
  return request<SkillCategory[]>("/api/skills/categories");
}

export async function fetchJobTypes(): Promise<JobType[]> {
  return request<JobType[]>("/api/job-types");
}

export async function fetchCertifications(): Promise<Certification[]> {
  return request<Certification[]>("/api/certifications");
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

export async function fetchAnalyticsSummary(viewerId: number): Promise<AnalyticsSummary> {
  return request<AnalyticsSummary>(`/api/analytics/summary?viewer_id=${viewerId}`);
}

// ==========================================
// Phase 2: LMS 学習機能 型定義 ＆ API クライアント
// ==========================================

export interface Badge {
  id: number;
  course_id?: number | null;
  name: string;
  badge_tier: "bronze" | "silver" | "gold";
  icon_type: string;
  description?: string | null;
}

export interface UserBadge {
  id: number;
  badge_id: number;
  badge: Badge;
  earned_at: string;
}

export interface QuizChoice {
  id: number;
  question_id: number;
  choice_text: string;
  sort_order: number;
}

export interface QuizQuestion {
  id: number;
  quiz_id: number;
  question_text: string;
  sort_order: number;
  choices: QuizChoice[];
}

export interface CourseQuiz {
  id: number;
  course_id: number;
  title: string;
  passing_percentage: number;
  questions: QuizQuestion[];
}

export interface QuizEvaluationItem {
  question_id: number;
  question_text: string;
  user_choice_id: number;
  correct_choice_id: number;
  is_correct: boolean;
  explanation?: string | null;
}

export interface SkillLevelChangeReport {
  skill_id: number;
  skill_name: string;
  previous_level: number;
  new_level: number;
  previous_point: number;
  new_point: number;
  unlocked_item_title?: string | null;
}

export interface QuizSubmissionResponse {
  quiz_id: number;
  course_id: number;
  score_percentage: number;
  passing_percentage: number;
  is_passed: boolean;
  evaluations: QuizEvaluationItem[];
  badge_earned?: Badge | null;
  skill_updates: SkillLevelChangeReport[];
}

export interface LessonSummary {
  id: number;
  course_id: number;
  title: string;
  sort_order: number;
  content_type: "markdown" | "video" | "slide" | string;
  is_completed: boolean;
}

export interface LessonDetail {
  id: number;
  course_id: number;
  title: string;
  sort_order: number;
  content_type: "markdown" | "video" | "slide" | string;
  content_body?: string | null;
  media_url?: string | null;
  is_completed: boolean;
  linked_skill_item_id?: number | null;
}

export interface LessonCompleteResponse {
  lesson_id: number;
  is_completed: boolean;
  course_completed: boolean;
  badge_earned?: Badge | null;
  skill_updates: SkillLevelChangeReport[];
}

export interface CourseDetail {
  id: number;
  title: string;
  description?: string | null;
  skill_id?: number | null;
  skill_name?: string | null;
  difficulty_level: string;
  estimated_minutes: number;
  sort_order: number;
  lessons: LessonSummary[];
  has_quiz: boolean;
  passing_percentage?: number | null;
  badge?: Badge | null;
  user_status: "not_started" | "in_progress" | "completed";
  completed_lessons_count: number;
  total_lessons_count: number;
  progress_percentage: number;
}

export interface LearningTrack {
  id: number;
  title: string;
  description?: string | null;
  icon_name: string;
  target_job_type_id?: number | null;
  target_job_type_name?: string | null;
  sort_order: number;
  courses: CourseDetail[];
  total_courses_count: number;
  completed_courses_count: number;
  progress_percentage: number;
}

export async function fetchLearningTracks(viewerId?: number, skillId?: number): Promise<LearningTrack[]> {
  const params = new URLSearchParams();
  if (viewerId) params.set("viewer_id", String(viewerId));
  if (skillId) params.set("skill_id", String(skillId));
  const q = params.toString();
  return request<LearningTrack[]>(q ? `/api/tracks?${q}` : `/api/tracks`);
}

export async function fetchCourseDetail(courseId: number, viewerId?: number): Promise<CourseDetail> {
  const url = viewerId ? `/api/courses/${courseId}?viewer_id=${viewerId}` : `/api/courses/${courseId}`;
  return request<CourseDetail>(url);
}

export async function fetchLessonDetail(lessonId: number, viewerId?: number): Promise<LessonDetail> {
  const url = viewerId ? `/api/lessons/${lessonId}?viewer_id=${viewerId}` : `/api/lessons/${lessonId}`;
  return request<LessonDetail>(url);
}

export async function completeLesson(lessonId: number, viewerId: number): Promise<LessonCompleteResponse> {
  return request<LessonCompleteResponse>(`/api/lessons/${lessonId}/complete?viewer_id=${viewerId}`, {
    method: "POST",
  });
}

export async function fetchCourseQuiz(courseId: number): Promise<CourseQuiz> {
  return request<CourseQuiz>(`/api/courses/${courseId}/quiz`);
}

export async function submitCourseQuiz(
  courseId: number,
  answers: { question_id: number; choice_id: number }[],
  viewerId: number
): Promise<QuizSubmissionResponse> {
  return request<QuizSubmissionResponse>(`/api/courses/${courseId}/quiz/submit?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

export async function fetchUserBadges(userId: number): Promise<UserBadge[]> {
  return request<UserBadge[]>(`/api/users/${userId}/badges`);
}


// ==========================================
// Phase 3: CMS (コース作成・編集) Interfaces & APIs
// ==========================================

export interface CourseAdminSummary {
  id: number;
  title: string;
  description?: string | null;
  skill_id?: number | null;
  skill_name?: string | null;
  difficulty_level: string;
  estimated_minutes: number;
  sort_order: number;
  is_published: boolean;
  is_archived: boolean;
  author_id?: number | null;
  author_name?: string | null;
  track_id?: number | null;
  track_title?: string | null;
  lessons_count: number;
  has_quiz: boolean;
  has_badge: boolean;
  badge_tier?: string | null;
  badge_name?: string | null;
  linked_skill_item_id?: number | null;
  linked_skill_item_title?: string | null;
}

export interface QuizChoiceAdmin {
  id?: number | null;
  choice_text: string;
  is_correct: boolean;
  sort_order: number;
}

export interface QuizQuestionAdmin {
  id?: number | null;
  question_text: string;
  explanation?: string | null;
  sort_order: number;
  choices: QuizChoiceAdmin[];
}

export interface QuizAdminUpsertInput {
  title: string;
  passing_percentage: number;
  questions: QuizQuestionAdmin[];
}

export interface BadgeAdminUpsertInput {
  name: string;
  badge_tier: "bronze" | "silver" | "gold";
  icon_type: string;
  description?: string | null;
}

export interface CourseAdminDetail {
  id: number;
  title: string;
  description?: string | null;
  skill_id?: number | null;
  skill_name?: string | null;
  difficulty_level: string;
  estimated_minutes: number;
  sort_order: number;
  is_published: boolean;
  is_archived: boolean;
  author_id?: number | null;
  author_name?: string | null;
  track_id?: number | null;
  track_title?: string | null;
  linked_skill_item_id?: number | null;
  linked_skill_item_title?: string | null;
  lessons: LessonDetail[];
  quiz?: QuizAdminUpsertInput | null;
  badge?: Badge | null;
}

export interface CmsDashboardResponse {
  total_courses: number;
  published_courses: number;
  draft_courses: number;
  total_lessons: number;
  badge_courses: number;
  courses: CourseAdminSummary[];
}

export interface CourseCreateInput {
  title: string;
  description?: string | null;
  skill_id?: number | null;
  difficulty_level: string;
  estimated_minutes: number;
  sort_order?: number;
  is_published?: boolean;
  linked_skill_item_id?: number | null;
  track_id?: number | null;
}

export interface CourseUpdateInput {
  title?: string;
  description?: string | null;
  skill_id?: number | null;
  difficulty_level?: string;
  estimated_minutes?: number;
  sort_order?: number;
  is_published?: boolean;
  is_archived?: boolean;
  linked_skill_item_id?: number | null;
  track_id?: number | null;
}

export interface LessonCreateInput {
  title: string;
  sort_order?: number;
  content_type: string;
  content_body?: string | null;
  media_url?: string | null;
  is_published?: boolean;
  linked_skill_item_id?: number | null;
}

export interface LessonUpdateInput {
  title?: string;
  sort_order?: number;
  content_type?: string;
  content_body?: string | null;
  media_url?: string | null;
  is_published?: boolean;
  linked_skill_item_id?: number | null;
}

export async function fetchCmsDashboard(viewerId: number): Promise<CmsDashboardResponse> {
  return request<CmsDashboardResponse>(`/api/cms/dashboard?viewer_id=${viewerId}`);
}

export async function fetchCmsTracks(viewerId: number): Promise<LearningTrack[]> {
  return request<LearningTrack[]>(`/api/cms/tracks?viewer_id=${viewerId}`);
}

export async function fetchCmsCourseDetail(courseId: number, viewerId: number): Promise<CourseAdminDetail> {
  return request<CourseAdminDetail>(`/api/cms/courses/${courseId}?viewer_id=${viewerId}`);
}

export async function createCmsCourse(data: CourseCreateInput, viewerId: number): Promise<CourseAdminDetail> {
  return request<CourseAdminDetail>(`/api/cms/courses?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateCmsCourse(
  courseId: number,
  data: CourseUpdateInput,
  viewerId: number
): Promise<CourseAdminDetail> {
  return request<CourseAdminDetail>(`/api/cms/courses/${courseId}?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function toggleCmsCoursePublish(
  courseId: number,
  viewerId: number
): Promise<{ message: string; is_published: boolean }> {
  return request<{ message: string; is_published: boolean }>(
    `/api/cms/courses/${courseId}/publish?viewer_id=${viewerId}`,
    {
      method: "PATCH",
    }
  );
}

export async function archiveCmsCourse(
  courseId: number,
  viewerId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/cms/courses/${courseId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}

export async function unarchiveCmsCourse(
  courseId: number,
  viewerId: number
): Promise<{ message: string; is_archived: boolean; is_published: boolean }> {
  return request<{ message: string; is_archived: boolean; is_published: boolean }>(
    `/api/cms/courses/${courseId}/unarchive?viewer_id=${viewerId}`,
    {
      method: "POST",
    }
  );
}

export async function createCmsLesson(
  courseId: number,
  data: LessonCreateInput,
  viewerId: number
): Promise<LessonDetail> {
  return request<LessonDetail>(`/api/cms/courses/${courseId}/lessons?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateCmsLesson(
  lessonId: number,
  data: LessonUpdateInput,
  viewerId: number
): Promise<LessonDetail> {
  return request<LessonDetail>(`/api/cms/lessons/${lessonId}?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function reorderCmsLessons(
  courseId: number,
  lessonIds: number[],
  viewerId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/cms/courses/${courseId}/lessons/reorder?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify({ lesson_ids: lessonIds }),
  });
}

export async function deleteCmsLesson(
  lessonId: number,
  viewerId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/cms/lessons/${lessonId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}

export async function fetchCmsQuiz(courseId: number, viewerId: number): Promise<QuizAdminUpsertInput | null> {
  return request<QuizAdminUpsertInput | null>(`/api/cms/courses/${courseId}/quiz?viewer_id=${viewerId}`);
}

export async function upsertCmsQuiz(
  courseId: number,
  data: QuizAdminUpsertInput,
  viewerId: number
): Promise<QuizAdminUpsertInput> {
  return request<QuizAdminUpsertInput>(`/api/cms/courses/${courseId}/quiz?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function upsertCmsBadge(
  courseId: number,
  data: BadgeAdminUpsertInput,
  viewerId: number
): Promise<Badge> {
  return request<Badge>(`/api/cms/courses/${courseId}/badge?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteCmsBadge(
  courseId: number,
  viewerId: number
): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/cms/courses/${courseId}/badge?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}


// ==========================================
// Phase 4: ナレッジプラットフォーム（技術記事 ＆ プログラムストレージ）
// ==========================================

export interface ArticleSummary {
  id: number;
  title: string;
  excerpt: string;
  author_id: number;
  author_name: string;
  author_job_type?: string | null;
  skill_id?: number | null;
  skill_name?: string | null;
  is_published: boolean;
  tags?: string[];
  likes_count: number;
  views_count: number;
  has_liked: boolean;
  has_bookmarked?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ArticleDetail extends ArticleSummary {
  content: string;
}

export interface ArticleCreateInput {
  title: string;
  content: string;
  skill_id?: number | null;
  is_published?: boolean;
  tags?: string[];
}

export interface ArticleUpdateInput {
  title?: string;
  content?: string;
  skill_id?: number | null;
  is_published?: boolean;
  tags?: string[];
}

export interface ArticleLikeResult {
  article_id: number;
  likes_count: number;
  has_liked: boolean;
}

export interface KnowledgeRankingItem {
  id: number;
  title: string;
  author_id: number;
  author_name: string;
  likes_count: number;
  views_count: number;
  score: number;
  tags: string[];
  created_at: string;
}

export interface KnowledgeTagSummary {
  tag: string;
  count: number;
}

export interface KnowledgeContributorBadge {
  user_id: number;
  user_name: string;
  article_count: number;
  total_likes: number;
  tier: "rookie" | "specialist" | "evangelist" | "none";
  label: string;
}

export interface CodeSnippet {
  id: number;
  title: string;
  description?: string | null;
  filename: string;
  language: string;
  code_content: string;
  author_id: number;
  author_name: string;
  skill_id?: number | null;
  skill_name?: string | null;
  is_public: boolean;
  has_bookmarked?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CodeSnippetCreateInput {
  title: string;
  description?: string | null;
  filename: string;
  language: string;
  code_content: string;
  skill_id?: number | null;
  is_public?: boolean;
}

export interface CodeSnippetUpdateInput {
  title?: string;
  description?: string | null;
  filename?: string;
  language?: string;
  code_content?: string;
  skill_id?: number | null;
  is_public?: boolean;
}

// 記事API
export async function fetchArticles(params?: {
  viewerId?: number;
  skillId?: number;
  tag?: string;
  query?: string;
  sortBy?: "latest" | "popular" | "my";
  authorId?: number;
}): Promise<ArticleSummary[]> {
  const queryParts: string[] = [];
  if (params?.viewerId) queryParts.push(`viewer_id=${params.viewerId}`);
  if (params?.skillId) queryParts.push(`skill_id=${params.skillId}`);
  if (params?.tag) queryParts.push(`tag=${encodeURIComponent(params.tag)}`);
  if (params?.query) queryParts.push(`query=${encodeURIComponent(params.query)}`);
  if (params?.sortBy) queryParts.push(`sort_by=${params.sortBy}`);
  if (params?.authorId) queryParts.push(`author_id=${params.authorId}`);
  const q = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return request<ArticleSummary[]>(`/api/articles${q}`);
}

export async function fetchKnowledgeRanking(limit = 5): Promise<KnowledgeRankingItem[]> {
  return request<KnowledgeRankingItem[]>(`/api/articles/ranking?limit=${limit}`);
}

export async function fetchKnowledgeTags(limit = 15): Promise<KnowledgeTagSummary[]> {
  return request<KnowledgeTagSummary[]>(`/api/articles/tags?limit=${limit}`);
}

export async function fetchKnowledgeContributorBadge(userId: number): Promise<KnowledgeContributorBadge> {
  return request<KnowledgeContributorBadge>(`/api/articles/badge/${userId}`);
}

export async function fetchArticleDetail(articleId: number, viewerId?: number): Promise<ArticleDetail> {
  const q = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ArticleDetail>(`/api/articles/${articleId}${q}`);
}

export async function createArticle(data: ArticleCreateInput, viewerId: number): Promise<ArticleDetail> {
  return request<ArticleDetail>(`/api/articles?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateArticle(articleId: number, data: ArticleUpdateInput, viewerId: number): Promise<ArticleDetail> {
  return request<ArticleDetail>(`/api/articles/${articleId}?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteArticle(articleId: number, viewerId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/articles/${articleId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}

export async function toggleArticleLike(articleId: number, viewerId: number): Promise<ArticleLikeResult> {
  return request<ArticleLikeResult>(`/api/articles/${articleId}/like?viewer_id=${viewerId}`, {
    method: "POST",
  });
}

// スニペットAPI
export async function fetchCodeSnippets(params?: {
  viewerId?: number;
  skillId?: number;
  language?: string;
  query?: string;
  authorId?: number;
}): Promise<CodeSnippet[]> {
  const queryParts: string[] = [];
  if (params?.viewerId) queryParts.push(`viewer_id=${params.viewerId}`);
  if (params?.skillId) queryParts.push(`skill_id=${params.skillId}`);
  if (params?.language) queryParts.push(`language=${encodeURIComponent(params.language)}`);
  if (params?.query) queryParts.push(`query=${encodeURIComponent(params.query)}`);
  if (params?.authorId) queryParts.push(`author_id=${params.authorId}`);
  const q = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return request<CodeSnippet[]>(`/api/snippets${q}`);
}

export async function createCodeSnippet(data: CodeSnippetCreateInput, viewerId: number): Promise<CodeSnippet> {
  return request<CodeSnippet>(`/api/snippets?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateCodeSnippet(snippetId: number, data: CodeSnippetUpdateInput, viewerId: number): Promise<CodeSnippet> {
  return request<CodeSnippet>(`/api/snippets/${snippetId}?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteCodeSnippet(snippetId: number, viewerId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/snippets/${snippetId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}

// ==========================================
// Phase 5: 統合アナリティクス（3大ダッシュボード）
// ==========================================

export interface DepartmentReadiness {
  department_name: string;
  member_count: number;
  avg_readiness_pct: number;
  category_averages: Record<string, number>;
}

export interface CourseLearningAnalytics {
  course_id: number;
  course_title: string;
  track_title?: string | null;
  skill_name?: string | null;
  difficulty_level: string;
  enrolled_count: number;
  completed_count: number;
  completion_rate_pct: number;
  badge_name?: string | null;
  badge_awarded_count: number;
}

export interface LearningTrackAnalytics {
  track_id: number;
  track_title: string;
  courses_count: number;
  avg_completion_pct: number;
}

export interface KnowledgeContributor {
  user_id: number;
  name: string;
  department?: string | null;
  role: string;
  articles_count: number;
  snippets_count: number;
  likes_received: number;
  views_received: number;
  contribution_score: number;
  rank: number;
}

export interface KnowledgeArticlePopular {
  id: number;
  title: string;
  author_name: string;
  skill_name?: string | null;
  likes_count: number;
  views_count: number;
  created_at: string;
}

export interface OrganizationAnalytics {
  total_employees: number;
  total_mentors: number;
  total_gratitude_badges: number;
  skill_distributions: SkillDistribution[];
  job_capabilities: JobTypeCapability[];
  department_readiness: DepartmentReadiness[];
  department_skill_averages: Record<string, Record<string, number>>;
}

export interface LearningAnalytics {
  total_enrollments: number;
  total_completions: number;
  overall_completion_rate_pct: number;
  total_badges_earned: number;
  course_rankings: CourseLearningAnalytics[];
  track_analytics: LearningTrackAnalytics[];
}

export interface KnowledgeAnalytics {
  total_articles: number;
  total_snippets: number;
  total_likes: number;
  total_views: number;
  top_contributors: KnowledgeContributor[];
  popular_articles: KnowledgeArticlePopular[];
  mvp_author_name?: string | null;
  mvp_likes_name?: string | null;
  mvp_snippet_name?: string | null;
}

export interface AnalyticsDashboardResponse {
  organization: OrganizationAnalytics;
  learning: LearningAnalytics;
  knowledge: KnowledgeAnalytics;
}

export async function fetchAnalyticsDashboard(viewerId: number): Promise<AnalyticsDashboardResponse> {
  return request<AnalyticsDashboardResponse>(`/api/analytics/dashboard?viewer_id=${viewerId}`);
}

// ==========================================
// Phase 6: 認証（Auth / Login / Me / Password）
// ==========================================

export type OnboardingStatus = "not_started" | "skipped" | "completed";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  department?: string | null;
  is_mentor: boolean;
  onboarding_status?: OnboardingStatus;
  onboarding_completed_at?: string | null;
  login_count?: number;
  target_job_type_id?: number | null;
  should_show_onboarding?: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export async function loginApi(email: string, password: string): Promise<TokenResponse> {
  return request<TokenResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchMeApi(): Promise<AuthUser> {
  return request<AuthUser>("/api/auth/me");
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string,
  viewerId?: number
): Promise<{ message: string; success: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; success: boolean }>(`/api/auth/change-password${query}`, {
    method: "POST",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}

// ==========================================
// Phase 12: オンボーディング & ネクストアクション API
// ==========================================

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

// ==========================================
// Phase 7: 社内通知・アクティビティベル
// ==========================================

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


// ==========================================
// Phase 8: ブックマーク（お気に入り） API
// ==========================================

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


// ==========================================
// Phase 9: スキル項目・職種要件 CMS API
// ==========================================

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


// ==========================================
// Phase 10: スキルマトリクス & 全社ヒートマップ API
// ==========================================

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

// ==========================================
// Phase 11 / Step 1: 画像アップロード API
// ==========================================

export interface UploadImageResponse {
  url: string;
  relative_url: string;
  filename: string;
  original_name: string;
  size: number;
}

export async function uploadImageApi(
  file: File,
  viewerId?: number
): Promise<UploadImageResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (viewerId) {
    formData.append("viewer_id", String(viewerId));
  }

  const authHeaders: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("currere_token");
    if (token) {
      authHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}/api/uploads/image`, {
    method: "POST",
    headers: {
      ...authHeaders,
    },
    body: formData,
  });

  if (!res.ok) {
    let detail = "画像のアップロードに失敗しました";
    try {
      const err = await res.json();
      if (err.detail) detail = err.detail;
    } catch {
      detail = res.statusText;
    }
    throw new ApiError(res.status, detail);
  }

  return res.json();
}

// ==========================================
// Step 2: 勉強会チーム ＆ イベント API
// ==========================================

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

// ==========================================
// Phase 13: 業務経歴書（キャリア＆ナレッジハブ -Currere-）API
// ==========================================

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
  }>;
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

/**
 * Content-Disposition ヘッダーから RFC 5987 (filename*=UTF-8''...) または filename="..." を抽出する
 */
function parseFilenameFromDisposition(
  disposition: string | null,
  fallbackFilename: string
): string {
  if (!disposition) return fallbackFilename;

  const utf8Match = /filename\*\s*=\s*UTF-8''([^;\n]+)/i.exec(disposition);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // フォールバックへ
    }
  }

  const asciiMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\n]+)/i.exec(disposition);
  if (asciiMatch) {
    const raw = (asciiMatch[1] || asciiMatch[2] || "").trim();
    if (raw) return raw;
  }

  return fallbackFilename;
}

/**
 * Bearer JWT 認証付きでバイナリファイルを取得し、ブラウザダウンロードを実行する
 */
export async function downloadFile(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const authHeaders: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("currere_token");
    if (token) {
      authHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: authHeaders,
  });

  if (!res.ok) {
    let detail = "ファイルのダウンロードに失敗しました";
    try {
      const err = await res.json();
      if (err.detail) detail = err.detail;
    } catch {
      detail = res.statusText || detail;
    }
    throw new ApiError(res.status, detail);
  }

  const blob = await res.blob();
  const filename = parseFilenameFromDisposition(
    res.headers.get("Content-Disposition"),
    fallbackFilename
  );

  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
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

// ==========================================
// Phase 14: リモート FastMCP PAT 管理 & 承認者下書きレビュー API
// ==========================================

export interface McpTokenSummary {
  id: number;
  name: string;
  token_prefix: string;
  expires_at?: string | null;
  last_used_at?: string | null;
  revoked_at?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface McpTokenListResponse {
  mcp_endpoint_url: string;
  max_active_tokens?: number;
  tokens: McpTokenSummary[];
}

export interface McpTokenCreateResponse {
  token: McpTokenSummary;
  plain_token: string;
}

export async function fetchMcpTokensApi(viewerId?: number): Promise<McpTokenListResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<McpTokenListResponse>(`/api/mcp/tokens${query}`);
}

export async function createMcpTokenApi(
  name: string,
  expiresInDays = 90,
  viewerId?: number
): Promise<McpTokenCreateResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<McpTokenCreateResponse>(`/api/mcp/tokens${query}`, {
    method: "POST",
    body: JSON.stringify({
      name,
      expires_in_days: expiresInDays,
    }),
  });
}

export async function revokeMcpTokenApi(
  tokenId: number,
  viewerId?: number
): Promise<{ message: string; id: number; revoked_at: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; id: number; revoked_at: string }>(
    `/api/mcp/tokens/${tokenId}${query}`,
    {
      method: "DELETE",
    }
  );
}

export interface AdminDraftsCounts {
  articles: number;
  snippets: number;
  courses: number;
  total: number;
}

export interface AdminDraftsResponse {
  articles: ArticleSummary[];
  snippets: CodeSnippet[];
  courses: CourseAdminSummary[];
  counts: AdminDraftsCounts;
  total_count: number;
}

export async function fetchAdminDraftsApi(viewerId?: number): Promise<AdminDraftsResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<AdminDraftsResponse>(`/api/admin/drafts${query}`);
}

export async function publishArticleApi(
  articleId: number,
  isPublished = true,
  viewerId?: number
): Promise<{ message: string; id: number; is_published: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; id: number; is_published: boolean }>(
    `/api/articles/${articleId}/publish${query}`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_published: isPublished }),
    }
  );
}

export async function publishSnippetApi(
  snippetId: number,
  isPublic = true,
  viewerId?: number
): Promise<{ message: string; id: number; is_public: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; id: number; is_public: boolean }>(
    `/api/snippets/${snippetId}/publish${query}`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_public: isPublic }),
    }
  );
}

// ==========================================
// Phase 15: 現場・参画プロジェクト管理 API
// ==========================================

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







