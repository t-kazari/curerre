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
  type LucideIcon,
} from "lucide-react";
import { AuthUser } from "@/lib/api";
import {
  isAdmin,
  isManagerOrAdmin,
  canManageProjects,
  canAuthorCourses,
} from "@/lib/auth/rbac";

export interface NavItem {
  href: string;
  label: string;
  exact?: boolean;
  icon?: LucideIcon;
  badge?: string;
}

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  desc: string;
}

export interface PersonalQuickLink {
  href: string;
  label: string;
  icon: LucideIcon;
  showOnboardingBadge?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "マイダッシュボード", exact: true },
  {
    href: "/courses",
    label: "学習コース",
    icon: BookOpen,
    badge: "NEW",
  },
  { href: "/knowledge", label: "ナレッジ", icon: FileCode },
  { href: "/events", label: "イベント・勉強会", icon: Calendar },
  { href: "/talent", label: "タレント検索", icon: Search },
];

export const PERSONAL_QUICK_LINKS: PersonalQuickLink[] = [
  { href: "/?tab=career", label: "業務経歴書", icon: FileText },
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
          },
        ]
      : []),
    ...(canAuthorCourses(currentUser)
      ? [
          {
            href: "/admin/courses",
            label: "コース管理 (CMS)",
            icon: Edit3,
            desc: "学習コース・単元・クイズ編集",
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
          },
          {
            href: "/admin/matrix",
            label: "マトリクス分析",
            icon: Grid,
            desc: "部署・全社スキルマトリクス",
          },
          {
            href: "/analytics",
            label: "統合アナリティクス",
            icon: BarChart3,
            desc: "組織・学習・ナレッジ指標",
          },
          {
            href: "/supervisors",
            label: "上司・組織管理",
            icon: Users,
            desc: "1on1・組織リレーション割当",
          },
        ]
      : []),
    ...(isAdmin(currentUser)
      ? [
          {
            href: "/admin/skills",
            label: "スキル定義管理",
            icon: Sliders,
            desc: "スキル項目・閾値・職種基準",
          },
        ]
      : []),
  ];
}
