import React from "react";
import {
  BookOpen,
  Terminal,
  Zap,
  Coffee,
  Award,
  Building2,
  Layers,
  Video,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";

export function getEventTypeBadge(type: string) {
  switch (type) {
    case "handson":
      return (
        <Badge variant="purple" size="sm">
          <Terminal className="w-3 h-3 text-purple-600" />
          <span>実践ハンズオン</span>
        </Badge>
      );
    case "lt":
      return (
        <Badge variant="warning" size="sm">
          <Zap className="w-3 h-3 text-amber-600" />
          <span>LT・成果発表</span>
        </Badge>
      );
    case "mokumoku":
      return (
        <Badge variant="success" size="sm">
          <Coffee className="w-3 h-3 text-emerald-600" />
          <span>もくもく自習会</span>
        </Badge>
      );
    case "cert_prep":
      return (
        <Badge variant="info" size="sm">
          <Award className="w-3 h-3 text-sky-600" />
          <span>資格対策</span>
        </Badge>
      );
    case "other":
      return (
        <Badge variant="outline" size="sm">
          <Users className="w-3 h-3 text-slate-500 dark:text-slate-400" />
          <span>交流会・その他</span>
        </Badge>
      );
    default:
      return (
        <Badge variant="default" size="sm">
          <BookOpen className="w-3 h-3 text-slate-600" />
          <span>技術勉強会</span>
        </Badge>
      );
  }
}

export function getLocationBadge(locType: string) {
  switch (locType) {
    case "offline":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
          <Building2 className="w-3.5 h-3.5 text-slate-400" />
          <span>対面会議室</span>
        </span>
      );
    case "hybrid":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
          <Layers className="w-3.5 h-3.5 text-slate-400" />
          <span>ハイブリッド</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
          <Video className="w-3.5 h-3.5 text-slate-400" />
          <span>オンライン (Teams)</span>
        </span>
      );
  }
}

export function formatEventTime(startStr: string, endStr: string) {
  const s = new Date(startStr);
  const e = new Date(endStr);
  const sMonth = s.getMonth() + 1;
  const sDate = s.getDate();
  const sDay = ["日", "月", "火", "水", "木", "金", "土"][s.getDay()];
  const sTime = `${String(s.getHours()).padStart(2, "0")}:${String(s.getMinutes()).padStart(2, "0")}`;
  const eTime = `${String(e.getHours()).padStart(2, "0")}:${String(e.getMinutes()).padStart(2, "0")}`;
  return `${sMonth}/${sDate}(${sDay}) ${sTime} 〜 ${eTime}`;
}
