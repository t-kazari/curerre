import React from "react";

export interface LoadingStateProps {
  message?: string;
  fullHeight?: boolean;
  variant?: "spinner" | "skeleton";
  skeletonRows?: number;
  className?: string;
}

export function LoadingState({
  message = "データを読み込んでいます...",
  fullHeight = false,
  variant = "spinner",
  skeletonRows = 3,
  className = "",
}: LoadingStateProps) {
  if (variant === "skeleton") {
    const rowCount = Math.max(1, skeletonRows);
    return (
      <div
        role="status"
        aria-live="polite"
        className={`space-y-3 ${fullHeight ? "min-h-[50vh]" : ""} ${className}`}
      >
        {message && <span className="sr-only">{message}</span>}
        {Array.from({ length: rowCount }).map((_, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="animate-pulse rounded-xl border border-border-subtle bg-surface-card p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-16 rounded-full bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 text-fg-secondary ${
        fullHeight ? "min-h-[50vh]" : "py-16"
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="w-8 h-8 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin"
      />
      {message && <p className="text-xs font-medium">{message}</p>}
    </div>
  );
}
