import { IT_PHASE_PRESETS, NON_IT_PHASE_PRESETS } from "@/lib/careerCalc";

export const IMPORTANCE_META: Record<
  string,
  { label: string; shortLabel: string; badgeClass: string; desc: string }
> = {
  S: {
    label: "S（最重要・戦略）",
    shortLabel: "重要度 S",
    badgeClass:
      "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
    desc: "全社戦略・最重要顧客・大型案件",
  },
  A: {
    label: "A（高）",
    shortLabel: "重要度 A",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    desc: "優先度が高い中核案件",
  },
  B: {
    label: "B（中・標準）",
    shortLabel: "重要度 B",
    badgeClass:
      "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
    desc: "通常の標準稼働案件",
  },
  C: {
    label: "C（低・保守等）",
    shortLabel: "重要度 C",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    desc: "定常保守・社内開発等",
  },
};

export const PROJECT_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  active: {
    label: "稼働中",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  planned: {
    label: "参画・開始予定",
    badgeClass:
      "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  on_hold: {
    label: "保留・中断",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  completed: {
    label: "完了・終了",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700",
  },
};

export const ASSIGNMENT_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  active: {
    label: "参画中",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  planned: {
    label: "参画予定",
    badgeClass:
      "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  ended: {
    label: "参画終了",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700",
  },
};

export const CONTRACT_TYPE_META: Record<
  string,
  { label: string; priceHint: string }
> = {
  ses: {
    label: "SES（準委任）",
    priceHint: "主にメンバー別の「月額請求単価・原価」で管理します",
  },
  dispatch: {
    label: "派遣契約",
    priceHint: "主にメンバー別の「月額請求単価・原価」で管理します",
  },
  contract: {
    label: "請負契約",
    priceHint: "主に案件全体の「受注金額」と各メンバーの想定原価で管理します",
  },
  inhouse: {
    label: "自社開発・社内受託",
    priceHint: "主に案件全体の「社内予算」と配賦コストで管理します",
  },
  other: {
    label: "その他",
    priceHint: "契約に応じて金額項目を任意で入力できます",
  },
};

export const WORK_STYLE_META: Record<string, { label: string }> = {
  onsite: { label: "客先常駐" },
  remote: { label: "フルリモート" },
  hybrid: { label: "ハイブリッド" },
  inhouse: { label: "社内受託" },
};

export const AVAILABILITY_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  bench: {
    label: "待機中 (0%)",
    badgeClass:
      "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  partial: {
    label: "空きあり",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  full: {
    label: "満稼働 (100%)",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  overloaded: {
    label: "過負荷 (>100%)",
    badgeClass:
      "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  },
};

export interface ProjectPhaseGroup {
  key: "it" | "non_it";
  label: string;
  phases: readonly string[];
}

export const PROJECT_PHASE_GROUPS: readonly ProjectPhaseGroup[] = [
  {
    key: "it",
    label: "IT・開発工程",
    phases: IT_PHASE_PRESETS,
  },
  {
    key: "non_it",
    label: "営業・企画・バックオフィス",
    phases: NON_IT_PHASE_PRESETS,
  },
] as const;

export const PROJECT_PHASES: readonly string[] = [
  ...IT_PHASE_PRESETS,
  ...NON_IT_PHASE_PRESETS,
];

export function formatYen(amount?: number | null): string {
  if (amount === null || amount === undefined) return "-";
  return `¥${amount.toLocaleString("ja-JP")}`;
}

export function formatManYen(amount?: number | null): string {
  if (amount === null || amount === undefined) return "-";
  const man = Math.round((amount / 10000) * 10) / 10;
  return `${man.toLocaleString("ja-JP")}万円`;
}
