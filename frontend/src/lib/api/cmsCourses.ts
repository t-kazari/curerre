import { request } from "./client";
import type { LearningTrack, LessonDetail, QuizQuestionType } from "./lms";
import type { Badge } from "./types/common";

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
  question_type?: QuizQuestionType;
  explanation?: string | null;
  sort_order: number;
  choices: QuizChoiceAdmin[];
}

export interface QuizAdminUpsertInput {
  title: string;
  passing_percentage: number;
  questions: QuizQuestionAdmin[];
}

export interface LessonQuizAdminUpsertInput {
  title: string;
  passing_percentage: number;
  is_required: boolean;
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

export async function deleteCmsQuiz(courseId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/cms/courses/${courseId}/quiz`, {
    method: "DELETE",
  });
}

export async function fetchCmsLessonQuiz(
  lessonId: number
): Promise<LessonQuizAdminUpsertInput | null> {
  return request<LessonQuizAdminUpsertInput | null>(`/api/cms/lessons/${lessonId}/quiz`);
}

export async function upsertCmsLessonQuiz(
  lessonId: number,
  data: LessonQuizAdminUpsertInput
): Promise<LessonQuizAdminUpsertInput> {
  return request<LessonQuizAdminUpsertInput>(`/api/cms/lessons/${lessonId}/quiz`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteCmsLessonQuiz(lessonId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/cms/lessons/${lessonId}/quiz`, {
    method: "DELETE",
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
