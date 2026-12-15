import re
from typing import Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.services.shared.audit import record_audit_log



def toggle_bookmark(
    db: Session, user: models.User, target_type: str, target_id: int
) -> schemas.BookmarkToggleResponse:
    target_type = target_type.lower().strip()
    if target_type not in ("article", "snippet"):
        raise HTTPException(status_code=400, detail="無効なtarget_typeです。'article' または 'snippet' を指定してください。")

    # 対象の存在確認
    if target_type == "article":
        article = db.query(models.Article).filter(models.Article.id == target_id).first()
        if not article:
            raise HTTPException(status_code=404, detail="対象の記事が見つかりません。")
        if not article.is_published and article.author_id != user.id and user.role not in ("admin", "manager"):
            raise HTTPException(status_code=403, detail="この下書き記事を保存する権限がありません。")
    elif target_type == "snippet":
        snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == target_id).first()
        if not snippet:
            raise HTTPException(status_code=404, detail="対象のコードスニペットが見つかりません。")
        if not snippet.is_public and snippet.author_id != user.id and user.role not in ("admin", "manager"):
            raise HTTPException(status_code=403, detail="この非公開スニペットを保存する権限がありません。")

    existing = (
        db.query(models.UserBookmark)
        .filter(
            models.UserBookmark.user_id == user.id,
            models.UserBookmark.target_type == target_type,
            models.UserBookmark.target_id == target_id,
        )
        .first()
    )

    if existing:
        db.delete(existing)
        db.commit()
        has_bookmarked = False
    else:
        new_bm = models.UserBookmark(
            user_id=user.id,
            target_type=target_type,
            target_id=target_id,
        )
        db.add(new_bm)
        db.commit()
        has_bookmarked = True

    return schemas.BookmarkToggleResponse(
        target_type=target_type,
        target_id=target_id,
        has_bookmarked=has_bookmarked,
    )


def get_user_bookmarks(
    db: Session, user_id: int, target_type: Optional[str] = None
) -> schemas.BookmarkListResponse:
    q = db.query(models.UserBookmark).filter(models.UserBookmark.user_id == user_id)
    if target_type and target_type in ("article", "snippet"):
        q = q.filter(models.UserBookmark.target_type == target_type)

    bms = q.order_by(models.UserBookmark.created_at.desc()).all()

    article_ids = [b.target_id for b in bms if b.target_type == "article"]
    snippet_ids = [b.target_id for b in bms if b.target_type == "snippet"]

    articles_map = {}
    if article_ids:
        articles = (
            db.query(models.Article)
            .options(
                joinedload(models.Article.author),
                joinedload(models.Article.skill),
            )
            .filter(models.Article.id.in_(article_ids))
            .all()
        )
        articles_map = {a.id: a for a in articles}

    snippets_map = {}
    if snippet_ids:
        snippets = (
            db.query(models.CodeSnippet)
            .options(
                joinedload(models.CodeSnippet.author),
                joinedload(models.CodeSnippet.skill),
            )
            .filter(models.CodeSnippet.id.in_(snippet_ids))
            .all()
        )
        snippets_map = {s.id: s for s in snippets}

    items = []
    for b in bms:
        if b.target_type == "article":
            a = articles_map.get(b.target_id)
            if not a:
                continue
            plain_text = re.sub(r"[#*`>|~-]", "", a.content or "").strip()
            desc = plain_text[:100] + ("..." if len(plain_text) > 100 else "")
            items.append(
                schemas.BookmarkItemResponse(
                    id=b.id,
                    target_type="article",
                    target_id=a.id,
                    title=a.title,
                    description=desc,
                    author_name=a.author.name if a.author else "不明",
                    skill_name=a.skill.name if a.skill else None,
                    detail_url=f"/knowledge/articles/{a.id}",
                    extra_info="技術記事",
                    created_at=b.created_at,
                )
            )
        elif b.target_type == "snippet":
            s = snippets_map.get(b.target_id)
            if not s:
                continue
            items.append(
                schemas.BookmarkItemResponse(
                    id=b.id,
                    target_type="snippet",
                    target_id=s.id,
                    title=s.title,
                    description=s.description,
                    author_name=s.author.name if s.author else "不明",
                    skill_name=s.skill.name if s.skill else None,
                    detail_url=f"/knowledge?tab=snippets",
                    extra_info=s.language.upper(),
                    created_at=b.created_at,
                )
            )

    return schemas.BookmarkListResponse(
        bookmarks=items,
        total_count=len(items),
    )


def toggle_bookmark_with_audit(
    db: Session, user: models.User, target_type: str, target_id: int
) -> schemas.BookmarkToggleResponse:
    result = toggle_bookmark(db, user=user, target_type=target_type, target_id=target_id)
    record_audit_log(
        db,
        operator_id=user.id,
        action="TOGGLE_BOOKMARK",
        target_entity=target_type,
        target_id=target_id,
        details=f"{'Bookmarked' if result.has_bookmarked else 'Unbookmarked'} {target_type} {target_id}",
    )
    return result
