import type { AdminUserItem } from "@/lib/api";

export interface AdminUserFilters {
  keyword: string;
  role: string;
  department: string;
  includeInactive: boolean;
}

export interface UserFormState {
  open: boolean;
  mode: "create" | "edit";
  userId?: number;
  name: string;
  name_kana: string;
  email: string;
  role: string;
  department: string;
  is_mentor: boolean;
  target_job_type_id: string;
  teams_id: string;
  initial_password: string;
}

export interface ResetPasswordModalState {
  open: boolean;
  user: AdminUserItem | null;
  mode: "auto" | "manual";
  manualPassword: string;
}

export interface PasswordResultState {
  open: boolean;
  title: string;
  userName: string;
  email: string;
  password: string;
}

export interface DeactivateDialogState {
  open: boolean;
  user: AdminUserItem | null;
  endActiveAssignments: boolean;
}
