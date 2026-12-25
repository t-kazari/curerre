from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.config import get_mcp_public_url
from app.core.database import get_db
from app.services import mcp as mcp_service

router = APIRouter()

_require_admin_drafts_roles = auth.require_roles(
    "admin",
    "manager",
    detail="下書きレビュー・承認一覧を閲覧する権限がありません（管理職または管理者のみ）。",
)


@router.get("/api/mcp/tokens", response_model=schemas.McpTokenListResponse)
def list_my_mcp_tokens(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ログイン中ユーザーの MCP 個人APIトークン (PAT) 一覧と接続先URLを取得"""
    tokens = mcp_service.list_user_api_tokens(db, user=current_user)
    return schemas.McpTokenListResponse(
        mcp_endpoint_url=get_mcp_public_url(),
        max_active_tokens=mcp_service.MAX_ACTIVE_API_TOKENS,
        tokens=tokens,
    )


@router.post("/api/mcp/tokens", response_model=schemas.McpTokenCreateResponse)
def create_my_mcp_token(
    req: schemas.McpTokenCreateRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """MCP 個人APIトークン (PAT) を新規発行（平文トークンはこのレスポンスで1回のみ返却）"""
    summary, plain_token = mcp_service.create_user_api_token(db, user=current_user, req=req)
    return schemas.McpTokenCreateResponse(
        token=summary,
        plain_token=plain_token,
        mcp_endpoint_url=get_mcp_public_url(),
    )


@router.delete("/api/mcp/tokens/{token_id}", response_model=schemas.McpTokenRevokeResponse)
def revoke_my_mcp_token(
    token_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """MCP 個人APIトークン (PAT) を即時失効"""
    return mcp_service.revoke_user_api_token(db, user=current_user, token_id=token_id)


@router.get("/api/admin/drafts", response_model=schemas.AdminDraftsResponse)
def get_admin_drafts(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_admin_drafts_roles),
    db: Session = Depends(get_db),
):
    """承認者（manager / admin）向け統合レビュー用：全ユーザーの下書き記事・非公開スニペット・下書きコース一覧"""
    return mcp_service.get_admin_drafts(db, user=current_user)


@router.patch("/api/articles/{article_id}/publish", response_model=schemas.ArticlePublishResponse)
def publish_or_toggle_article_api(
    article_id: int,
    payload: Optional[schemas.PublishStateRequest] = None,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """技術記事の公開/非公開切替（承認者による本公開時は作成者へ通知送信）"""
    target_state = payload.is_published if payload is not None else None
    return mcp_service.publish_or_toggle_article(db, article_id=article_id, user=current_user, target_state=target_state)


@router.patch("/api/snippets/{snippet_id}/publish", response_model=schemas.SnippetPublishResponse)
def publish_or_toggle_snippet_api(
    snippet_id: int,
    payload: Optional[schemas.PublishStateRequest] = None,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """コードスニペットの公開/非公開切替（承認者による本公開時は作成者へ通知送信）"""
    target_state = None
    if payload is not None:
        target_state = payload.is_public if payload.is_public is not None else payload.is_published
    return mcp_service.publish_or_toggle_snippet(db, snippet_id=snippet_id, user=current_user, target_state=target_state)


@router.get("/api/mcp/tools/verify")
def mcp_verify_pat(
    pat_ctx=Depends(auth.get_mcp_pat_context),
):
    """PAT 検証（currere-mcp ASGI 認証ミドルウェアから呼び出し）"""
    user, token = pat_ctx
    return {
        "valid": True,
        "user_id": user.id,
        "name": user.name,
        "role": user.role,
        "is_mentor": bool(user.is_mentor),
        "token_id": token.id,
        "token_prefix": token.token_prefix,
    }


@router.get("/api/mcp/tools/skills")
def mcp_tool_list_skills(
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return mcp_service.mcp_list_skills(db)


@router.get("/api/mcp/tools/articles")
def mcp_tool_search_articles(
    query: Optional[str] = Query(None),
    skill_id: Optional[int] = Query(None),
    tag: Optional[str] = Query(None),
    limit: int = Query(10, ge=1, le=50),
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return mcp_service.mcp_search_articles(db, query=query, skill_id=skill_id, tag=tag, limit=limit)


@router.post("/api/mcp/tools/articles/draft")
def mcp_tool_create_article_draft(
    data: schemas.McpArticleDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_create_article_draft(db, user=user, token=token, data=data)


@router.get("/api/mcp/tools/articles/{article_id}")
def mcp_tool_get_article(
    article_id: int,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return mcp_service.mcp_get_article(db, user=user, article_id=article_id)


@router.put("/api/mcp/tools/articles/{article_id}/draft")
def mcp_tool_update_article_draft(
    article_id: int,
    data: schemas.McpArticleDraftUpdate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_update_article_draft(db, user=user, token=token, article_id=article_id, data=data)


@router.get("/api/mcp/tools/snippets")
def mcp_tool_search_snippets(
    query: Optional[str] = Query(None),
    skill_id: Optional[int] = Query(None),
    language: Optional[str] = Query(None),
    limit: int = Query(10, ge=1, le=50),
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return mcp_service.mcp_search_snippets(db, query=query, skill_id=skill_id, language=language, limit=limit)


@router.post("/api/mcp/tools/snippets/draft")
def mcp_tool_create_snippet_draft(
    data: schemas.McpSnippetDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_create_snippet_draft(db, user=user, token=token, data=data)


@router.get("/api/mcp/tools/snippets/{snippet_id}")
def mcp_tool_get_snippet(
    snippet_id: int,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return mcp_service.mcp_get_snippet(db, user=user, snippet_id=snippet_id)


@router.put("/api/mcp/tools/snippets/{snippet_id}/draft")
def mcp_tool_update_snippet_draft(
    snippet_id: int,
    data: schemas.McpSnippetDraftUpdate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_update_snippet_draft(db, user=user, token=token, snippet_id=snippet_id, data=data)


@router.get("/api/mcp/tools/courses")
def mcp_tool_search_courses(
    query: Optional[str] = Query(None),
    skill_id: Optional[int] = Query(None),
    limit: int = Query(10, ge=1, le=50),
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return mcp_service.mcp_search_courses(db, query=query, skill_id=skill_id, limit=limit)


@router.post("/api/mcp/tools/courses/draft")
def mcp_tool_create_course_draft(
    data: schemas.McpCourseDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_create_course_draft(db, user=user, token=token, data=data)


@router.get("/api/mcp/tools/courses/{course_id}")
def mcp_tool_get_course_detail(
    course_id: int,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return mcp_service.mcp_get_course_detail(db, user=user, course_id=course_id)


@router.post("/api/mcp/tools/courses/{course_id}/lessons/draft")
def mcp_tool_add_lesson_to_course_draft(
    course_id: int,
    data: schemas.McpLessonDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_add_lesson_to_course_draft(db, user=user, token=token, course_id=course_id, data=data)


@router.put("/api/mcp/tools/courses/{course_id}/quiz/draft")
def mcp_tool_upsert_quiz_for_course_draft(
    course_id: int,
    data: schemas.McpQuizDraftUpsert,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_upsert_quiz_for_course_draft(db, user=user, token=token, course_id=course_id, data=data)


@router.put("/api/mcp/tools/lessons/{lesson_id}/quiz/draft")
def mcp_tool_upsert_lesson_quiz_draft(
    lesson_id: int,
    data: schemas.McpLessonQuizDraftUpsert,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_upsert_lesson_quiz_draft(db, user=user, token=token, lesson_id=lesson_id, data=data)


@router.post("/api/mcp/tools/tracks/draft")
def mcp_tool_create_track_draft(
    data: schemas.McpTrackDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_create_track_draft(db, user=user, token=token, data=data)


@router.put("/api/mcp/tools/tracks/{track_id}/draft")
def mcp_tool_update_track_draft(
    track_id: int,
    data: schemas.McpTrackDraftUpdate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return mcp_service.mcp_update_track_draft(db, user=user, token=token, track_id=track_id, data=data)


@router.get("/api/mcp/tools/my-drafts")
def mcp_tool_list_my_drafts(
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return mcp_service.mcp_list_my_drafts(db, user=user)
