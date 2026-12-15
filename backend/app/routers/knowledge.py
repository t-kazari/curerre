from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import knowledge as knowledge_service

router = APIRouter()


@router.get("/api/articles", response_model=List[schemas.ArticleSummaryResponse])
def get_articles(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    skill_id: Optional[int] = Query(None, description="スキルIDフィルタ"),
    tag: Optional[str] = Query(None, description="タグフィルタ"),
    query: Optional[str] = Query(None, description="検索キーワード"),
    sort_by: str = Query("latest", description="ソート（latest, popular, my）"),
    author_id: Optional[int] = Query(None, description="作成者IDフィルタ"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """技術記事一覧を取得"""
    return knowledge_service.get_articles(
        db,
        viewer_id=current_user.id,
        skill_id=skill_id,
        tag=tag,
        query=query,
        sort_by=sort_by,
        author_id=author_id,
    )


@router.get("/api/articles/ranking", response_model=List[schemas.KnowledgeRankingResponse])
def get_popular_article_ranking(
    limit: int = Query(5, ge=1, le=20),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """社内人気記事ランキング TOP N"""
    return knowledge_service.get_popular_article_ranking(db, limit=limit)


@router.get("/api/articles/tags", response_model=List[schemas.KnowledgeTagSummary])
def get_popular_tags(
    limit: int = Query(15, ge=1, le=50),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """記事タグ人気一覧（記事数順）"""
    return knowledge_service.get_popular_tags(db, limit=limit)


@router.get("/api/articles/badge/{user_id}", response_model=schemas.KnowledgeContributorBadge)
def get_user_knowledge_badge(
    user_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """指定ユーザーのナレッジ執筆貢献度バッジ取得"""
    return knowledge_service.get_user_knowledge_badge(db, user_id=user_id)


@router.get("/api/articles/{article_id}", response_model=schemas.ArticleDetailResponse)
def get_article(
    article_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """技術記事詳細を取得（閲覧数インクリメント）"""
    return knowledge_service.get_article_detail(db, article_id=article_id, viewer_id=current_user.id)


@router.post("/api/articles", response_model=schemas.ArticleDetailResponse)
def create_article(
    data: schemas.ArticleCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """新しい技術記事を執筆・公開"""
    return knowledge_service.create_article_with_audit(db, current_user, data)


@router.put("/api/articles/{article_id}", response_model=schemas.ArticleDetailResponse)
def update_article(
    article_id: int,
    data: schemas.ArticleUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """技術記事を更新"""
    return knowledge_service.update_article_with_audit(db, article_id, current_user, data)


@router.delete("/api/articles/{article_id}")
def delete_article(
    article_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """技術記事を削除"""
    return knowledge_service.delete_article_with_audit(db, article_id, current_user)


@router.post("/api/articles/{article_id}/like", response_model=schemas.ArticleLikeResponse)
def toggle_article_like(
    article_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """記事のいいね（LGTM）をトグル切り替え"""
    return knowledge_service.toggle_article_like(db, article_id=article_id, user=current_user)


@router.get("/api/snippets", response_model=List[schemas.CodeSnippetResponse])
def get_snippets(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    skill_id: Optional[int] = Query(None, description="スキルIDフィルタ"),
    language: Optional[str] = Query(None, description="プログラミング言語フィルタ"),
    query: Optional[str] = Query(None, description="検索キーワード"),
    author_id: Optional[int] = Query(None, description="作成者IDフィルタ"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """コードスニペット一覧を取得"""
    return knowledge_service.get_code_snippets(
        db,
        viewer_id=current_user.id,
        skill_id=skill_id,
        language=language,
        query=query,
        author_id=author_id,
    )


@router.post("/api/snippets", response_model=schemas.CodeSnippetResponse)
def create_snippet(
    data: schemas.CodeSnippetCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """コードスニペットを新規登録"""
    return knowledge_service.create_code_snippet_with_audit(db, current_user, data)


@router.put("/api/snippets/{snippet_id}", response_model=schemas.CodeSnippetResponse)
def update_snippet(
    snippet_id: int,
    data: schemas.CodeSnippetUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """コードスニペットを更新"""
    return knowledge_service.update_code_snippet_with_audit(db, snippet_id, current_user, data)


@router.delete("/api/snippets/{snippet_id}")
def delete_snippet(
    snippet_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """コードスニペットを削除"""
    return knowledge_service.delete_code_snippet_with_audit(db, snippet_id, current_user)
