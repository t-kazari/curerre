import re
from typing import Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.services.shared.audit import record_audit_log
from app.services.shared.formatting import parse_tags_str, serialize_tags_list
from app.services.shared.notifications import create_notification



def get_articles(
    db: Session,
    viewer_id: Optional[int] = None,
    skill_id: Optional[int] = None,
    tag: Optional[str] = None,
    query: Optional[str] = None,
    sort_by: str = "latest",  # "latest", "popular", "my"
    author_id: Optional[int] = None,
) -> List[schemas.ArticleSummaryResponse]:
    q = (
        db.query(models.Article)
        .options(
            joinedload(models.Article.author).joinedload(models.User.target_job_type),
            joinedload(models.Article.skill),
        )
    )

    if sort_by == "my" and viewer_id:
        q = q.filter(models.Article.author_id == viewer_id)
    elif author_id:
        q = q.filter(models.Article.author_id == author_id)
        if not viewer_id or viewer_id != author_id:
            q = q.filter(models.Article.is_published == True)
    else:
        q = q.filter(models.Article.is_published == True)

    if skill_id:
        q = q.filter(models.Article.skill_id == skill_id)

    if tag and tag.strip():
        clean_tag = tag.strip().lstrip("#").strip()
        q = q.filter(models.Article.tags.ilike(f"%{clean_tag}%"))

    if query and query.strip():
        search = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.Article.title.ilike(search),
                models.Article.content.ilike(search),
                models.Article.tags.ilike(search),
            )
        )

    if sort_by == "popular":
        q = q.order_by(models.Article.likes_count.desc(), models.Article.created_at.desc())
    else:
        q = q.order_by(models.Article.created_at.desc())

    articles = q.all()

    liked_article_ids = set()
    bookmarked_article_ids = set()
    if viewer_id:
        liked_records = (
            db.query(models.ArticleLike.article_id)
            .filter(models.ArticleLike.user_id == viewer_id)
            .all()
        )
        liked_article_ids = {r[0] for r in liked_records}

        bookmarked_records = (
            db.query(models.UserBookmark.target_id)
            .filter(
                models.UserBookmark.user_id == viewer_id,
                models.UserBookmark.target_type == "article",
            )
            .all()
        )
        bookmarked_article_ids = {r[0] for r in bookmarked_records}

    results = []
    for a in articles:
        plain_text = re.sub(r"[#*`>|~-]", "", a.content or "").strip()
        excerpt = plain_text[:140] + ("..." if len(plain_text) > 140 else "")

        results.append(
            schemas.ArticleSummaryResponse(
                id=a.id,
                title=a.title,
                excerpt=excerpt,
                author_id=a.author_id,
                author_name=a.author.name if a.author else "不明",
                author_job_type=a.author.target_job_type.name if a.author and a.author.target_job_type else None,
                skill_id=a.skill_id,
                skill_name=a.skill.name if a.skill else None,
                is_published=a.is_published,
                tags=parse_tags_str(a.tags),
                likes_count=a.likes_count,
                views_count=a.views_count,
                has_liked=a.id in liked_article_ids,
                has_bookmarked=a.id in bookmarked_article_ids,
                created_at=a.created_at,
                updated_at=a.updated_at,
            )
        )
    return results


def get_popular_article_ranking(db: Session, limit: int = 5) -> List[schemas.KnowledgeRankingResponse]:
    """社内人気記事ランキング TOP N (スコア = likes * 5 + views)"""
    articles = (
        db.query(models.Article)
        .options(joinedload(models.Article.author))
        .filter(models.Article.is_published == True)
        .all()
    )

    scored_articles = []
    for a in articles:
        score = (a.likes_count or 0) * 5 + (a.views_count or 0)
        scored_articles.append((score, a))

    scored_articles.sort(key=lambda x: (x[0], x[1].likes_count, x[1].created_at), reverse=True)

    ranking = []
    for score, a in scored_articles[:limit]:
        ranking.append(
            schemas.KnowledgeRankingResponse(
                id=a.id,
                title=a.title,
                author_id=a.author_id,
                author_name=a.author.name if a.author else "不明",
                likes_count=a.likes_count,
                views_count=a.views_count,
                score=score,
                tags=parse_tags_str(a.tags),
                created_at=a.created_at,
            )
        )
    return ranking


def get_popular_tags(db: Session, limit: int = 15) -> List[schemas.KnowledgeTagSummary]:
    """記事に付与されたタグを集計し、人気の高い順に返す"""
    articles = db.query(models.Article).filter(models.Article.is_published == True).all()
    tag_counts: Dict[str, int] = {}
    for a in articles:
        tags = parse_tags_str(a.tags)
        for t in tags:
            tag_counts[t] = tag_counts.get(t, 0) + 1

    sorted_tags = sorted(tag_counts.items(), key=lambda x: x[1], reverse=True)[:limit]
    return [schemas.KnowledgeTagSummary(tag=t, count=c) for t, c in sorted_tags]


def get_user_knowledge_badge(db: Session, user_id: int) -> schemas.KnowledgeContributorBadge:
    """ユーザーのナレッジ執筆貢献度バッジ判定"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    user_name = user.name if user else "不明"

    articles = (
        db.query(models.Article)
        .filter(models.Article.author_id == user_id, models.Article.is_published == True)
        .all()
    )
    article_count = len(articles)
    total_likes = sum(a.likes_count or 0 for a in articles)

    if article_count >= 5 or total_likes >= 20:
        tier = "evangelist"
        label = "トップエバンジェリスト"
    elif article_count >= 2 or total_likes >= 5:
        tier = "specialist"
        label = "ナレッジスペシャリスト"
    elif article_count >= 1:
        tier = "rookie"
        label = "ルーキー執筆者"
    else:
        tier = "none"
        label = "未執筆"

    return schemas.KnowledgeContributorBadge(
        user_id=user_id,
        user_name=user_name,
        article_count=article_count,
        total_likes=total_likes,
        tier=tier,
        label=label,
    )


def get_article_detail(
    db: Session, article_id: int, viewer_id: Optional[int] = None
) -> schemas.ArticleDetailResponse:
    a = (
        db.query(models.Article)
        .filter(models.Article.id == article_id)
        .options(
            joinedload(models.Article.author).joinedload(models.User.target_job_type),
            joinedload(models.Article.skill),
        )
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if not a.is_published:
        can_view_draft = False
        if viewer_id:
            if viewer_id == a.author_id:
                can_view_draft = True
            else:
                viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
                if viewer and viewer.role in ("admin", "manager"):
                    can_view_draft = True
        if not can_view_draft:
            raise HTTPException(status_code=403, detail="この下書き記事を閲覧する権限がありません。")

    # 下書きプレビュー時は閲覧数を加算しない（公開済み記事のみカウント）
    if a.is_published:
        a.views_count += 1
        db.commit()
        db.refresh(a)

    has_liked = False
    has_bookmarked = False
    if viewer_id:
        has_liked = (
            db.query(models.ArticleLike)
            .filter(models.ArticleLike.article_id == a.id, models.ArticleLike.user_id == viewer_id)
            .first()
            is not None
        )
        has_bookmarked = (
            db.query(models.UserBookmark)
            .filter(
                models.UserBookmark.user_id == viewer_id,
                models.UserBookmark.target_type == "article",
                models.UserBookmark.target_id == a.id,
            )
            .first()
            is not None
        )

    return schemas.ArticleDetailResponse(
        id=a.id,
        title=a.title,
        content=a.content,
        author_id=a.author_id,
        author_name=a.author.name if a.author else "不明",
        author_job_type=a.author.target_job_type.name if a.author and a.author.target_job_type else None,
        skill_id=a.skill_id,
        skill_name=a.skill.name if a.skill else None,
        is_published=a.is_published,
        tags=parse_tags_str(a.tags),
        likes_count=a.likes_count,
        views_count=a.views_count,
        has_liked=has_liked,
        has_bookmarked=has_bookmarked,
        created_at=a.created_at,
        updated_at=a.updated_at,
    )


def create_article(db: Session, user: models.User, data: schemas.ArticleCreate) -> models.Article:
    article = models.Article(
        title=data.title,
        content=data.content,
        author_id=user.id,
        skill_id=data.skill_id,
        is_published=data.is_published,
        tags=serialize_tags_list(data.tags),
    )
    db.add(article)
    db.commit()
    db.refresh(article)
    return article


def update_article(
    db: Session, article_id: int, user: models.User, data: schemas.ArticleUpdate
) -> models.Article:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if article.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="記事の編集権限がありません。")

    if data.title is not None:
        article.title = data.title
    if data.content is not None:
        article.content = data.content
    if data.skill_id is not None:
        article.skill_id = data.skill_id if data.skill_id > 0 else None
    if data.is_published is not None:
        article.is_published = data.is_published
    if data.tags is not None:
        article.tags = serialize_tags_list(data.tags)

    db.commit()
    db.refresh(article)
    return article


def delete_article(db: Session, article_id: int, user: models.User) -> bool:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if article.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="記事の削除権限がありません。")

    db.delete(article)
    db.commit()
    return True


def toggle_article_like(db: Session, article_id: int, user: models.User) -> schemas.ArticleLikeResponse:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    existing = (
        db.query(models.ArticleLike)
        .filter(models.ArticleLike.article_id == article_id, models.ArticleLike.user_id == user.id)
        .first()
    )

    if existing:
        db.delete(existing)
        article.likes_count = max(0, article.likes_count - 1)
        has_liked = False
    else:
        like = models.ArticleLike(article_id=article_id, user_id=user.id)
        db.add(like)
        article.likes_count += 1
        has_liked = True

        create_notification(
            db,
            user_id=article.author_id,
            sender_id=user.id,
            notification_type="article_like",
            title="記事に「いいね！」がつきました",
            message=f"{user.name} さんがあなたの記事「{article.title}」にいいね！しました。",
            link_url=f"/knowledge/articles/{article.id}",
        )

    db.commit()
    return schemas.ArticleLikeResponse(
        article_id=article.id,
        likes_count=article.likes_count,
        has_liked=has_liked,
    )


def get_code_snippets(
    db: Session,
    viewer_id: Optional[int] = None,
    skill_id: Optional[int] = None,
    language: Optional[str] = None,
    query: Optional[str] = None,
    author_id: Optional[int] = None,
) -> List[schemas.CodeSnippetResponse]:
    q = (
        db.query(models.CodeSnippet)
        .options(
            joinedload(models.CodeSnippet.author),
            joinedload(models.CodeSnippet.skill),
        )
    )

    if author_id:
        q = q.filter(models.CodeSnippet.author_id == author_id)
        can_see_private = False
        if viewer_id:
            if viewer_id == author_id:
                can_see_private = True
            else:
                viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
                if viewer and viewer.role in ("admin", "manager"):
                    can_see_private = True
        if not can_see_private:
            q = q.filter(models.CodeSnippet.is_public == True)
    else:
        q = q.filter(models.CodeSnippet.is_public == True)

    if skill_id:
        q = q.filter(models.CodeSnippet.skill_id == skill_id)

    if language and language != "all":
        q = q.filter(models.CodeSnippet.language.ilike(language))

    if query and query.strip():
        search = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.CodeSnippet.title.ilike(search),
                models.CodeSnippet.description.ilike(search),
                models.CodeSnippet.filename.ilike(search),
                models.CodeSnippet.code_content.ilike(search),
            )
        )

    q = q.order_by(models.CodeSnippet.created_at.desc())
    snippets = q.all()

    bookmarked_snippet_ids = set()
    if viewer_id:
        bookmarked_records = (
            db.query(models.UserBookmark.target_id)
            .filter(
                models.UserBookmark.user_id == viewer_id,
                models.UserBookmark.target_type == "snippet",
            )
            .all()
        )
        bookmarked_snippet_ids = {r[0] for r in bookmarked_records}

    return [
        schemas.CodeSnippetResponse(
            id=s.id,
            title=s.title,
            description=s.description,
            filename=s.filename,
            language=s.language,
            code_content=s.code_content,
            author_id=s.author_id,
            author_name=s.author.name if s.author else "不明",
            skill_id=s.skill_id,
            skill_name=s.skill.name if s.skill else None,
            is_public=s.is_public,
            has_bookmarked=s.id in bookmarked_snippet_ids,
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in snippets
    ]


def create_code_snippet(
    db: Session, user: models.User, data: schemas.CodeSnippetCreate
) -> models.CodeSnippet:
    snippet = models.CodeSnippet(
        title=data.title,
        description=data.description,
        filename=data.filename,
        language=data.language.lower(),
        code_content=data.code_content,
        author_id=user.id,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        is_public=data.is_public,
    )
    db.add(snippet)
    db.commit()
    db.refresh(snippet)
    return snippet


def update_code_snippet(
    db: Session, snippet_id: int, user: models.User, data: schemas.CodeSnippetUpdate
) -> models.CodeSnippet:
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")

    if snippet.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="スニペットの編集権限がありません。")

    if data.title is not None:
        snippet.title = data.title
    if data.description is not None:
        snippet.description = data.description
    if data.filename is not None:
        snippet.filename = data.filename
    if data.language is not None:
        snippet.language = data.language.lower()
    if data.code_content is not None:
        snippet.code_content = data.code_content
    if data.skill_id is not None:
        snippet.skill_id = data.skill_id if data.skill_id > 0 else None
    if data.is_public is not None:
        snippet.is_public = data.is_public

    db.commit()
    db.refresh(snippet)
    return snippet


def delete_code_snippet(db: Session, snippet_id: int, user: models.User) -> bool:
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")

    if snippet.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="スニペットの削除権限がありません。")

    db.delete(snippet)
    db.commit()
    return True


def _to_snippet_response(
    snippet: models.CodeSnippet, fallback_author_name: str
) -> schemas.CodeSnippetResponse:
    return schemas.CodeSnippetResponse(
        id=snippet.id,
        title=snippet.title,
        description=snippet.description,
        filename=snippet.filename,
        language=snippet.language,
        code_content=snippet.code_content,
        author_id=snippet.author_id,
        author_name=snippet.author.name if snippet.author else fallback_author_name,
        skill_id=snippet.skill_id,
        skill_name=snippet.skill.name if snippet.skill else None,
        is_public=snippet.is_public,
        created_at=snippet.created_at,
        updated_at=snippet.updated_at,
    )


def create_article_with_audit(
    db: Session, viewer: models.User, data: schemas.ArticleCreate
) -> schemas.ArticleDetailResponse:
    article = create_article(db, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_ARTICLE",
        target_entity="article",
        target_id=article.id,
        details=f"Created article '{article.title}'",
    )
    return get_article_detail(db, article_id=article.id, viewer_id=viewer.id)


def update_article_with_audit(
    db: Session, article_id: int, viewer: models.User, data: schemas.ArticleUpdate
) -> schemas.ArticleDetailResponse:
    article = update_article(db, article_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_ARTICLE",
        target_entity="article",
        target_id=article.id,
        details=f"Updated article '{article.title}'",
    )
    return get_article_detail(db, article_id=article.id, viewer_id=viewer.id)


def delete_article_with_audit(db: Session, article_id: int, viewer: models.User) -> dict:
    delete_article(db, article_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_ARTICLE",
        target_entity="article",
        target_id=article_id,
        details=f"Deleted article {article_id}",
    )
    return {"message": "記事を削除しました"}


def create_code_snippet_with_audit(
    db: Session, viewer: models.User, data: schemas.CodeSnippetCreate
) -> schemas.CodeSnippetResponse:
    snippet = create_code_snippet(db, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_SNIPPET",
        target_entity="code_snippet",
        target_id=snippet.id,
        details=f"Created code snippet '{snippet.title}' ({snippet.language})",
    )
    return _to_snippet_response(snippet, viewer.name)


def update_code_snippet_with_audit(
    db: Session, snippet_id: int, viewer: models.User, data: schemas.CodeSnippetUpdate
) -> schemas.CodeSnippetResponse:
    snippet = update_code_snippet(db, snippet_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_SNIPPET",
        target_entity="code_snippet",
        target_id=snippet.id,
        details=f"Updated code snippet '{snippet.title}'",
    )
    return _to_snippet_response(snippet, viewer.name)


def delete_code_snippet_with_audit(db: Session, snippet_id: int, viewer: models.User) -> dict:
    delete_code_snippet(db, snippet_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_SNIPPET",
        target_entity="code_snippet",
        target_id=snippet_id,
        details=f"Deleted code snippet {snippet_id}",
    )
    return {"message": "コードスニペットを削除しました"}
