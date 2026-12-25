"""
キャリア＆ナレッジハブ -Currere- リモート FastMCP サーバ（独立コンテナ用）
==========================================================================
- トランスポート: Streamable HTTP (stateless_http=True, path="/mcp")
- 認証: Personal Access Token (Authorization: Bearer currere_pat_...)
- 公開安全ガード:
  - 検索・参照 (8ツール) + 下書き作成/更新 (10ツール) の計 18 ツールのみ提供。
  - 本公開ツール・削除ツールは一切登録しない。
  - すべての書き込みは Currere バックエンド API 側でも下書き強制（is_published=False / is_public=False）で二重ロック。
"""

import os
from contextvars import ContextVar
from typing import Any, Dict, List, Optional

import httpx
from fastmcp import FastMCP
from starlette.middleware import Middleware
from starlette.responses import JSONResponse
from starlette.routing import Route

CURRERE_BACKEND_URL = os.environ.get("CURRERE_BACKEND_URL", "http://127.0.0.1:8000").rstrip("/")
PAT_PREFIX = "currere_pat_"
REQUEST_TIMEOUT = float(os.environ.get("MCP_BACKEND_TIMEOUT", "30.0"))

# リクエストごとの有効な Bearer PAT を保持する ContextVar
_current_pat: ContextVar[Optional[str]] = ContextVar("currere_current_pat", default=None)

# テスト時にモックバックエンドへ差し替えるためのフック (None 時は通常のネットワーク接続)
_test_backend_transport: Optional[httpx.AsyncBaseTransport] = None


def _create_backend_client() -> httpx.AsyncClient:
    """Currere バックエンド API 呼び出し用の AsyncClient を生成する"""
    kwargs: Dict[str, Any] = {
        "base_url": CURRERE_BACKEND_URL,
        "timeout": REQUEST_TIMEOUT,
    }
    if _test_backend_transport is not None:
        kwargs["transport"] = _test_backend_transport
    return httpx.AsyncClient(**kwargs)


def _require_pat() -> str:
    token = _current_pat.get()
    if not token:
        raise ValueError("認証エラー: 有効な Currere PAT (Authorization: Bearer currere_pat_...) が設定されていません。")
    return token


async def _call_backend(
    method: str,
    path: str,
    *,
    params: Optional[Dict[str, Any]] = None,
    json_body: Optional[Dict[str, Any]] = None,
) -> Any:
    """認証済み PAT を引き継いで Currere バックエンドの MCP 専用 API を呼び出す"""
    pat = _require_pat()
    clean_params = {k: v for k, v in (params or {}).items() if v is not None}
    headers = {"Authorization": f"Bearer {pat}"}

    async with _create_backend_client() as client:
        res = await client.request(
            method=method,
            url=path,
            params=clean_params,
            json=json_body,
            headers=headers,
        )

    if res.status_code >= 400:
        detail = f"バックエンドAPIエラー ({res.status_code})"
        try:
            err_json = res.json()
            if isinstance(err_json, dict) and err_json.get("detail"):
                detail = str(err_json["detail"])
        except Exception:
            if res.text:
                detail = res.text[:300]
        raise ValueError(detail)

    return res.json()


class PatAuthMiddleware:
    """/mcp エンドポイントへの全 HTTP リクエストに対して Bearer PAT 検証を強制する純粋 ASGI ミドルウェア"""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        if not path.startswith("/mcp"):
            await self.app(scope, receive, send)
            return

        headers_dict = {
            k.decode("latin-1").lower(): v.decode("latin-1")
            for k, v in scope.get("headers", [])
        }
        auth_header = headers_dict.get("authorization", "")

        if not auth_header.lower().startswith("bearer "):
            resp = JSONResponse(
                {"detail": "Authorization: Bearer currere_pat_... ヘッダーが必要です。"},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            await resp(scope, receive, send)
            return

        raw_token = auth_header.split(" ", 1)[1].strip()
        if not raw_token.startswith(PAT_PREFIX):
            resp = JSONResponse(
                {"detail": "無効な API トークン形式です。"},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            await resp(scope, receive, send)
            return

        # Currere バックエンドへ PAT の有効性・失効・期限を検証依頼
        try:
            async with _create_backend_client() as client:
                verify_res = await client.get(
                    "/api/mcp/tools/verify",
                    headers={"Authorization": f"Bearer {raw_token}"},
                )
        except Exception as exc:
            resp = JSONResponse(
                {"detail": f"認証サーバへの接続に失敗しました: {exc}"},
                status_code=503,
            )
            await resp(scope, receive, send)
            return

        if verify_res.status_code != 200:
            detail = "APIトークンが無効、失効済み、または期限切れです。"
            try:
                err_data = verify_res.json()
                if isinstance(err_data, dict) and err_data.get("detail"):
                    detail = str(err_data["detail"])
            except Exception:
                pass
            resp = JSONResponse(
                {"detail": detail},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            await resp(scope, receive, send)
            return

        ctx_token = _current_pat.set(raw_token)
        try:
            await self.app(scope, receive, send)
        finally:
            _current_pat.reset(ctx_token)


# ==========================================
# FastMCP サーバ定義（公開安全ガード：18ツール限定）
# ==========================================

mcp = FastMCP(
    name="currere-mcp",
    instructions=(
        "キャリア＆ナレッジハブ -Currere- の公式リモート MCP サーバです。\n"
        "【公開安全ガード】\n"
        "- 本サーバからは技術記事・コードスニペット・学習コース案・ラーニングトラック案の作成および未公開下書き更新のみ行えます。\n"
        "- 作成・更新されるコンテンツはすべて自動的に「下書き（非公開）」として保存され、本公開および削除は一切できません。\n"
        "- 社外秘情報・顧客の固有名詞・APIキーやパスワード等の機密情報を本文やコードに含めないでください。"
    ),
)


# --- 1. 検索・参照系（8ツール） ---

@mcp.tool()
async def list_skills() -> Any:
    """Currere に登録されているスキルカテゴリ・スキル一覧（skill_id, name, description）を取得します。"""
    return await _call_backend("GET", "/api/mcp/tools/skills")


@mcp.tool()
async def search_articles(
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    tag: Optional[str] = None,
    limit: int = 10,
) -> Any:
    """公開済みの社内技術記事を検索します（他者の下書き記事は返却されません）。"""
    return await _call_backend(
        "GET",
        "/api/mcp/tools/articles",
        params={"query": query, "skill_id": skill_id, "tag": tag, "limit": limit},
    )


@mcp.tool()
async def get_article(article_id: int) -> Any:
    """指定したIDの技術記事の詳細本文を取得します（公開記事または自分が作成した下書き記事のみ閲覧可能）。"""
    return await _call_backend("GET", f"/api/mcp/tools/articles/{article_id}")


@mcp.tool()
async def search_snippets(
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    language: Optional[str] = None,
    limit: int = 10,
) -> Any:
    """公開済みの社内コードスニペットを検索します（他者の非公開スニペットは返却されません）。"""
    return await _call_backend(
        "GET",
        "/api/mcp/tools/snippets",
        params={"query": query, "skill_id": skill_id, "language": language, "limit": limit},
    )


@mcp.tool()
async def get_snippet(snippet_id: int) -> Any:
    """指定したIDのコードスニペットのコード全文を取得します（公開済みまたは本人の非公開スニペットのみ）。"""
    return await _call_backend("GET", f"/api/mcp/tools/snippets/{snippet_id}")


@mcp.tool()
async def search_courses(
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    limit: int = 10,
) -> Any:
    """公開済みの学習トラックおよび学習コース一覧を検索します。"""
    return await _call_backend(
        "GET",
        "/api/mcp/tools/courses",
        params={"query": query, "skill_id": skill_id, "limit": limit},
    )


@mcp.tool()
async def get_course_detail(course_id: int) -> Any:
    """指定したIDの学習コースの構成（単元・クイズ概要）を取得します（公開済みまたは本人の下書きコースのみ）。"""
    return await _call_backend("GET", f"/api/mcp/tools/courses/{course_id}")


@mcp.tool()
async def list_my_drafts() -> Any:
    """認証中のユーザー本人が作成した未公開下書き（技術記事・コードスニペット・学習コース）および管理職・管理者時は未公開トラックの一覧を取得します。"""
    return await _call_backend("GET", "/api/mcp/tools/my-drafts")


# --- 2. 下書き作成・更新系（10ツール：すべて非公開強制・本公開不可） ---

@mcp.tool()
async def create_article_draft(
    title: str,
    content: str,
    skill_id: Optional[int] = None,
    tags: Optional[List[str]] = None,
) -> Any:
    """技術記事を「下書き（非公開）」として新規作成します。MCP からは本公開できません。"""
    return await _call_backend(
        "POST",
        "/api/mcp/tools/articles/draft",
        json_body={
            "title": title,
            "content": content,
            "skill_id": skill_id,
            "tags": tags or [],
        },
    )


@mcp.tool()
async def update_article_draft(
    article_id: int,
    title: Optional[str] = None,
    content: Optional[str] = None,
    skill_id: Optional[int] = None,
    tags: Optional[List[str]] = None,
) -> Any:
    """自分が作成した未公開の下書き記事のみを更新します（公開済み記事・他者の記事は更新不可）。"""
    payload: Dict[str, Any] = {}
    if title is not None:
        payload["title"] = title
    if content is not None:
        payload["content"] = content
    if skill_id is not None:
        payload["skill_id"] = skill_id
    if tags is not None:
        payload["tags"] = tags
    return await _call_backend("PUT", f"/api/mcp/tools/articles/{article_id}/draft", json_body=payload)


@mcp.tool()
async def create_snippet_draft(
    title: str,
    filename: str,
    language: str,
    code_content: str,
    description: Optional[str] = None,
    skill_id: Optional[int] = None,
) -> Any:
    """コードスニペットを「非公開（下書き）」として新規作成します。MCP からは公開できません。"""
    return await _call_backend(
        "POST",
        "/api/mcp/tools/snippets/draft",
        json_body={
            "title": title,
            "filename": filename,
            "language": language,
            "code_content": code_content,
            "description": description,
            "skill_id": skill_id,
        },
    )


@mcp.tool()
async def update_snippet_draft(
    snippet_id: int,
    title: Optional[str] = None,
    description: Optional[str] = None,
    filename: Optional[str] = None,
    language: Optional[str] = None,
    code_content: Optional[str] = None,
    skill_id: Optional[int] = None,
) -> Any:
    """自分が作成した非公開スニペットのみを更新します（公開済みスニペット・他者のものは更新不可）。"""
    payload: Dict[str, Any] = {}
    if title is not None:
        payload["title"] = title
    if description is not None:
        payload["description"] = description
    if filename is not None:
        payload["filename"] = filename
    if language is not None:
        payload["language"] = language
    if code_content is not None:
        payload["code_content"] = code_content
    if skill_id is not None:
        payload["skill_id"] = skill_id
    return await _call_backend("PUT", f"/api/mcp/tools/snippets/{snippet_id}/draft", json_body=payload)


@mcp.tool()
async def create_course_draft(
    title: str,
    description: Optional[str] = None,
    skill_id: Optional[int] = None,
    difficulty_level: str = "intermediate",
    estimated_minutes: int = 30,
    track_id: Optional[int] = None,
) -> Any:
    """学習コース案を「下書き（非公開）」として新規作成します（creator / manager / admin / mentor 権限が必要・本公開不可）。"""
    return await _call_backend(
        "POST",
        "/api/mcp/tools/courses/draft",
        json_body={
            "title": title,
            "description": description,
            "skill_id": skill_id,
            "difficulty_level": difficulty_level,
            "estimated_minutes": estimated_minutes,
            "track_id": track_id,
        },
    )


@mcp.tool()
async def add_lesson_to_course_draft(
    course_id: int,
    title: str,
    content_body: str,
    content_type: str = "markdown",
    media_url: Optional[str] = None,
    sort_order: Optional[int] = None,
) -> Any:
    """自分が作成した下書きコースに単元を追加します（公開済み・アーカイブ済み・他者コースには追加不可）。"""
    return await _call_backend(
        "POST",
        f"/api/mcp/tools/courses/{course_id}/lessons/draft",
        json_body={
            "title": title,
            "content_body": content_body,
            "content_type": content_type,
            "media_url": media_url,
            "sort_order": sort_order,
        },
    )


@mcp.tool()
async def upsert_quiz_for_course_draft(
    course_id: int,
    title: str,
    questions: List[Dict[str, Any]],
    passing_percentage: int = 80,
) -> Any:
    """自分が作成した下書きコースに修了クイズを設定・更新します。questions は question_text, question_type("single"|"multiple", 既定"single"), explanation(任意), choices([{choice_text, is_correct}]) を指定します。"""
    return await _call_backend(
        "PUT",
        f"/api/mcp/tools/courses/{course_id}/quiz/draft",
        json_body={
            "title": title,
            "passing_percentage": passing_percentage,
            "questions": questions,
        },
    )


@mcp.tool()
async def upsert_lesson_quiz_draft(
    lesson_id: int,
    title: str,
    questions: List[Dict[str, Any]],
    passing_percentage: int = 80,
    is_required: bool = True,
) -> Any:
    """自分が作成した下書きコース配下の単元に確認テストを設定・更新します（公開済み・アーカイブ済み・他者コースには設定不可）。questions は question_text, question_type("single"|"multiple", 既定"single"), explanation(任意), choices([{choice_text, is_correct}]) を指定します。"""
    return await _call_backend(
        "PUT",
        f"/api/mcp/tools/lessons/{lesson_id}/quiz/draft",
        json_body={
            "title": title,
            "passing_percentage": passing_percentage,
            "is_required": is_required,
            "questions": questions,
        },
    )


@mcp.tool()
async def create_track_draft(
    title: str,
    description: Optional[str] = None,
    icon_name: str = "code",
    target_job_type_id: Optional[int] = None,
    sort_order: int = 0,
    course_ids: Optional[List[int]] = None,
) -> Any:
    """ラーニングトラック案を「下書き（非公開）」として新規作成します（manager / admin 権限のみ・本公開不可）。course_ids を指定すると順序付きで配下コースを編成します。"""
    return await _call_backend(
        "POST",
        "/api/mcp/tools/tracks/draft",
        json_body={
            "title": title,
            "description": description,
            "icon_name": icon_name,
            "target_job_type_id": target_job_type_id,
            "sort_order": sort_order,
            "course_ids": course_ids,
        },
    )


@mcp.tool()
async def update_track_draft(
    track_id: int,
    title: Optional[str] = None,
    description: Optional[str] = None,
    icon_name: Optional[str] = None,
    target_job_type_id: Optional[int] = None,
    sort_order: Optional[int] = None,
    course_ids: Optional[List[int]] = None,
) -> Any:
    """未公開のラーニングトラック下書きを更新します（manager / admin 権限のみ・公開済みトラックは更新不可）。course_ids を指定すると配下コースを順序付きで置換します。"""
    payload: Dict[str, Any] = {}
    if title is not None:
        payload["title"] = title
    if description is not None:
        payload["description"] = description
    if icon_name is not None:
        payload["icon_name"] = icon_name
    if target_job_type_id is not None:
        payload["target_job_type_id"] = target_job_type_id
    if sort_order is not None:
        payload["sort_order"] = sort_order
    if course_ids is not None:
        payload["course_ids"] = course_ids
    return await _call_backend("PUT", f"/api/mcp/tools/tracks/{track_id}/draft", json_body=payload)


async def health_check(_request):
    return JSONResponse(
        {
            "status": "ok",
            "service": "currere-mcp",
            "publish_guard": "draft-only",
            "backend_url": CURRERE_BACKEND_URL,
        }
    )


# Streamable HTTP ASGI アプリ構築（Cloud Run 複数インスタンス向けに stateless_http=True）
app = mcp.http_app(
    path="/mcp",
    stateless_http=True,
    transport="http",
    host_origin_protection=False,
    middleware=[Middleware(PatAuthMiddleware)],
)
app.routes.insert(0, Route("/health", health_check, methods=["GET"]))
app.routes.insert(0, Route("/", health_check, methods=["GET"]))
