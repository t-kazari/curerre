/**
 * 複数ドメインの API モジュールから横断参照される共有型定義。
 * （循環参照をゼロにするため、ここに集約する）
 */

export type OnboardingStatus = "not_started" | "skipped" | "completed";

export interface SupervisorSimple {
  id: number;
  name: string;
  name_kana?: string | null;
  email: string;
  department?: string;
  role: string;
  is_mentor?: boolean;
}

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
