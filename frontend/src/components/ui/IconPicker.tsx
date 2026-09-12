import React from "react";
import {
  Code2,
  Cloud,
  Terminal,
  Database,
  Shield,
  Cpu,
  Layers,
  Sparkles,
  Zap,
  BookOpen,
  Award,
  Palette,
  Briefcase,
  Users,
  Compass,
  FileCode,
  Globe,
  LineChart,
  Lightbulb,
  FlaskConical,
  Coffee,
  LucideIcon,
} from "lucide-react";

export interface IconOption {
  key: string;
  label: string;
  icon: LucideIcon;
}

export const PRESET_ICONS: IconOption[] = [
  { key: "code", label: "Web/開発", icon: Code2 },
  { key: "cloud", label: "クラウド", icon: Cloud },
  { key: "terminal", label: "インフラ", icon: Terminal },
  { key: "database", label: "DB/データ", icon: Database },
  { key: "cpu", label: "AI/ML", icon: Cpu },
  { key: "shield", label: "セキュリティ", icon: Shield },
  { key: "layers", label: "アーキテクチャ", icon: Layers },
  { key: "palette", label: "デザイン/UI", icon: Palette },
  { key: "book", label: "資格・学習", icon: BookOpen },
  { key: "award", label: "エキスパート", icon: Award },
  { key: "briefcase", label: "ビジネス/PM", icon: Briefcase },
  { key: "linechart", label: "分析・マーケ", icon: LineChart },
  { key: "zap", label: "先端技術・LT", icon: Zap },
  { key: "users", label: "コミュニティ", icon: Users },
  { key: "compass", label: "キャリア・探求", icon: Compass },
  { key: "coffee", label: "もくもく・交流", icon: Coffee },
  { key: "flask", label: "研究・検証", icon: FlaskConical },
  { key: "lightbulb", label: "アイデア・企画", icon: Lightbulb },
  { key: "globe", label: "グローバル", icon: Globe },
  { key: "filecode", label: "アルゴリズム", icon: FileCode },
];

interface IconPickerProps {
  value: string;
  onChange: (key: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1.5 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
        {PRESET_ICONS.map((opt) => {
          const Icon = opt.icon;
          const isSelected = value === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onChange(opt.key)}
              title={opt.label}
              className={`p-2.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                isSelected
                  ? "bg-slate-900 text-white dark:bg-blue-600 shadow-xs ring-2 ring-slate-900/20"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60"
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.5} />
              <span className="text-[11px] font-medium truncate w-full text-center">
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
