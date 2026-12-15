export * from "@/components/projects/projectConstants";

export type ManagerTabKey = "accounts" | "projects" | "members" | "releasing";

export const MEMBER_AVAILABILITY_FILTERS = [
  { key: "", label: "全員" },
  { key: "bench", label: "待機中 (0%)" },
  { key: "partial", label: "空きあり (1〜99%)" },
  { key: "full", label: "満稼働 (100%)" },
  { key: "overloaded", label: "過負荷 (>100%)" },
  { key: "releasing_soon", label: "60日以内リリース予定" },
] as const;
