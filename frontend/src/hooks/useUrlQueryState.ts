"use client";

import { useCallback, useState } from "react";

export function readUrlQueryParam(key: string): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return params.get(key);
}

export function updateUrlQueryParams(
  updates: Record<string, string | null | undefined>
): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  let changed = false;

  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === "") {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    } else if (url.searchParams.get(key) !== value) {
      url.searchParams.set(key, value);
      changed = true;
    }
  }

  if (changed) {
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`
    );
  }
}

export function useUrlQueryState<T extends string>(
  key: string,
  defaultValue: T,
  validate?: (raw: string) => raw is T
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const raw = readUrlQueryParam(key);
    if (raw === null) return defaultValue;
    if (validate) {
      return validate(raw) ? raw : defaultValue;
    }
    return raw as T;
  });

  const setQueryState = useCallback(
    (next: T) => {
      setValue(next);
      updateUrlQueryParams({
        [key]: next === defaultValue ? null : next,
      });
    },
    [key, defaultValue]
  );

  return [value, setQueryState];
}
