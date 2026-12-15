import { ApiError } from "@/lib/api/client";

/**
 * unknown な例外からユーザー表示用のエラーメッセージを安全に抽出する。
 * `catch (err: any)` の代替として利用する。
 */
export function getErrorMessage(
  err: unknown,
  fallback = "処理に失敗しました。時間をおいて再度お試しください。"
): string {
  if (err instanceof ApiError) {
    return err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  if (typeof err === "string" && err.trim().length > 0) {
    return err;
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    return (err as { message: string }).message || fallback;
  }
  return fallback;
}
