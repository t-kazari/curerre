import type {
  AdminLearningTrackItem,
  AdminStudyGroupItem,
  MasterOptionCategoryKey,
} from "@/lib/api";

export type AdminMastersTab =
  | "departments"
  | "certifications"
  | "tracks"
  | "study-groups"
  | "options";

export interface DepartmentModalState {
  open: boolean;
  mode: "create" | "edit";
  id?: number;
  name: string;
  originalName: string;
  userCount: number;
  sort_order: number;
  is_active: boolean;
  sync_users: boolean;
}

export interface CertificationModalState {
  open: boolean;
  mode: "create" | "edit";
  id?: number;
  name: string;
  issuer: string;
}

export interface TrackModalState {
  open: boolean;
  mode: "create" | "edit";
  id?: number;
  title: string;
  description: string;
  icon_name: string;
  target_job_type_id: string;
  sort_order: number;
  is_published: boolean;
}

export interface TrackCoursesModalState {
  open: boolean;
  track: AdminLearningTrackItem | null;
  selectedCourseIds: number[];
}

export interface StudyGroupModalState {
  open: boolean;
  group: AdminStudyGroupItem | null;
  name: string;
  description: string;
  category_id: string;
  icon_name: string;
  is_active: boolean;
}

export interface MasterOptionModalState {
  open: boolean;
  mode: "create" | "edit";
  id?: number;
  category_key: MasterOptionCategoryKey;
  group_name: string;
  label: string;
  sort_order: number;
  is_active: boolean;
}

export interface AdminMastersConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: "danger" | "primary";
  onConfirm: () => Promise<void>;
}
