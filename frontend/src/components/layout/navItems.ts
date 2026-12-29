import {
  BookOpen,
  FileCode,
  Calendar,
  Search,
  Edit3,
  Sliders,
  Grid,
  BarChart3,
  Users,
  ClipboardCheck,
  Briefcase,
  FileText,
  Cpu,
  Compass,
  UserCog,
  ScrollText,
  Target,
  Database,
  type LucideIcon,
} from "lucide-react";
import { AuthUser } from "@/lib/api";
import {
  isAdmin,
  isManagerOrAdmin,
  canManageProjects,
  canAuthorCourses,
  canAccessSkillAdmin,
} from "@/lib/auth/rbac";

export interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  exact?: boolean;
  icon?: LucideIcon;
  badge?: string;
}

export type AdminNavGroupKey = "projects" | "people" | "learning" | "system";

export const ADMIN_NAV_GROUP_LABELS: Record<AdminNavGroupKey, string> = {
  projects: "営業・案件",
  people: "人材・評価・分析",
  learning: "学習・ナレッジ運用",
  system: "システム管理",
};

export const ADMIN_NAV_GROUP_ORDER: AdminNavGroupKey[] = [
  "projects",
  "people",
  "learning",
  "system",
];

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  desc: string;
  group: AdminNavGroupKey;
}

export interface PersonalQuickLink {
  href: string;
  label: string;
  icon: LucideIcon;
  showOnboardingBadge?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "マイダッシュボード", shortLabel: "ホーム", exact: true },
  {
    href: "/courses",
    label: "学習コース",
    shortLabel: "学習",
    icon: BookOpen,
  },
  { href: "/knowledge", label: "ナレッジ", icon: FileCode },
  { href: "/events", label: "イベント・勉強会", shortLabel: "イベント", icon: Calendar },
  { href: "/growth", label: "1on1・目標・承認", shortLabel: "1on1・目標", icon: Target },
  { href: "/talent", label: "タレント検索", shortLabel: "タレント", icon: Search },
];

export const PERSONAL_QUICK_LINKS: PersonalQuickLink[] = [
  { href: "/?tab=career", label: "業務経歴書", icon: FileText },
  { href: "/growth", label: "1on1・目標・承認", icon: Target },
  { href: "/projects", label: "参画中の現場・案件", icon: Briefcase },
  { href: "/settings/mcp", label: "AI連携 (MCP / APIトークン)", icon: Cpu },
  {
    href: "/onboarding",
    label: "初期設定・目標設定",
    icon: Compass,
    showOnboardingBadge: true,
  },
];

export function getAdminNavItems(currentUser: AuthUser | null): AdminNavItem[] {
  return [
    ...(canManageProjects(currentUser)
      ? [
          {
            href: "/projects",
            label: "アカウント・案件管理",
            icon: Briefcase,
            desc: "顧客アカウント・配下案件・稼働率管理",
            group: "projects" as const,
          },
        ]
      : []),
    ...(canAuthorCourses(currentUser)
      ? [
          {
            href: "/admin/courses",
            label: "コース編集・管理",
            icon: Edit3,
            desc: "学習コース・単元・クイズ編集",
            group: "learning" as const,
          },
        ]
      : []),
    ...(isManagerOrAdmin(currentUser)
      ? [
          {
            href: "/admin/reviews",
            label: "下書きレビュー・承認",
            icon: ClipboardCheck,
            desc: "MCP/Web下書きの確認・本公開",
            group: "learning" as const,
          },
          {
            href: "/admin/matrix",
            label: "マトリクス分析",
            icon: Grid,
            desc: "部署・全社スキルマトリクス",
            group: "people" as const,
          },
          {
            href: "/analytics",
            label: "統合アナリティクス",
            icon: BarChart3,
            desc: "組織・学習・ナレッジ指標",
            group: "people" as const,
          },
          {
            href: "/supervisors",
            label: "上司・組織管理",
            icon: Users,
            desc: "1on1・組織リレーション割当",
            group: "people" as const,
          },
          {
            href: "/admin/masters",
            label: "マスタ管理",
            icon: Database,
            desc: "部署・資格・トラック・勉強会・工程マスタ",
            group: "system" as const,
          },
        ]
      : []),
    ...(canAccessSkillAdmin(currentUser)
      ? [
          {
            href: "/admin/skills",
            label: "スキル定義管理",
            icon: Sliders,
            desc: "スキル項目・閾値・職種基準",
            group: "system" as const,
          },
        ]
      : []),
    ...(isAdmin(currentUser)
      ? [
          {
            href: "/admin/users",
            label: "社員アカウント管理",
            icon: UserCog,
            desc: "社員登録・ロール変更・退職無効化",
            group: "system" as const,
          },
          {
            href: "/admin/audit-logs",
            label: "監査ログ",
            icon: ScrollText,
            desc: "管理操作・認証・MCP操作の監査履歴",
            group: "system" as const,
          },
        ]
      : []),
  ];
}
