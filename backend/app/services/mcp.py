from datetime import datetime, timedelta
import re
from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.core.time import utc_now
from app.services.shared.formatting import parse_tags_str, serialize_tags_list
from app.services.shared.notifications import create_notification
from app.services.shared.permissions import check_cms_permission



MAX_ACTIVE_API_TOKENS = 5


def _build_token_summary(t: models.UserApiToken, now_utc: Optional[datetime] = None) -> schemas.McpTokenSummary:
    now = now_utc or utc_now()
    is_expired = t.expires_at is not None and t.expires_at <= now
    is_active = t.revoked_at is None and not is_expired
    return schemas.McpTokenSummary(
        id=t.id,
        name=t.name,
        token_prefix=t.token_prefix,
        expires_at=t.expires_at,
        last_used_at=t.last_used_at,
        revoked_at=t.revoked_at,
        is_active=is_active,
        created_at=t.created_at,
    )


def list_user_api_tokens(db: Session, user: models.User) -> List[schemas.McpTokenSummary]:
    now_utc = utc_now()
    tokens = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.user_id == user.id)
        .order_by(models.UserApiToken.created_at.desc(), models.UserApiToken.id.desc())
        .all()
    )
    return [_build_token_summary(t, now_utc) for t in tokens]


def create_user_api_token(
    db: Session,
    user: models.User,
    req: schemas.McpTokenCreateRequest,
) -> tuple[schemas.McpTokenSummary, str]:
    from app import auth

    name = (req.name or "").strip()
    if not name or len(name) > 100:
        raise HTTPException(status_code=400, detail="トークン名は1〜100文字で入力してください。")

    if req.expires_in_days is None or req.expires_in_days < 1 or req.expires_in_days > 365:
        raise HTTPException(
            status_code=400,
            detail="有効期限は 1〜365 日の範囲で指定してください（無期限トークンは発行できません）。",
        )

    now_utc = utc_now()
    existing = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.user_id == user.id, models.UserApiToken.revoked_at.is_(None))
        .all()
    )
    active_count = sum(1 for t in existing if t.expires_at is None or t.expires_at > now_utc)
    if active_count >= MAX_ACTIVE_API_TOKENS:
        raise HTTPException(
            status_code=400,
            detail=f"有効なAPIトークンの上限（{MAX_ACTIVE_API_TOKENS}本）に達しています。不要なトークンを失効させてから再発行してください。",
        )

    plain_token, token_prefix, token_hash = auth.generate_pat_token()
    expires_at = now_utc + timedelta(days=req.expires_in_days)

    token_row = models.UserApiToken(
        user_id=user.id,
        name=name,
        token_prefix=token_prefix,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    db.add(token_row)
    db.flush()

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="CREATE_API_TOKEN",
            target_entity="user_api_token",
            target_id=token_row.id,
            details=f"Issued PAT '{name}' (prefix={token_prefix}, expires_in_days={req.expires_in_days})",
        )
    )
    db.commit()
    db.refresh(token_row)
    return _build_token_summary(token_row, now_utc), plain_token


def revoke_user_api_token(db: Session, user: models.User, token_id: int) -> schemas.McpTokenRevokeResponse:
    token_row = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.id == token_id, models.UserApiToken.user_id == user.id)
        .first()
    )
    if not token_row:
        raise HTTPException(status_code=404, detail="指定されたAPIトークンが見つかりません。")

    now_utc = utc_now()
    if token_row.revoked_at is None:
        token_row.revoked_at = now_utc
        db.add(
            models.AuditLog(
                operator_id=user.id,
                action="REVOKE_API_TOKEN",
                target_entity="user_api_token",
                target_id=token_row.id,
                details=f"Revoked PAT '{token_row.name}' (prefix={token_row.token_prefix})",
            )
        )
        db.commit()
        db.refresh(token_row)

    return schemas.McpTokenRevokeResponse(
        message="APIトークンを失効させました。",
        id=token_row.id,
        revoked_at=token_row.revoked_at,
    )


def get_admin_drafts(db: Session, user: models.User) -> schemas.AdminDraftsResponse:
    """承認者（manager / admin）向けに全ユーザーの下書き記事・非公開スニペット・下書きコースを一括取得"""
    if user.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=403,
            detail="下書きレビュー・承認一覧を閲覧する権限がありません（管理職または管理者のみ）。",
        )

    # 1. 下書き記事 (is_published == False)
    draft_articles = (
        db.query(models.Article)
        .options(
            joinedload(models.Article.author).joinedload(models.User.target_job_type),
            joinedload(models.Article.skill),
        )
        .filter(models.Article.is_published == False)
        .order_by(models.Article.updated_at.desc(), models.Article.id.desc())
        .all()
    )
    article_res: List[schemas.ArticleSummaryResponse] = []
    for a in draft_articles:
        plain_text = re.sub(r"[#*`>|~-]", "", a.content or "").strip()
        excerpt = plain_text[:140] + ("..." if len(plain_text) > 140 else "")
        article_res.append(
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
                has_liked=False,
                has_bookmarked=False,
                created_at=a.created_at,
                updated_at=a.updated_at,
            )
        )

    # 2. 非公開スニペット (is_public == False)
    private_snippets = (
        db.query(models.CodeSnippet)
        .options(
            joinedload(models.CodeSnippet.author),
            joinedload(models.CodeSnippet.skill),
        )
        .filter(models.CodeSnippet.is_public == False)
        .order_by(models.CodeSnippet.updated_at.desc(), models.CodeSnippet.id.desc())
        .all()
    )
    snippet_res: List[schemas.CodeSnippetResponse] = [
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
            has_bookmarked=False,
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in private_snippets
    ]

    # 3. 下書き学習コース (is_published == False, is_archived == False)
    draft_courses = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons),
        )
        .filter(models.Course.is_published == False, models.Course.is_archived == False)
        .order_by(models.Course.id.desc())
        .all()
    )
    course_res: List[schemas.CourseAdminSummary] = []
    for c in draft_courses:
        track = c.track_associations[0].track if c.track_associations else None
        course_res.append(
            schemas.CourseAdminSummary(
                id=c.id,
                title=c.title,
                description=c.description,
                skill_id=c.skill_id,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                estimated_minutes=c.estimated_minutes,
                sort_order=c.sort_order,
                is_published=c.is_published,
                is_archived=c.is_archived,
                author_id=c.author_id,
                author_name=c.author.name if c.author else None,
                track_id=track.id if track else None,
                track_title=track.title if track else None,
                lessons_count=len(c.lessons),
                has_quiz=c.quiz is not None,
                has_badge=c.badge is not None,
                badge_tier=c.badge.badge_tier if c.badge else None,
                badge_name=c.badge.name if c.badge else None,
                linked_skill_item_id=c.linked_skill_item_id,
                linked_skill_item_title=c.linked_skill_item.title if c.linked_skill_item else None,
            )
        )

    counts = schemas.AdminDraftCounts(
        articles=len(article_res),
        snippets=len(snippet_res),
        courses=len(course_res),
        total=len(article_res) + len(snippet_res) + len(course_res),
    )
    return schemas.AdminDraftsResponse(
        articles=article_res,
        snippets=snippet_res,
        courses=course_res,
        counts=counts,
        total_count=counts.total,
    )


def publish_or_toggle_article(
    db: Session,
    article_id: int,
    user: models.User,
    target_state: Optional[bool] = None,
) -> schemas.ArticlePublishResponse:
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")

    if article.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="この記事を公開・非公開にする権限がありません。")

    new_state = target_state if target_state is not None else (not article.is_published)
    was_published = article.is_published
    article.is_published = new_state
    article.updated_at = utc_now()

    is_approval = new_state and not was_published and article.author_id != user.id
    audit_action = "APPROVE_PUBLISH_ARTICLE" if is_approval else "TOGGLE_ARTICLE_PUBLISH"
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action=audit_action,
            target_entity="article",
            target_id=article.id,
            details=f"Set is_published={new_state} for article '{article.title}' (by={user.role})",
        )
    )
    db.commit()
    db.refresh(article)

    if is_approval:
        create_notification(
            db,
            user_id=article.author_id,
            sender_id=user.id,
            notification_type="article_published",
            title="技術記事が承認・公開されました",
            message=f"下書き記事「{article.title}」が {user.name} さんにより承認・公開されました！",
            link_url=f"/knowledge/articles/{article.id}",
        )

    msg = "技術記事を公開しました。" if new_state else "技術記事を下書き（非公開）に戻しました。"
    return schemas.ArticlePublishResponse(
        id=article.id,
        title=article.title,
        is_published=article.is_published,
        message=msg,
    )


def publish_or_toggle_snippet(
    db: Session,
    snippet_id: int,
    user: models.User,
    target_state: Optional[bool] = None,
) -> schemas.SnippetPublishResponse:
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")

    if snippet.author_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="このスニペットを公開・非公開にする権限がありません。")

    new_state = target_state if target_state is not None else (not snippet.is_public)
    was_public = snippet.is_public
    snippet.is_public = new_state
    snippet.updated_at = utc_now()

    is_approval = new_state and not was_public and snippet.author_id != user.id
    audit_action = "APPROVE_PUBLISH_SNIPPET" if is_approval else "TOGGLE_SNIPPET_PUBLISH"
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action=audit_action,
            target_entity="code_snippet",
            target_id=snippet.id,
            details=f"Set is_public={new_state} for snippet '{snippet.title}' (by={user.role})",
        )
    )
    db.commit()
    db.refresh(snippet)

    if is_approval:
        create_notification(
            db,
            user_id=snippet.author_id,
            sender_id=user.id,
            notification_type="snippet_published",
            title="コードスニペットが承認・公開されました",
            message=f"非公開スニペット「{snippet.title}」が {user.name} さんにより承認・公開されました！",
            link_url="/knowledge",
        )

    msg = "コードスニペットを公開しました。" if new_state else "コードスニペットを非公開に戻しました。"
    return schemas.SnippetPublishResponse(
        id=snippet.id,
        title=snippet.title,
        is_public=snippet.is_public,
        message=msg,
    )


def mcp_list_skills(db: Session) -> list:
    categories = (
        db.query(models.SkillCategory)
        .options(selectinload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc())
        .all()
    )
    return [
        {
            "category_id": cat.id,
            "category_name": cat.name,
            "skills": [
                {
                    "skill_id": sk.id,
                    "name": sk.name,
                    "description": sk.description,
                }
                for sk in cat.skills
            ],
        }
        for cat in categories
    ]


def mcp_search_articles(
    db: Session,
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    tag: Optional[str] = None,
    limit: int = 10,
) -> list:
    """公開済み技術記事のみを検索（他者の下書きは絶対に露出しない）"""
    safe_limit = max(1, min(limit, 50))
    q = (
        db.query(models.Article)
        .options(joinedload(models.Article.author), joinedload(models.Article.skill))
        .filter(models.Article.is_published == True)
    )
    if skill_id:
        q = q.filter(models.Article.skill_id == skill_id)
    if tag and tag.strip():
        clean_tag = tag.strip().lstrip("#").strip()
        q = q.filter(models.Article.tags.ilike(f"%{clean_tag}%"))
    if query and query.strip():
        s = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.Article.title.ilike(s),
                models.Article.content.ilike(s),
                models.Article.tags.ilike(s),
            )
        )
    articles = q.order_by(models.Article.created_at.desc()).limit(safe_limit).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "excerpt": re.sub(r"[#*`>|~-]", "", a.content or "").strip()[:160],
            "author_name": a.author.name if a.author else "不明",
            "skill_id": a.skill_id,
            "skill_name": a.skill.name if a.skill else None,
            "tags": parse_tags_str(a.tags),
            "likes_count": a.likes_count,
            "is_published": True,
            "created_at": a.created_at.isoformat(),
        }
        for a in articles
    ]


def mcp_get_article(db: Session, user: models.User, article_id: int) -> dict:
    """公開済み記事または本人の下書き記事のみ取得（他者の下書きは admin でも MCP では拒否）"""
    a = (
        db.query(models.Article)
        .options(joinedload(models.Article.author), joinedload(models.Article.skill))
        .filter(models.Article.id == article_id)
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")
    if not a.is_published and a.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の下書き記事は MCP 経由では閲覧できません。")
    return {
        "id": a.id,
        "title": a.title,
        "content": a.content,
        "author_id": a.author_id,
        "author_name": a.author.name if a.author else "不明",
        "skill_id": a.skill_id,
        "skill_name": a.skill.name if a.skill else None,
        "tags": parse_tags_str(a.tags),
        "is_published": a.is_published,
        "likes_count": a.likes_count,
        "created_at": a.created_at.isoformat(),
        "updated_at": a.updated_at.isoformat(),
    }


def mcp_search_snippets(
    db: Session,
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    language: Optional[str] = None,
    limit: int = 10,
) -> list:
    """公開済みコードスニペットのみ検索（他者の非公開スニペットは絶対に露出しない）"""
    safe_limit = max(1, min(limit, 50))
    q = (
        db.query(models.CodeSnippet)
        .options(joinedload(models.CodeSnippet.author), joinedload(models.CodeSnippet.skill))
        .filter(models.CodeSnippet.is_public == True)
    )
    if skill_id:
        q = q.filter(models.CodeSnippet.skill_id == skill_id)
    if language and language.strip():
        q = q.filter(models.CodeSnippet.language.ilike(language.strip()))
    if query and query.strip():
        s = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.CodeSnippet.title.ilike(s),
                models.CodeSnippet.description.ilike(s),
                models.CodeSnippet.filename.ilike(s),
                models.CodeSnippet.code_content.ilike(s),
            )
        )
    snippets = q.order_by(models.CodeSnippet.created_at.desc()).limit(safe_limit).all()
    return [
        {
            "id": s.id,
            "title": s.title,
            "description": s.description,
            "filename": s.filename,
            "language": s.language,
            "author_name": s.author.name if s.author else "不明",
            "skill_id": s.skill_id,
            "skill_name": s.skill.name if s.skill else None,
            "is_public": True,
            "created_at": s.created_at.isoformat(),
        }
        for s in snippets
    ]


def mcp_get_snippet(db: Session, user: models.User, snippet_id: int) -> dict:
    """公開済みスニペットまたは本人の非公開スニペットのみ取得"""
    s = (
        db.query(models.CodeSnippet)
        .options(joinedload(models.CodeSnippet.author), joinedload(models.CodeSnippet.skill))
        .filter(models.CodeSnippet.id == snippet_id)
        .first()
    )
    if not s:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")
    if not s.is_public and s.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の非公開スニペットは MCP 経由では閲覧できません。")
    return {
        "id": s.id,
        "title": s.title,
        "description": s.description,
        "filename": s.filename,
        "language": s.language,
        "code_content": s.code_content,
        "author_id": s.author_id,
        "author_name": s.author.name if s.author else "不明",
        "skill_id": s.skill_id,
        "skill_name": s.skill.name if s.skill else None,
        "is_public": s.is_public,
        "created_at": s.created_at.isoformat(),
        "updated_at": s.updated_at.isoformat(),
    }


def mcp_search_courses(
    db: Session,
    query: Optional[str] = None,
    skill_id: Optional[int] = None,
    limit: int = 10,
) -> dict:
    """公開済みコースおよびトラック一覧を検索"""
    safe_limit = max(1, min(limit, 50))
    q = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons),
            selectinload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
        )
        .filter(models.Course.is_published == True, models.Course.is_archived == False)
    )
    if skill_id:
        q = q.filter(models.Course.skill_id == skill_id)
    if query and query.strip():
        s = f"%{query.strip()}%"
        q = q.filter(
            or_(
                models.Course.title.ilike(s),
                models.Course.description.ilike(s),
            )
        )
    courses = q.order_by(models.Course.sort_order.asc(), models.Course.id.desc()).limit(safe_limit).all()
    tracks = (
        db.query(models.LearningTrack)
        .filter(models.LearningTrack.is_published == True)
        .order_by(models.LearningTrack.sort_order.asc())
        .all()
    )
    return {
        "tracks": [{"id": t.id, "title": t.title, "description": t.description} for t in tracks],
        "courses": [
            {
                "id": c.id,
                "title": c.title,
                "description": c.description,
                "skill_id": c.skill_id,
                "skill_name": c.skill.name if c.skill else None,
                "difficulty_level": c.difficulty_level,
                "estimated_minutes": c.estimated_minutes,
                "lessons_count": len(c.lessons),
                "has_quiz": c.quiz is not None,
                "track_id": c.track_associations[0].track.id if c.track_associations and c.track_associations[0].track else None,
                "track_title": c.track_associations[0].track.title if c.track_associations and c.track_associations[0].track else None,
                "is_published": True,
            }
            for c in courses
        ],
    }


def mcp_get_course_detail(db: Session, user: models.User, course_id: int) -> dict:
    """公開済みコースまたは本人の下書きコースの詳細を取得"""
    c = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.quiz).selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices),
            selectinload(models.Course.lessons)
            .joinedload(models.Lesson.quiz)
            .selectinload(models.LessonQuiz.questions)
            .selectinload(models.LessonQuizQuestion.choices),
            selectinload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
        )
        .filter(models.Course.id == course_id, models.Course.is_archived == False)
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="コースが見つかりません。")
    if not c.is_published and c.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の下書きコースは MCP 経由では閲覧できません。")

    is_own_draft = (not c.is_published) and (c.author_id == user.id)

    quiz_info = None
    if c.quiz:
        quiz_info = {
            "id": c.quiz.id,
            "title": c.quiz.title,
            "passing_percentage": c.quiz.passing_percentage,
            "questions_count": len(c.quiz.questions),
        }
        # 本人の下書きコースのみ設問詳細を返却（公開コースの正解漏洩を防止）
        if is_own_draft:
            quiz_info["questions"] = [
                {
                    "id": q.id,
                    "question_text": q.question_text,
                    "question_type": q.question_type or "single",
                    "explanation": q.explanation,
                    "sort_order": q.sort_order,
                    "choices": [
                        {"id": ch.id, "choice_text": ch.choice_text, "is_correct": ch.is_correct}
                        for ch in q.choices
                    ],
                }
                for q in c.quiz.questions
            ]

    lessons_out = []
    for l in sorted(c.lessons, key=lambda x: (x.sort_order, x.id)):
        l_quiz = l.quiz
        lesson_entry = {
            "id": l.id,
            "title": l.title,
            "sort_order": l.sort_order,
            "content_type": l.content_type,
            "content_body": l.content_body,
            "media_url": l.media_url,
            "has_quiz": l_quiz is not None,
            "quiz_is_required": bool(l_quiz.is_required) if l_quiz else False,
            "quiz_question_count": len(l_quiz.questions) if l_quiz else 0,
            "quiz_passing_percentage": l_quiz.passing_percentage if l_quiz else None,
        }
        # 本人の下書きコースのみ単元確認テストの設問・正解を返却（公開コースでの正解漏洩を防止）
        if l_quiz and is_own_draft:
            lesson_entry["lesson_quiz"] = {
                "id": l_quiz.id,
                "title": l_quiz.title,
                "passing_percentage": l_quiz.passing_percentage,
                "is_required": bool(l_quiz.is_required),
                "questions": [
                    {
                        "id": q.id,
                        "question_text": q.question_text,
                        "question_type": q.question_type or "single",
                        "explanation": q.explanation,
                        "sort_order": q.sort_order,
                        "choices": [
                            {"id": ch.id, "choice_text": ch.choice_text, "is_correct": ch.is_correct}
                            for ch in q.choices
                        ],
                    }
                    for q in l_quiz.questions
                ],
            }
        lessons_out.append(lesson_entry)

    return {
        "id": c.id,
        "title": c.title,
        "description": c.description,
        "skill_id": c.skill_id,
        "skill_name": c.skill.name if c.skill else None,
        "difficulty_level": c.difficulty_level,
        "estimated_minutes": c.estimated_minutes,
        "is_published": c.is_published,
        "author_id": c.author_id,
        "lessons": lessons_out,
        "quiz": quiz_info,
    }


def mcp_list_my_drafts(db: Session, user: models.User) -> dict:
    """呼び出し元本人が作成した未公開下書き一覧のみを返却"""
    articles = (
        db.query(models.Article)
        .filter(models.Article.author_id == user.id, models.Article.is_published == False)
        .order_by(models.Article.updated_at.desc())
        .all()
    )
    snippets = (
        db.query(models.CodeSnippet)
        .filter(models.CodeSnippet.author_id == user.id, models.CodeSnippet.is_public == False)
        .order_by(models.CodeSnippet.updated_at.desc())
        .all()
    )
    courses = (
        db.query(models.Course)
        .options(selectinload(models.Course.lessons), joinedload(models.Course.quiz))
        .filter(
            models.Course.author_id == user.id,
            models.Course.is_published == False,
            models.Course.is_archived == False,
        )
        .order_by(models.Course.id.desc())
        .all()
    )
    tracks = []
    if user.role in ("admin", "manager"):
        draft_tracks = (
            db.query(models.LearningTrack)
            .options(selectinload(models.LearningTrack.track_courses))
            .filter(models.LearningTrack.is_published == False)
            .order_by(models.LearningTrack.sort_order.asc(), models.LearningTrack.id.asc())
            .all()
        )
        tracks = [
            {
                "id": t.id,
                "title": t.title,
                "is_published": False,
                "courses_count": len(t.track_courses),
                "target_job_type_id": t.target_job_type_id,
                "sort_order": t.sort_order,
                "review_path": "/admin/courses?tab=tracks",
            }
            for t in draft_tracks
        ]
    return {
        "user": {"id": user.id, "name": user.name, "role": user.role, "is_mentor": bool(user.is_mentor)},
        "articles": [
            {
                "id": a.id,
                "title": a.title,
                "skill_id": a.skill_id,
                "tags": parse_tags_str(a.tags),
                "is_published": False,
                "updated_at": a.updated_at.isoformat(),
            }
            for a in articles
        ],
        "snippets": [
            {
                "id": s.id,
                "title": s.title,
                "filename": s.filename,
                "language": s.language,
                "skill_id": s.skill_id,
                "is_public": False,
                "updated_at": s.updated_at.isoformat(),
            }
            for s in snippets
        ],
        "courses": [
            {
                "id": c.id,
                "title": c.title,
                "skill_id": c.skill_id,
                "difficulty_level": c.difficulty_level,
                "lessons_count": len(c.lessons),
                "has_quiz": c.quiz is not None,
                "is_published": False,
            }
            for c in courses
        ],
        "tracks": tracks,
    }


def mcp_create_article_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpArticleDraftCreate,
) -> dict:
    """技術記事を下書き（is_published=False 強制）で新規作成"""
    article = models.Article(
        title=data.title.strip(),
        content=data.content,
        author_id=user.id,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        is_published=False,  # 絶対ルール：ハードコードで下書き強制
        tags=serialize_tags_list(data.tags),
    )
    db.add(article)
    db.flush()
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_ARTICLE_DRAFT",
            target_entity="article",
            target_id=article.id,
            details=f"MCP created draft article '{article.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(article)
    return {
        "id": article.id,
        "title": article.title,
        "is_published": False,
        "status": "draft",
        "review_path": f"/knowledge/articles/{article.id}",
        "message": "技術記事を下書き（非公開）として保存しました。公開はWeb画面で承認者による確認後に実施してください。",
    }


def mcp_update_article_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    article_id: int,
    data: schemas.McpArticleDraftUpdate,
) -> dict:
    """本人の下書き記事のみ更新（公開済み・他者記事は admin でも MCP では 403 拒否）"""
    article = db.query(models.Article).filter(models.Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="記事が見つかりません。")
    if article.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者の記事は MCP 経由では更新できません。")
    if article.is_published:
        raise HTTPException(status_code=403, detail="公開済みの記事は MCP 経由では更新できません。Web画面から編集してください。")

    if data.title is not None:
        article.title = data.title.strip()
    if data.content is not None:
        article.content = data.content
    if data.skill_id is not None:
        article.skill_id = data.skill_id if data.skill_id > 0 else None
    if data.tags is not None:
        article.tags = serialize_tags_list(data.tags)
    article.is_published = False  # 二重ロック
    article.updated_at = utc_now()

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPDATE_ARTICLE_DRAFT",
            target_entity="article",
            target_id=article.id,
            details=f"MCP updated draft article '{article.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(article)
    return {
        "id": article.id,
        "title": article.title,
        "is_published": False,
        "status": "draft",
        "review_path": f"/knowledge/articles/{article.id}",
        "message": "下書き記事を更新しました（非公開のまま維持されています）。",
    }


def mcp_create_snippet_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpSnippetDraftCreate,
) -> dict:
    """コードスニペットを非公開（is_public=False 強制）で新規作成"""
    snippet = models.CodeSnippet(
        title=data.title.strip(),
        description=data.description,
        filename=data.filename.strip(),
        language=data.language.strip().lower(),
        code_content=data.code_content,
        author_id=user.id,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        is_public=False,  # 絶対ルール：ハードコードで非公開強制
    )
    db.add(snippet)
    db.flush()
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_SNIPPET_DRAFT",
            target_entity="code_snippet",
            target_id=snippet.id,
            details=f"MCP created private snippet '{snippet.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(snippet)
    return {
        "id": snippet.id,
        "title": snippet.title,
        "filename": snippet.filename,
        "language": snippet.language,
        "is_public": False,
        "status": "private_draft",
        "review_path": "/admin/reviews",
        "message": "コードスニペットを非公開（下書き）として保存しました。公開はWeb画面で承認者による確認後に実施してください。",
    }


def mcp_update_snippet_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    snippet_id: int,
    data: schemas.McpSnippetDraftUpdate,
) -> dict:
    """本人の非公開スニペットのみ更新（公開済み・他者スニペットは admin でも MCP では 403 拒否）"""
    snippet = db.query(models.CodeSnippet).filter(models.CodeSnippet.id == snippet_id).first()
    if not snippet:
        raise HTTPException(status_code=404, detail="スニペットが見つかりません。")
    if snippet.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者のスニペットは MCP 経由では更新できません。")
    if snippet.is_public:
        raise HTTPException(status_code=403, detail="公開済みのスニペットは MCP 経由では更新できません。Web画面から編集してください。")

    if data.title is not None:
        snippet.title = data.title.strip()
    if data.description is not None:
        snippet.description = data.description
    if data.filename is not None:
        snippet.filename = data.filename.strip()
    if data.language is not None:
        snippet.language = data.language.strip().lower()
    if data.code_content is not None:
        snippet.code_content = data.code_content
    if data.skill_id is not None:
        snippet.skill_id = data.skill_id if data.skill_id > 0 else None
    snippet.is_public = False  # 二重ロック
    snippet.updated_at = utc_now()

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPDATE_SNIPPET_DRAFT",
            target_entity="code_snippet",
            target_id=snippet.id,
            details=f"MCP updated private snippet '{snippet.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(snippet)
    return {
        "id": snippet.id,
        "title": snippet.title,
        "is_public": False,
        "status": "private_draft",
        "message": "非公開スニペットを更新しました（非公開のまま維持されています）。",
    }


def mcp_create_course_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpCourseDraftCreate,
) -> dict:
    """学習コースを下書き（is_published=False 強制）で新規作成（既存CMS権限: creator/manager/admin/is_mentor）"""
    check_cms_permission(user)

    course = models.Course(
        title=data.title.strip(),
        description=data.description,
        skill_id=data.skill_id if data.skill_id and data.skill_id > 0 else None,
        difficulty_level=data.difficulty_level or "intermediate",
        estimated_minutes=max(5, int(data.estimated_minutes or 30)),
        sort_order=0,
        is_published=False,  # 絶対ルール：ハードコードで下書き強制
        is_archived=False,
        author_id=user.id,
    )
    db.add(course)
    db.flush()

    if data.track_id:
        track = db.query(models.LearningTrack).filter(models.LearningTrack.id == data.track_id).first()
        if not track:
            raise HTTPException(status_code=404, detail="指定されたラーニングトラックが見つかりません。")
        max_order = (
            db.query(models.LearningTrackCourse)
            .filter(models.LearningTrackCourse.track_id == track.id)
            .count()
        )
        db.add(
            models.LearningTrackCourse(
                track_id=track.id,
                course_id=course.id,
                sort_order=max_order + 1,
            )
        )

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_COURSE_DRAFT",
            target_entity="course",
            target_id=course.id,
            details=f"MCP created draft course '{course.title}' (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(course)
    return {
        "id": course.id,
        "title": course.title,
        "is_published": False,
        "status": "draft",
        "review_path": f"/admin/courses/{course.id}/edit",
        "message": "学習コースを下書き（非公開）として作成しました。単元やクイズを追加後、Web画面で承認・公開してください。",
    }


def _assert_own_draft_course_for_mcp(db: Session, user: models.User, course_id: int) -> models.Course:
    check_cms_permission(user)
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="コースが見つかりません。")
    if course.author_id != user.id:
        raise HTTPException(status_code=403, detail="他者のコースは MCP 経由では編集できません。")
    if course.is_published or course.is_archived:
        raise HTTPException(status_code=403, detail="公開済みまたはアーカイブ済みのコースは MCP 経由では編集できません。")
    return course


def mcp_add_lesson_to_course_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    course_id: int,
    data: schemas.McpLessonDraftCreate,
) -> dict:
    """本人の下書きコースへ単元を追加（公開済み・他者コースは 403 拒否）"""
    course = _assert_own_draft_course_for_mcp(db, user, course_id)

    sort_order = data.sort_order
    if sort_order is None:
        existing_cnt = db.query(models.Lesson).filter(models.Lesson.course_id == course.id).count()
        sort_order = existing_cnt + 1

    lesson = models.Lesson(
        course_id=course.id,
        title=data.title.strip(),
        sort_order=sort_order,
        content_type=data.content_type or "markdown",
        content_body=data.content_body,
        media_url=data.media_url,
        is_published=True,  # 単元自体はコース公開時に表示される構成（コース自体が is_published=False で保護）
    )
    db.add(lesson)
    db.flush()
    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_ADD_LESSON_DRAFT",
            target_entity="lesson",
            target_id=lesson.id,
            details=f"MCP added lesson '{lesson.title}' to draft course {course.id} (token={token.token_prefix})",
        )
    )
    db.commit()
    db.refresh(lesson)
    return {
        "id": lesson.id,
        "course_id": course.id,
        "title": lesson.title,
        "sort_order": lesson.sort_order,
        "course_is_published": False,
        "message": "下書きコースに単元を追加しました。",
    }


def mcp_upsert_quiz_for_course_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    course_id: int,
    data: schemas.McpQuizDraftUpsert,
) -> dict:
    """本人の下書きコースへ修了クイズを設定・更新（公開済み・他者コースは 403 拒否）"""
    from app.services.shared.quiz import validate_quiz_payload

    course = _assert_own_draft_course_for_mcp(db, user, course_id)
    clean_title = validate_quiz_payload(data.title, data.passing_percentage, data.questions)

    quiz = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course.id).first()
    if quiz:
        quiz.title = clean_title
        quiz.passing_percentage = int(data.passing_percentage)
        # 既存設問を置換
        for old_q in list(quiz.questions):
            db.delete(old_q)
        db.flush()
    else:
        quiz = models.CourseQuiz(
            course_id=course.id,
            title=clean_title,
            passing_percentage=int(data.passing_percentage),
        )
        db.add(quiz)
        db.flush()

    for q_idx, q_in in enumerate(data.questions, start=1):
        q_row = models.QuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text.strip(),
            question_type=q_in.question_type,
            explanation=q_in.explanation,
            sort_order=q_in.sort_order if q_in.sort_order else q_idx,
        )
        db.add(q_row)
        db.flush()
        for c_idx, ch_in in enumerate(q_in.choices, start=1):
            db.add(
                models.QuizChoice(
                    question_id=q_row.id,
                    choice_text=ch_in.choice_text.strip(),
                    is_correct=bool(ch_in.is_correct),
                    sort_order=ch_in.sort_order if ch_in.sort_order else c_idx,
                )
            )

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPSERT_QUIZ_DRAFT",
            target_entity="course_quiz",
            target_id=course.id,
            details=f"MCP upserted quiz '{quiz.title}' ({len(data.questions)} questions) for draft course {course.id} (token={token.token_prefix})",
        )
    )
    db.commit()
    return {
        "quiz_id": quiz.id,
        "course_id": course.id,
        "title": quiz.title,
        "passing_percentage": quiz.passing_percentage,
        "questions_count": len(data.questions),
        "course_is_published": False,
        "message": "下書きコースに修了クイズを設定しました。",
    }


def mcp_upsert_lesson_quiz_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    lesson_id: int,
    data: schemas.McpLessonQuizDraftUpsert,
) -> dict:
    """本人の下書きコース配下の単元へ確認テストを設定・更新（公開済み・アーカイブ・他者コースは 403 拒否）"""
    from app.services.shared.quiz import validate_quiz_payload

    check_cms_permission(user)
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = _assert_own_draft_course_for_mcp(db, user, lesson.course_id)
    clean_title = validate_quiz_payload(data.title, data.passing_percentage, data.questions)

    quiz = db.query(models.LessonQuiz).filter(models.LessonQuiz.lesson_id == lesson.id).first()
    if quiz:
        quiz.title = clean_title
        quiz.passing_percentage = int(data.passing_percentage)
        quiz.is_required = bool(data.is_required)
        # SQLite FK未設定環境での子レコード孤児化防止のため ORM カスケードで削除
        for old_q in list(quiz.questions):
            db.delete(old_q)
        db.flush()
    else:
        quiz = models.LessonQuiz(
            lesson_id=lesson.id,
            title=clean_title,
            passing_percentage=int(data.passing_percentage),
            is_required=bool(data.is_required),
        )
        db.add(quiz)
        db.flush()

    for q_idx, q_in in enumerate(data.questions, start=1):
        q_row = models.LessonQuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text.strip(),
            question_type=q_in.question_type,
            explanation=q_in.explanation,
            sort_order=q_in.sort_order if q_in.sort_order else q_idx,
        )
        db.add(q_row)
        db.flush()
        for c_idx, ch_in in enumerate(q_in.choices, start=1):
            db.add(
                models.LessonQuizChoice(
                    question_id=q_row.id,
                    choice_text=ch_in.choice_text.strip(),
                    is_correct=bool(ch_in.is_correct),
                    sort_order=ch_in.sort_order if ch_in.sort_order else c_idx,
                )
            )

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPSERT_LESSON_QUIZ_DRAFT",
            target_entity="lesson_quiz",
            target_id=lesson.id,
            details=(
                f"MCP upserted lesson quiz '{quiz.title}' "
                f"(required={quiz.is_required}, {len(data.questions)} questions) "
                f"for lesson {lesson.id} in draft course {course.id} (token={token.token_prefix})"
            ),
        )
    )
    db.commit()
    return {
        "quiz_id": quiz.id,
        "lesson_id": lesson.id,
        "course_id": course.id,
        "title": quiz.title,
        "passing_percentage": quiz.passing_percentage,
        "is_required": bool(quiz.is_required),
        "questions_count": len(data.questions),
        "course_is_published": False,
        "status": "draft",
        "review_path": f"/admin/courses/{course.id}/edit",
        "message": "下書きコースの単元に確認テストを設定しました。",
    }


def _check_track_mcp_permission(user: models.User) -> None:
    if user.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=403,
            detail="ラーニングトラックの下書き作成・更新権限がありません（管理職または管理者のみ）。",
        )


def _validate_track_job_type(db: Session, job_type_id: Optional[int]) -> Optional[int]:
    if job_type_id is None or job_type_id <= 0:
        return None
    exists = db.query(models.JobType.id).filter(models.JobType.id == job_type_id).first()
    if not exists:
        raise HTTPException(status_code=404, detail="指定された対象職種が見つかりません。")
    return job_type_id


def _dedupe_and_validate_course_ids(db: Session, course_ids: List[int]) -> List[int]:
    deduped_ids: List[int] = []
    seen = set()
    for cid in course_ids:
        if cid not in seen:
            seen.add(cid)
            deduped_ids.append(cid)

    if deduped_ids:
        existing_ids = {
            row[0]
            for row in db.query(models.Course.id).filter(models.Course.id.in_(deduped_ids)).all()
        }
        missing = [cid for cid in deduped_ids if cid not in existing_ids]
        if missing:
            raise HTTPException(
                status_code=404,
                detail=f"指定されたコースが見つかりません (ID: {missing[0]})。",
            )
    return deduped_ids


def mcp_create_track_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    data: schemas.McpTrackDraftCreate,
) -> dict:
    """ラーニングトラックを下書き（is_published=False 強制）で新規作成（admin / manager のみ）"""
    _check_track_mcp_permission(user)

    title = (data.title or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="トラック名を入力してください。")

    dup = db.query(models.LearningTrack).filter(models.LearningTrack.title == title).first()
    if dup:
        raise HTTPException(status_code=409, detail="同名のラーニングトラックが既に存在します。")

    target_job_type_id = _validate_track_job_type(db, data.target_job_type_id)
    deduped_course_ids: List[int] = []
    if data.course_ids is not None:
        deduped_course_ids = _dedupe_and_validate_course_ids(db, data.course_ids)

    description = data.description.strip() if data.description and data.description.strip() else None
    icon_name = (data.icon_name or "").strip() or "code"

    track = models.LearningTrack(
        title=title,
        description=description,
        icon_name=icon_name,
        target_job_type_id=target_job_type_id,
        sort_order=int(data.sort_order or 0),
        is_published=False,  # 絶対ルール：ハードコードで下書き強制
    )
    db.add(track)
    db.flush()

    for idx, cid in enumerate(deduped_course_ids, start=1):
        db.add(
            models.LearningTrackCourse(
                track_id=track.id,
                course_id=cid,
                sort_order=idx,
            )
        )

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_CREATE_TRACK_DRAFT",
            target_entity="learning_track",
            target_id=track.id,
            details=(
                f"MCP created draft learning track '{track.title}' "
                f"(courses={len(deduped_course_ids)}, token={token.token_prefix})"
            ),
        )
    )
    db.commit()
    db.refresh(track)
    return {
        "id": track.id,
        "title": track.title,
        "description": track.description,
        "icon_name": track.icon_name,
        "target_job_type_id": track.target_job_type_id,
        "sort_order": track.sort_order,
        "is_published": False,
        "status": "draft",
        "courses_count": len(deduped_course_ids),
        "course_ids": deduped_course_ids,
        "review_path": "/admin/courses?tab=tracks",
        "message": "ラーニングトラックを下書き（非公開）として作成しました。Web画面で内容を確認後に公開してください。",
    }


def mcp_update_track_draft(
    db: Session,
    user: models.User,
    token: models.UserApiToken,
    track_id: int,
    data: schemas.McpTrackDraftUpdate,
) -> dict:
    """未公開ラーニングトラックのみ更新（公開済みは 403 遮断・admin / manager のみ）"""
    _check_track_mcp_permission(user)

    track = (
        db.query(models.LearningTrack)
        .options(selectinload(models.LearningTrack.track_courses))
        .filter(models.LearningTrack.id == track_id)
        .first()
    )
    if not track:
        raise HTTPException(status_code=404, detail="ラーニングトラックが見つかりません。")
    if track.is_published:
        raise HTTPException(
            status_code=403,
            detail="公開済みのラーニングトラックは MCP 経由では更新できません。Web画面から編集してください。",
        )

    if data.title is not None:
        new_title = data.title.strip()
        if not new_title:
            raise HTTPException(status_code=400, detail="トラック名を入力してください。")
        dup = (
            db.query(models.LearningTrack)
            .filter(models.LearningTrack.title == new_title, models.LearningTrack.id != track_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail="同名のラーニングトラックが既に存在します。")
        track.title = new_title

    if "description" in data.model_fields_set:
        track.description = data.description.strip() if data.description and data.description.strip() else None
    if data.icon_name is not None:
        track.icon_name = data.icon_name.strip() or "code"
    if "target_job_type_id" in data.model_fields_set:
        track.target_job_type_id = _validate_track_job_type(db, data.target_job_type_id)
    if data.sort_order is not None:
        track.sort_order = int(data.sort_order)

    if data.course_ids is not None:
        deduped_course_ids = _dedupe_and_validate_course_ids(db, data.course_ids)
        # SQLite FK未設定環境での子レコード孤児化防止のため ORM カスケードで削除
        for old_assoc in list(track.track_courses):
            db.delete(old_assoc)
        db.flush()
        for idx, cid in enumerate(deduped_course_ids, start=1):
            db.add(
                models.LearningTrackCourse(
                    track_id=track.id,
                    course_id=cid,
                    sort_order=idx,
                )
            )
        final_course_ids = deduped_course_ids
    else:
        final_course_ids = [
            assoc.course_id
            for assoc in sorted(track.track_courses, key=lambda x: (x.sort_order, x.id))
        ]

    track.is_published = False  # 二重ロック

    db.add(
        models.AuditLog(
            operator_id=user.id,
            action="MCP_UPDATE_TRACK_DRAFT",
            target_entity="learning_track",
            target_id=track.id,
            details=(
                f"MCP updated draft learning track '{track.title}' "
                f"(courses={len(final_course_ids)}, token={token.token_prefix})"
            ),
        )
    )
    db.commit()
    db.refresh(track)
    return {
        "id": track.id,
        "title": track.title,
        "description": track.description,
        "icon_name": track.icon_name,
        "target_job_type_id": track.target_job_type_id,
        "sort_order": track.sort_order,
        "is_published": False,
        "status": "draft",
        "courses_count": len(final_course_ids),
        "course_ids": final_course_ids,
        "review_path": "/admin/courses?tab=tracks",
        "message": "下書きラーニングトラックを更新しました（非公開のまま維持されています）。",
    }
