"use client";

import React, { useRef } from "react";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
  title?: string;
}

export interface TabsProps<T extends string = string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "pill" | "underline";
  className?: string;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  variant = "pill",
  className = "",
}: TabsProps<T>) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (items.length === 0) return;
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % items.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + items.length) % items.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = items.length - 1;
    }
    if (nextIndex === null) return;

    e.preventDefault();
    const nextItem = items[nextIndex];
    onChange(nextItem.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const containerClass =
    variant === "underline"
      ? `flex flex-nowrap overflow-x-auto gap-1 border-b border-slate-200 dark:border-slate-800 ${className}`
      : `inline-flex flex-nowrap max-w-full overflow-x-auto items-center gap-1 p-1 rounded-xl bg-canvas-subtle border border-border-subtle ${className}`;

  return (
    <div role="tablist" aria-orientation="horizontal" className={containerClass}>
      {items.map((item, index) => {
        const active = item.id === value;
        const buttonClass =
          variant === "underline"
            ? `inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? "border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300"
                  : "border-transparent text-fg-secondary hover:text-foreground hover:border-slate-300 dark:hover:border-slate-700"
              }`
            : `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? "bg-surface-card text-indigo-600 dark:text-indigo-300 shadow-xs"
                  : "text-fg-secondary hover:text-foreground"
              }`;

        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            title={item.title}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={buttonClass}
          >
            {item.icon && <span className="shrink-0">{item.icon}</span>}
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  active
                    ? "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                    : "bg-border-subtle/80 text-fg-secondary"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
