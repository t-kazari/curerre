import { request } from "./client";

export interface ArticleSummary {
  id: number;
  title: string;
  excerpt: string;
  author_id: number;
  author_name: string;
  author_job_type?: string | null;
  skill_id?: number | null;
  skill_name?: string | null;
  is_published: boolean;
  tags?: string[];
  likes_count: number;
  views_count: number;
  has_liked: boolean;
  has_bookmarked?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ArticleDetail extends ArticleSummary {
  content: string;
}

export interface ArticleCreateInput {
  title: string;
  content: string;
  skill_id?: number | null;
  is_published?: boolean;
  tags?: string[];
}

export interface ArticleUpdateInput {
  title?: string;
  content?: string;
  skill_id?: number | null;
  is_published?: boolean;
  tags?: string[];
}

export interface ArticleLikeResult {
  article_id: number;
  likes_count: number;
  has_liked: boolean;
}

export interface KnowledgeRankingItem {
  id: number;
  title: string;
  author_id: number;
  author_name: string;
  likes_count: number;
  views_count: number;
  score: number;
  tags: string[];
  created_at: string;
}

export interface KnowledgeTagSummary {
  tag: string;
  count: number;
}

export interface KnowledgeContributorBadge {
  user_id: number;
  user_name: string;
  article_count: number;
  total_likes: number;
  tier: "rookie" | "specialist" | "evangelist" | "none";
  label: string;
}

export interface CodeSnippet {
  id: number;
  title: string;
  description?: string | null;
  filename: string;
  language: string;
  code_content: string;
  author_id: number;
  author_name: string;
  skill_id?: number | null;
  skill_name?: string | null;
  is_public: boolean;
  has_bookmarked?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CodeSnippetCreateInput {
  title: string;
  description?: string | null;
  filename: string;
  language: string;
  code_content: string;
  skill_id?: number | null;
  is_public?: boolean;
}

export interface CodeSnippetUpdateInput {
  title?: string;
  description?: string | null;
  filename?: string;
  language?: string;
  code_content?: string;
  skill_id?: number | null;
  is_public?: boolean;
}

// 記事API

export async function fetchArticles(params?: {
  viewerId?: number;
  skillId?: number;
  tag?: string;
  query?: string;
  sortBy?: "latest" | "popular" | "my";
  authorId?: number;
}): Promise<ArticleSummary[]> {
  const queryParts: string[] = [];
  if (params?.viewerId) queryParts.push(`viewer_id=${params.viewerId}`);
  if (params?.skillId) queryParts.push(`skill_id=${params.skillId}`);
  if (params?.tag) queryParts.push(`tag=${encodeURIComponent(params.tag)}`);
  if (params?.query) queryParts.push(`query=${encodeURIComponent(params.query)}`);
  if (params?.sortBy) queryParts.push(`sort_by=${params.sortBy}`);
  if (params?.authorId) queryParts.push(`author_id=${params.authorId}`);
  const q = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return request<ArticleSummary[]>(`/api/articles${q}`);
}

export async function fetchKnowledgeRanking(limit = 5): Promise<KnowledgeRankingItem[]> {
  return request<KnowledgeRankingItem[]>(`/api/articles/ranking?limit=${limit}`);
}

export async function fetchKnowledgeTags(limit = 15): Promise<KnowledgeTagSummary[]> {
  return request<KnowledgeTagSummary[]>(`/api/articles/tags?limit=${limit}`);
}

export async function fetchKnowledgeContributorBadge(userId: number): Promise<KnowledgeContributorBadge> {
  return request<KnowledgeContributorBadge>(`/api/articles/badge/${userId}`);
}

export async function fetchArticleDetail(articleId: number, viewerId?: number): Promise<ArticleDetail> {
  const q = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<ArticleDetail>(`/api/articles/${articleId}${q}`);
}

export async function createArticle(data: ArticleCreateInput, viewerId: number): Promise<ArticleDetail> {
  return request<ArticleDetail>(`/api/articles?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateArticle(articleId: number, data: ArticleUpdateInput, viewerId: number): Promise<ArticleDetail> {
  return request<ArticleDetail>(`/api/articles/${articleId}?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteArticle(articleId: number, viewerId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/articles/${articleId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}

export async function toggleArticleLike(articleId: number, viewerId: number): Promise<ArticleLikeResult> {
  return request<ArticleLikeResult>(`/api/articles/${articleId}/like?viewer_id=${viewerId}`, {
    method: "POST",
  });
}

// スニペットAPI

export async function fetchCodeSnippets(params?: {
  viewerId?: number;
  skillId?: number;
  language?: string;
  query?: string;
  authorId?: number;
}): Promise<CodeSnippet[]> {
  const queryParts: string[] = [];
  if (params?.viewerId) queryParts.push(`viewer_id=${params.viewerId}`);
  if (params?.skillId) queryParts.push(`skill_id=${params.skillId}`);
  if (params?.language) queryParts.push(`language=${encodeURIComponent(params.language)}`);
  if (params?.query) queryParts.push(`query=${encodeURIComponent(params.query)}`);
  if (params?.authorId) queryParts.push(`author_id=${params.authorId}`);
  const q = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return request<CodeSnippet[]>(`/api/snippets${q}`);
}

export async function createCodeSnippet(data: CodeSnippetCreateInput, viewerId: number): Promise<CodeSnippet> {
  return request<CodeSnippet>(`/api/snippets?viewer_id=${viewerId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateCodeSnippet(snippetId: number, data: CodeSnippetUpdateInput, viewerId: number): Promise<CodeSnippet> {
  return request<CodeSnippet>(`/api/snippets/${snippetId}?viewer_id=${viewerId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteCodeSnippet(snippetId: number, viewerId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/snippets/${snippetId}?viewer_id=${viewerId}`, {
    method: "DELETE",
  });
}
