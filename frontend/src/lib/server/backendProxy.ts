/**
 * Next.js Route Handler（/api/[...path], /uploads/[filename]）共通の
 * バックエンド転送先ベース URL 解決ユーティリティ。
 */
export function getBackendBaseUrl(): string {
  return (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}
