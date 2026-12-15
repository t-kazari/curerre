import { request } from "./client";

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

export async function fetchAnalyticsSummary(viewerId: number): Promise<AnalyticsSummary> {
  return request<AnalyticsSummary>(`/api/analytics/summary?viewer_id=${viewerId}`);
}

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
