export type CourseEditorTab = "settings" | "lessons" | "quiz" | "publish";

export type DifficultyLevel = "beginner" | "intermediate" | "advanced";

export type BadgeTier = "bronze" | "silver" | "gold";

export const VALID_COURSE_EDITOR_TABS: readonly CourseEditorTab[] = [
  "settings",
  "lessons",
  "quiz",
  "publish",
];

export function parseCourseEditorTab(raw: string | null): CourseEditorTab {
  if (raw && (VALID_COURSE_EDITOR_TABS as readonly string[]).includes(raw)) {
    return raw as CourseEditorTab;
  }
  return "settings";
}
