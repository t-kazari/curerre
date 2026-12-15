import { request } from "./client";
import type { CourseAdminSummary } from "./cmsCourses";
import type { ArticleSummary, CodeSnippet } from "./knowledge";

export interface McpTokenSummary {
  id: number;
  name: string;
  token_prefix: string;
  expires_at?: string | null;
  last_used_at?: string | null;
  revoked_at?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface McpTokenListResponse {
  mcp_endpoint_url: string;
  max_active_tokens?: number;
  tokens: McpTokenSummary[];
}

export interface McpTokenCreateResponse {
  token: McpTokenSummary;
  plain_token: string;
}

export async function fetchMcpTokensApi(viewerId?: number): Promise<McpTokenListResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<McpTokenListResponse>(`/api/mcp/tokens${query}`);
}

export async function createMcpTokenApi(
  name: string,
  expiresInDays = 90,
  viewerId?: number
): Promise<McpTokenCreateResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<McpTokenCreateResponse>(`/api/mcp/tokens${query}`, {
    method: "POST",
    body: JSON.stringify({
      name,
      expires_in_days: expiresInDays,
    }),
  });
}

export async function revokeMcpTokenApi(
  tokenId: number,
  viewerId?: number
): Promise<{ message: string; id: number; revoked_at: string }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; id: number; revoked_at: string }>(
    `/api/mcp/tokens/${tokenId}${query}`,
    {
      method: "DELETE",
    }
  );
}

export interface AdminDraftsCounts {
  articles: number;
  snippets: number;
  courses: number;
  total: number;
}

export interface AdminDraftsResponse {
  articles: ArticleSummary[];
  snippets: CodeSnippet[];
  courses: CourseAdminSummary[];
  counts: AdminDraftsCounts;
  total_count: number;
}

export async function fetchAdminDraftsApi(viewerId?: number): Promise<AdminDraftsResponse> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<AdminDraftsResponse>(`/api/admin/drafts${query}`);
}

export async function publishArticleApi(
  articleId: number,
  isPublished = true,
  viewerId?: number
): Promise<{ message: string; id: number; is_published: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; id: number; is_published: boolean }>(
    `/api/articles/${articleId}/publish${query}`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_published: isPublished }),
    }
  );
}

export async function publishSnippetApi(
  snippetId: number,
  isPublic = true,
  viewerId?: number
): Promise<{ message: string; id: number; is_public: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; id: number; is_public: boolean }>(
    `/api/snippets/${snippetId}/publish${query}`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_public: isPublic }),
    }
  );
}
