/**
 * 共通 HTTP / API クライアント基盤。
 * - getApiBase(): 環境に応じた API ベース URL 解決
 * - request<T>(): JSON API 呼び出し（204 No Content 対応・401 失効通知付き）
 * - uploadFormData<T>(): multipart/form-data アップロード
 * - requestBlob() / downloadFile(): 認証付きバイナリ取得＆ブラウザダウンロード
 */

export function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_BASE) return process.env.NEXT_PUBLIC_API_BASE;
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://127.0.0.1:8000";
    }
    // 本番環境（Cloud Run / AWS / 社内サーバー等）では同一オリジン相対パス（Next.js Rewrites/Proxy経由）
    return "";
  }
  return process.env.BACKEND_URL || "http://127.0.0.1:8000";
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

/**
 * 401 Unauthorized 発生時のリスナーを登録する（UserContext で自動ログアウト連携等に利用）
 */
export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(path: string): void {
  // ログイン失敗時の 401 はセッション失効ではないため除外
  if (path.startsWith("/api/auth/login")) return;
  unauthorizedListeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.error("Unauthorized listener error:", e);
    }
  });
}

export function getAuthHeaders(): Record<string, string> {
  const authHeaders: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("currere_token");
    if (token) {
      authHeaders["Authorization"] = `Bearer ${token}`;
    }
  }
  return authHeaders;
}

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const err = await res.json();
    if (err && typeof err.detail === "string" && err.detail) {
      return err.detail;
    }
  } catch {
    // JSON でないレスポンスは statusText へフォールバック
  }
  return res.statusText || fallback;
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
      ...options.headers,
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorized(path);
    }
    const detail = await parseErrorDetail(res, "APIエラーが発生しました");
    throw new ApiError(res.status, detail);
  }

  if (
    res.status === 204 ||
    res.status === 205 ||
    res.headers.get("content-length") === "0"
  ) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType && !contentType.includes("application/json")) {
    const text = await res.text();
    return (text ? text : undefined) as T;
  }

  return res.json() as Promise<T>;
}

export async function uploadFormData<T>(
  path: string,
  formData: FormData,
  fallbackError = "ファイルのアップロードに失敗しました"
): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
    },
    body: formData,
  });

  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorized(path);
    }
    const detail = await parseErrorDetail(res, fallbackError);
    throw new ApiError(res.status, detail);
  }

  return res.json() as Promise<T>;
}

export async function requestBlob(
  path: string,
  fallbackError = "ファイルのダウンロードに失敗しました"
): Promise<{ blob: Blob; contentDisposition: string | null }> {
  const res = await fetch(`${getApiBase()}${path}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorized(path);
    }
    const detail = await parseErrorDetail(res, fallbackError);
    throw new ApiError(res.status, detail);
  }

  const blob = await res.blob();
  return {
    blob,
    contentDisposition: res.headers.get("Content-Disposition"),
  };
}

/**
 * Content-Disposition ヘッダーから RFC 5987 (filename*=UTF-8''...) または filename="..." を抽出する
 */
export function parseFilenameFromDisposition(
  disposition: string | null,
  fallbackFilename: string
): string {
  if (!disposition) return fallbackFilename;

  const utf8Match = /filename\*\s*=\s*UTF-8''([^;\n]+)/i.exec(disposition);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // フォールバックへ
    }
  }

  const asciiMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\n]+)/i.exec(disposition);
  if (asciiMatch) {
    const raw = (asciiMatch[1] || asciiMatch[2] || "").trim();
    if (raw) return raw;
  }

  return fallbackFilename;
}

/**
 * Bearer JWT 認証付きでバイナリファイルを取得し、ブラウザダウンロードを実行する
 */
export async function downloadFile(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const { blob, contentDisposition } = await requestBlob(
    path,
    "ファイルのダウンロードに失敗しました"
  );
  const filename = parseFilenameFromDisposition(contentDisposition, fallbackFilename);

  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
}
