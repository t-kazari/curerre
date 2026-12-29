"use client";

import React, { useId } from "react";

export interface FormFieldProps {
  label: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string | null;
  className?: string;
  children: React.ReactNode | ((id: string) => React.ReactNode);
}

export function FormField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className = "",
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const resolvedId = htmlFor ?? generatedId;

  return (
    <div className={className}>
      <label
        htmlFor={resolvedId}
        className="block text-xs font-bold text-foreground mb-1.5"
      >
        {label}
        {required && (
          <>
            <span className="text-rose-500 ml-0.5" aria-hidden="true">
              *
            </span>
            <span className="sr-only">必須</span>
          </>
        )}
      </label>
      {typeof children === "function" ? children(resolvedId) : children}
      {hint && (
        <p className="text-[11px] text-fg-muted mt-1">{hint}</p>
      )}
      {error && (
        <p
          role="alert"
          className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mt-1"
        >
          {error}
        </p>
      )}
    </div>
  );
}
