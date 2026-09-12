import React from "react";
import {
  Users,
  Lightbulb,
  FlaskConical,
  BookOpen,
  Wrench,
  Award,
  Laptop,
  Building2,
  Globe,
  Flame,
  Zap,
  Code2,
  Cloud,
  Layers,
  Sparkles,
  Terminal,
  Coffee,
  Database,
  Shield,
  Palette,
  Briefcase,
  LucideIcon,
} from "lucide-react";

// DBに登録されうる絵文字とLucideアイコンの自動変換マップ
const EMOJI_TO_LUCIDE: Record<string, LucideIcon> = {
  "💡": Lightbulb,
  "🧪": FlaskConical,
  "📚": BookOpen,
  "🛠": Wrench,
  "🏅": Award,
  "💻": Laptop,
  "🏢": Building2,
  "🌐": Globe,
  "🔥": Flame,
  "⚡": Zap,
  "☕": Coffee,
  "💬": Users,
};

// アイコンキー文字列とLucideアイコンのマッピング
const KEY_TO_LUCIDE: Record<string, LucideIcon> = {
  users: Users,
  code: Code2,
  cloud: Cloud,
  server: Layers,
  database: Database,
  terminal: Terminal,
  zap: Zap,
  award: Award,
  book: BookOpen,
  sparkles: Sparkles,
  lightbulb: Lightbulb,
  shield: Shield,
  palette: Palette,
  briefcase: Briefcase,
  coffee: Coffee,
  flask: FlaskConical,
};

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

interface DynamicIconProps {
  iconKey?: string | null;
  className?: string;
  defaultIcon?: LucideIcon;
  strokeWidth?: number;
}

export function DynamicIcon({
  iconKey,
  className = "w-4 h-4",
  defaultIcon: DefaultIcon = Users,
  strokeWidth = 1.5,
}: DynamicIconProps) {
  if (!iconKey) {
    return <DefaultIcon className={className} strokeWidth={strokeWidth} />;
  }

  // 1. 絵文字判定 -> Lucideアイコンへ変換
  if (EMOJI_REGEX.test(iconKey)) {
    const MatchedIcon = EMOJI_TO_LUCIDE[iconKey.trim()];
    if (MatchedIcon) {
      return <MatchedIcon className={className} strokeWidth={strokeWidth} />;
    }
  }

  // 2. 文字列キー判定
  const normalizedKey = iconKey.toLowerCase().trim();
  const ResolvedIcon = KEY_TO_LUCIDE[normalizedKey];
  if (ResolvedIcon) {
    return <ResolvedIcon className={className} strokeWidth={strokeWidth} />;
  }

  return <DefaultIcon className={className} strokeWidth={strokeWidth} />;
}
