import type { Skill } from "@/lib/api";

export type AdminSkillsTab = "skills" | "job-types";

export interface CategoryModalState {
  isOpen: boolean;
  mode: "create" | "edit";
  id?: number;
  name: string;
  sort_order: number;
}

export interface SkillModalState {
  isOpen: boolean;
  mode: "create" | "edit";
  id?: number;
  categoryId: number;
  name: string;
  description: string;
}

export interface ThresholdItemInput {
  level: number;
  min_point: number;
  max_point: number;
}

export interface ThresholdModalState {
  isOpen: boolean;
  skill: Skill | null;
  thresholds: ThresholdItemInput[];
}

export interface JobTypeModalState {
  isOpen: boolean;
  mode: "create" | "edit";
  id?: number;
  name: string;
  description: string;
}
