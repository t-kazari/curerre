import { request } from "./client";
import type { Badge, UserBadge } from "./types/common";

export type QuizQuestionType = "single" | "multiple";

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
  question_type: QuizQuestionType;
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

export interface LessonQuiz {
  id: number;
  lesson_id: number;
  title: string;
  passing_percentage: number;
  is_required: boolean;
  questions: QuizQuestion[];
}

export interface QuizSubmissionAnswer {
  question_id: number;
  choice_id?: number | null;
  choice_ids?: number[] | null;
}

export interface QuizEvaluationItem {
  question_id: number;
  question_text: string;
  question_type?: QuizQuestionType;
  user_choice_id: number;
  correct_choice_id: number;
  user_choice_ids?: number[];
  correct_choice_ids?: number[];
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

export interface LessonQuizSubmissionResponse {
  quiz_id: number;
  lesson_id: number;
  course_id: number;
  score_percentage: number;
  passing_percentage: number;
  is_passed: boolean;
  is_required: boolean;
  lesson_completed: boolean;
  course_completed: boolean;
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
  has_quiz?: boolean;
  quiz_is_required?: boolean;
  quiz_passed?: boolean;
  quiz_best_score?: number | null;
  quiz_attempts_count?: number;
  quiz_question_count?: number;
  quiz_passing_percentage?: number | null;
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
  has_quiz?: boolean;
  quiz_is_required?: boolean;
  quiz_passed?: boolean;
  quiz_best_score?: number | null;
  quiz_attempts_count?: number;
  quiz_question_count?: number;
  quiz_passing_percentage?: number | null;
  quiz_title?: string | null;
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

export async function fetchLessonQuiz(lessonId: number): Promise<LessonQuiz> {
  return request<LessonQuiz>(`/api/lessons/${lessonId}/quiz`);
}

export async function submitLessonQuiz(
  lessonId: number,
  answers: QuizSubmissionAnswer[]
): Promise<LessonQuizSubmissionResponse> {
  return request<LessonQuizSubmissionResponse>(`/api/lessons/${lessonId}/quiz/submit`, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

export async function fetchCourseQuiz(courseId: number): Promise<CourseQuiz> {
  return request<CourseQuiz>(`/api/courses/${courseId}/quiz`);
}

export async function submitCourseQuiz(
  courseId: number,
  answers: QuizSubmissionAnswer[],
  viewerId?: number
): Promise<QuizSubmissionResponse> {
  const url = viewerId
    ? `/api/courses/${courseId}/quiz/submit?viewer_id=${viewerId}`
    : `/api/courses/${courseId}/quiz/submit`;
  return request<QuizSubmissionResponse>(url, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

export async function fetchUserBadges(userId: number): Promise<UserBadge[]> {
  return request<UserBadge[]>(`/api/users/${userId}/badges`);
}
