import React from "react";
import { LucideIcon } from "lucide-react";

interface IconBoxProps {
  icon: LucideIcon;
  variant?: "brand" | "slate" | "amber" | "emerald" | "purple" | "rose";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const boxStyles = {
  brand: "bg-slate-900 text-white dark:bg-slate-800 dark:text-slate-100 border-slate-800 dark:border-slate-700",
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  purple: "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200 dark:border-purple-800",
  rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800",
};

const iconSizes = {
  sm: "w-3.5 h-3.5",
  md: "w-4 h-4",
  lg: "w-5 h-5",
};

const containerSizes = {
  sm: "w-7 h-7 rounded-lg",
  md: "w-9 h-9 rounded-lg",
  lg: "w-11 h-11 rounded-xl",
};

export function IconBox({
  icon: Icon,
  variant = "slate",
  size = "md",
  className = "",
}: IconBoxProps) {
  return (
    <div
      className={`inline-flex items-center justify-center border shadow-2xs shrink-0 ${containerSizes[size]} ${boxStyles[variant]} ${className}`}
    >
      <Icon className={iconSizes[size]} strokeWidth={1.5} />
    </div>
  );
}
