/**
 * アプリ横断の RBAC（ロールベースアクセス制御）ヘルパ・ロール定義メタデータ。
 */

export type UserRole = "admin" | "manager" | "sales" | "creator" | "general";

export const ROLE_GROUPS = {
  ADMIN_ONLY: ["admin"] as const,
  MANAGERS: ["admin", "manager"] as const,
  PROJECT_MANAGERS: ["admin", "manager", "sales"] as const,
  COURSE_AUTHORS: ["admin", "manager", "creator"] as const,
  ALL_AUTHENTICATED: ["admin", "manager", "sales", "creator", "general"] as const,
} as const;

export interface RoleMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  admin: {
    label: "管理者",
    shortLabel: "管理者",
    badgeClass:
      "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
  },
  manager: {
    label: "管理職",
    shortLabel: "管理職",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
  },
  sales: {
    label: "営業",
    shortLabel: "営業",
    badgeClass:
      "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60",
  },
  creator: {
    label: "クリエイター",
    shortLabel: "作成者",
    badgeClass:
      "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
  },
  general: {
    label: "一般社員",
    shortLabel: "一般",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
};

export function isKnownRole(role: string | undefined | null): role is UserRole {
  return (
    role === "admin" ||
    role === "manager" ||
    role === "sales" ||
    role === "creator" ||
    role === "general"
  );
}

export function getRoleMeta(role: string | undefined | null): RoleMeta {
  return isKnownRole(role) ? ROLE_META[role] : ROLE_META.general;
}

export function hasAnyRole(
  role: string | undefined | null,
  allowed: readonly UserRole[]
): boolean {
  if (!role) return false;
  return (allowed as readonly string[]).includes(role);
}

interface RoleSubject {
  id?: number;
  role?: string | null;
  is_mentor?: boolean;
}

export function isAdmin(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.ADMIN_ONLY);
}

export function isManagerOrAdmin(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.MANAGERS);
}

export function canManageProjects(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.PROJECT_MANAGERS);
}

export function canAccessAnalytics(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.MANAGERS);
}

export function canAccessSkillAdmin(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.MANAGERS);
}

export function canAuthorCourses(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.COURSE_AUTHORS) || !!user?.is_mentor;
}

export function canApproveDrafts(user?: RoleSubject | null): boolean {
  return hasAnyRole(user?.role, ROLE_GROUPS.MANAGERS);
}

export function canEditResource(
  user: RoleSubject | null | undefined,
  ownerId: number | null | undefined
): boolean {
  if (!user) return false;
  if (ownerId != null && user.id === ownerId) return true;
  return hasAnyRole(user.role, ROLE_GROUPS.MANAGERS);
}
