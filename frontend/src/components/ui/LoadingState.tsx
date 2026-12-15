import React from "react";

export interface LoadingStateProps {
  message?: string;
  fullHeight?: boolean;
  className?: string;
}

export function LoadingState({
  message = "データを読み込んでいます...",
  fullHeight = false,
  className = "",
}: LoadingStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 text-fg-secondary ${
        fullHeight ? "min-h-[50vh]" : "py-16"
      } ${className}`}
    >
      <div className="w-8 h-8 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin" />
      {message && <p className="text-xs font-medium">{message}</p>}
    </div>
  );
}
