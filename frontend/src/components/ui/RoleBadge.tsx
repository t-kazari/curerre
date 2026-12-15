import React from "react";
import { getRoleMeta } from "@/lib/auth/rbac";

export interface RoleBadgeProps {
  role: string | undefined | null;
  short?: boolean;
  className?: string;
}

export function RoleBadge({
  role,
  short = false,
  className = "",
}: RoleBadgeProps) {
  const meta = getRoleMeta(role);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.badgeClass} ${className}`}
    >
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}
