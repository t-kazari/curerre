from datetime import datetime, timedelta
from typing import Dict, List
from fastapi import HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas



def get_analytics_summary(db: Session) -> schemas.AnalyticsSummaryResponse:
    users = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            selectinload(models.User.user_skills),
        )
        .all()
    )
    skills = db.query(models.Skill).options(joinedload(models.Skill.category)).all()
    job_types = db.query(models.JobType).options(selectinload(models.JobType.benchmarks)).all()

    total_employees = len(users)
    total_mentors = sum(1 for u in users if u.is_mentor)
    total_gratitude_badges = db.query(models.MentorGratitude).count()

    # 1. スキル分布集計
    skill_distributions = []
    user_skills = db.query(models.UserSkill).all()
    skill_user_map: Dict[int, List[models.UserSkill]] = {}
    for us in user_skills:
        skill_user_map.setdefault(us.skill_id, []).append(us)

    for s in skills:
        us_list = skill_user_map.get(s.id, [])
        level_counts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        # 未登録者はLv.1扱い
        registered_uids = {us.user_id for us in us_list}
        unregistered_count = total_employees - len(registered_uids)
        level_counts[1] += unregistered_count

        total_lvl = 1 * unregistered_count
        for us in us_list:
            level_counts[us.level] = level_counts.get(us.level, 0) + 1
            total_lvl += us.level

        avg_lvl = round(total_lvl / total_employees, 2) if total_employees > 0 else 1.0
        skill_distributions.append(
            schemas.SkillDistribution(
                skill_name=s.name,
                category_name=s.category.name if s.category else "",
                avg_level=avg_lvl,
                level_counts=level_counts,
            )
        )

    # 2. 職種別充足率（Capability Readiness）集計
    job_capabilities = []
    for jt in job_types:
        aspiring_users = [u for u in users if u.target_job_type_id == jt.id]
        aspiring_count = len(aspiring_users)

        if aspiring_count == 0 or not jt.benchmarks:
            avg_readiness = 0.0
        else:
            total_readiness = 0.0
            for u in aspiring_users:
                u_skill_map = {us.skill_id: us.level for us in u.user_skills}
                bench_scores = []
                for bm in jt.benchmarks:
                    current_lvl = u_skill_map.get(bm.skill_id, 1)
                    # 目標Lvに対する比率（最大100%）
                    ratio = min(1.0, current_lvl / bm.target_level)
                    bench_scores.append(ratio)
                user_readiness = (sum(bench_scores) / len(bench_scores)) * 100 if bench_scores else 0
                total_readiness += user_readiness
            avg_readiness = round(total_readiness / aspiring_count, 1)

        job_capabilities.append(
            schemas.JobTypeCapability(
                job_type_name=jt.name,
                aspiring_count=aspiring_count,
                avg_readiness_pct=avg_readiness,
            )
        )

    # 3. 部署別スキル平均（カテゴリ別）
    dept_map: Dict[str, Dict[str, List[int]]] = {}
    for u in users:
        dept = u.department or "未配属"
        dept_map.setdefault(dept, {})
        for s in skills:
            cat_name = s.category.name if s.category else "その他"
            us = next((x for x in u.user_skills if x.skill_id == s.id), None)
            lvl = us.level if us else 1
            dept_map[dept].setdefault(cat_name, []).append(lvl)

    dept_skill_averages: Dict[str, Dict[str, float]] = {}
    for dept, cats in dept_map.items():
        dept_skill_averages[dept] = {}
        for cat_name, lvls in cats.items():
            dept_skill_averages[dept][cat_name] = round(sum(lvls) / len(lvls), 2) if lvls else 1.0

    return schemas.AnalyticsSummaryResponse(
        total_employees=total_employees,
        total_mentors=total_mentors,
        total_gratitude_badges=total_gratitude_badges,
        skill_distributions=skill_distributions,
        job_capabilities=job_capabilities,
        department_skill_averages=dept_skill_averages,
    )


def get_analytics_dashboard(db: Session) -> schemas.AnalyticsDashboardResponse:
    # --- 1. 組織・スキル分析 (OrganizationAnalytics) ---
    users = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            selectinload(models.User.user_skills),
        )
        .all()
    )
    skills = db.query(models.Skill).options(joinedload(models.Skill.category)).all()
    job_types = db.query(models.JobType).options(selectinload(models.JobType.benchmarks)).all()

    total_employees = len(users)
    total_mentors = sum(1 for u in users if u.is_mentor)
    total_gratitude_badges = db.query(models.MentorGratitude).count()

    # スキル分布集計
    skill_distributions = []
    user_skills = db.query(models.UserSkill).all()
    skill_user_map: Dict[int, List[models.UserSkill]] = {}
    for us in user_skills:
        skill_user_map.setdefault(us.skill_id, []).append(us)

    for s in skills:
        us_list = skill_user_map.get(s.id, [])
        level_counts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        registered_uids = {us.user_id for us in us_list}
        unregistered_count = total_employees - len(registered_uids)
        level_counts[1] += unregistered_count

        total_lvl = 1 * unregistered_count
        for us in us_list:
            level_counts[us.level] = level_counts.get(us.level, 0) + 1
            total_lvl += us.level

        avg_lvl = round(total_lvl / total_employees, 2) if total_employees > 0 else 1.0
        skill_distributions.append(
            schemas.SkillDistribution(
                skill_name=s.name,
                category_name=s.category.name if s.category else "",
                avg_level=avg_lvl,
                level_counts=level_counts,
            )
        )

    # 職種別充足率集計
    user_readiness_map: Dict[int, float] = {}
    job_capabilities = []
    for jt in job_types:
        aspiring_users = [u for u in users if u.target_job_type_id == jt.id]
        aspiring_count = len(aspiring_users)

        if aspiring_count == 0 or not jt.benchmarks:
            avg_readiness = 0.0
        else:
            total_readiness = 0.0
            for u in aspiring_users:
                u_skill_map = {us.skill_id: us.level for us in u.user_skills}
                bench_scores = []
                for bm in jt.benchmarks:
                    current_lvl = u_skill_map.get(bm.skill_id, 1)
                    ratio = min(1.0, current_lvl / bm.target_level)
                    bench_scores.append(ratio)
                u_rd = (sum(bench_scores) / len(bench_scores)) * 100 if bench_scores else 0.0
                user_readiness_map[u.id] = u_rd
                total_readiness += u_rd
            avg_readiness = round(total_readiness / aspiring_count, 1)

        job_capabilities.append(
            schemas.JobTypeCapability(
                job_type_name=jt.name,
                aspiring_count=aspiring_count,
                avg_readiness_pct=avg_readiness,
            )
        )

    # 部署別スキル平均 & 部署別充足率
    dept_users_map: Dict[str, List[models.User]] = {}
    dept_map: Dict[str, Dict[str, List[int]]] = {}
    for u in users:
        dept = u.department or "未配属"
        dept_users_map.setdefault(dept, []).append(u)
        dept_map.setdefault(dept, {})
        for s in skills:
            cat_name = s.category.name if s.category else "その他"
            us = next((x for x in u.user_skills if x.skill_id == s.id), None)
            lvl = us.level if us else 1
            dept_map[dept].setdefault(cat_name, []).append(lvl)

    dept_skill_averages: Dict[str, Dict[str, float]] = {}
    for dept, cats in dept_map.items():
        dept_skill_averages[dept] = {}
        for cat_name, lvls in cats.items():
            dept_skill_averages[dept][cat_name] = round(sum(lvls) / len(lvls), 2) if lvls else 1.0

    department_readiness: List[schemas.DepartmentReadiness] = []
    for dept, d_users in dept_users_map.items():
        readiness_values = [user_readiness_map.get(u.id, 0.0) for u in d_users if u.target_job_type_id is not None]
        avg_dept_rd = round(sum(readiness_values) / len(readiness_values), 1) if readiness_values else 0.0
        department_readiness.append(
            schemas.DepartmentReadiness(
                department_name=dept,
                member_count=len(d_users),
                avg_readiness_pct=avg_dept_rd,
                category_averages=dept_skill_averages.get(dept, {}),
            )
        )
    department_readiness.sort(key=lambda x: x.member_count, reverse=True)

    org_analytics = schemas.OrganizationAnalytics(
        total_employees=total_employees,
        total_mentors=total_mentors,
        total_gratitude_badges=total_gratitude_badges,
        skill_distributions=skill_distributions,
        job_capabilities=job_capabilities,
        department_readiness=department_readiness,
        department_skill_averages=dept_skill_averages,
    )

    # --- 2. 学習・LMS分析 (LearningAnalytics) ---
    all_course_progress = db.query(models.UserCourseProgress).all()
    total_enrollments = len(all_course_progress)
    total_completions = sum(1 for p in all_course_progress if p.status == "completed")
    overall_completion_rate_pct = round((total_completions / total_enrollments) * 100, 1) if total_enrollments > 0 else 0.0
    total_badges_earned = db.query(models.UserBadge).count()

    courses = (
        db.query(models.Course)
        .options(
            selectinload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.user_progresses),
            joinedload(models.Course.badge),
            joinedload(models.Course.skill),
        )
        .filter(models.Course.is_archived == False)
        .all()
    )

    badge_earned_counts: Dict[int, int] = {}
    user_badges = db.query(models.UserBadge).all()
    for ub in user_badges:
        badge_earned_counts[ub.badge_id] = badge_earned_counts.get(ub.badge_id, 0) + 1

    course_rankings: List[schemas.CourseLearningAnalytics] = []
    course_completion_pct_map: Dict[int, float] = {}

    for c in courses:
        c_enrolled = len(c.user_progresses)
        c_completed = sum(1 for p in c.user_progresses if p.status == "completed")
        c_rate = round((c_completed / c_enrolled) * 100, 1) if c_enrolled > 0 else 0.0
        course_completion_pct_map[c.id] = c_rate

        track_title = c.track_associations[0].track.title if c.track_associations and c.track_associations[0].track else "単体コース"
        b_count = badge_earned_counts.get(c.badge.id, 0) if c.badge else 0

        course_rankings.append(
            schemas.CourseLearningAnalytics(
                course_id=c.id,
                course_title=c.title,
                track_title=track_title,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                enrolled_count=c_enrolled,
                completed_count=c_completed,
                completion_rate_pct=c_rate,
                badge_name=c.badge.name if c.badge else None,
                badge_awarded_count=b_count,
            )
        )
    course_rankings.sort(key=lambda x: (x.enrolled_count, x.completed_count), reverse=True)

    tracks = (
        db.query(models.LearningTrack)
        .options(
            selectinload(models.LearningTrack.track_courses)
        )
        .filter(models.LearningTrack.is_published == True)
        .all()
    )
    track_analytics: List[schemas.LearningTrackAnalytics] = []
    for t in tracks:
        c_ids = [tc.course_id for tc in t.track_courses]
        c_rates = [course_completion_pct_map.get(cid, 0.0) for cid in c_ids]
        avg_track_rate = round(sum(c_rates) / len(c_rates), 1) if c_rates else 0.0
        track_analytics.append(
            schemas.LearningTrackAnalytics(
                track_id=t.id,
                track_title=t.title,
                courses_count=len(c_ids),
                avg_completion_pct=avg_track_rate,
            )
        )

    learning_analytics = schemas.LearningAnalytics(
        total_enrollments=total_enrollments,
        total_completions=total_completions,
        overall_completion_rate_pct=overall_completion_rate_pct,
        total_badges_earned=total_badges_earned,
        course_rankings=course_rankings,
        track_analytics=track_analytics,
    )

    # --- 3. ナレッジ・社内表彰分析 (KnowledgeAnalytics) ---
    articles = (
        db.query(models.Article)
        .options(
            joinedload(models.Article.author),
            joinedload(models.Article.skill),
            selectinload(models.Article.likes),
        )
        .filter(models.Article.is_published == True)
        .all()
    )
    snippets = (
        db.query(models.CodeSnippet)
        .filter(models.CodeSnippet.is_public == True)
        .all()
    )

    total_articles = len(articles)
    total_snippets = len(snippets)
    article_effective_likes: Dict[int, int] = {
        a.id: max(a.likes_count or 0, len(a.likes)) for a in articles
    }
    total_likes = sum(article_effective_likes.values())
    total_views = sum(a.views_count for a in articles)

    # ユーザーごとのナレッジ集計
    user_article_count: Dict[int, int] = {}
    user_views_count: Dict[int, int] = {}
    user_likes_received: Dict[int, int] = {}
    for a in articles:
        effective_likes = article_effective_likes[a.id]
        user_article_count[a.author_id] = user_article_count.get(a.author_id, 0) + 1
        user_views_count[a.author_id] = user_views_count.get(a.author_id, 0) + a.views_count
        user_likes_received[a.author_id] = user_likes_received.get(a.author_id, 0) + effective_likes

    user_snippet_count: Dict[int, int] = {}
    for s in snippets:
        user_snippet_count[s.author_id] = user_snippet_count.get(s.author_id, 0) + 1

    contributors: List[schemas.KnowledgeContributor] = []
    for u in users:
        art_count = user_article_count.get(u.id, 0)
        snip_count = user_snippet_count.get(u.id, 0)
        likes_rec = user_likes_received.get(u.id, 0)
        views_rec = user_views_count.get(u.id, 0)
        score = (art_count * 10) + (likes_rec * 2) + (snip_count * 5)
        
        contributors.append(
            schemas.KnowledgeContributor(
                user_id=u.id,
                name=u.name,
                department=u.department,
                role=u.role,
                articles_count=art_count,
                snippets_count=snip_count,
                likes_received=likes_rec,
                views_received=views_rec,
                contribution_score=score,
                rank=0,
            )
        )

    contributors.sort(
        key=lambda x: (x.contribution_score, x.likes_received, x.articles_count, x.views_received),
        reverse=True
    )
    for idx, c in enumerate(contributors):
        c.rank = idx + 1

    popular_articles_sorted = sorted(
        articles,
        key=lambda a: (article_effective_likes[a.id], a.views_count),
        reverse=True,
    )[:10]
    popular_articles = [
        schemas.KnowledgeArticlePopular(
            id=a.id,
            title=a.title,
            author_name=a.author.name if a.author else "不明",
            skill_name=a.skill.name if a.skill else None,
            likes_count=article_effective_likes[a.id],
            views_count=a.views_count,
            created_at=a.created_at,
        )
        for a in popular_articles_sorted
    ]

    mvp_author_user = max(contributors, key=lambda c: c.articles_count) if any(c.articles_count > 0 for c in contributors) else None
    mvp_likes_user = max(contributors, key=lambda c: c.likes_received) if any(c.likes_received > 0 for c in contributors) else None
    mvp_snippet_user = max(contributors, key=lambda c: c.snippets_count) if any(c.snippets_count > 0 for c in contributors) else None

    knowledge_analytics = schemas.KnowledgeAnalytics(
        total_articles=total_articles,
        total_snippets=total_snippets,
        total_likes=total_likes,
        total_views=total_views,
        top_contributors=contributors,
        popular_articles=popular_articles,
        mvp_author_name=mvp_author_user.name if mvp_author_user else None,
        mvp_likes_name=mvp_likes_user.name if mvp_likes_user else None,
        mvp_snippet_name=mvp_snippet_user.name if mvp_snippet_user else None,
    )

    return schemas.AnalyticsDashboardResponse(
        organization=org_analytics,
        learning=learning_analytics,
        knowledge=knowledge_analytics,
    )


def _require_analytics_viewer(db: Session, viewer_id: int) -> None:
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(
            status_code=403,
            detail="アナリティクス閲覧権限がありません（管理職または管理者のみ）",
        )


def get_analytics_summary_for_viewer(db: Session, viewer_id: int) -> schemas.AnalyticsSummaryResponse:
    _require_analytics_viewer(db, viewer_id)
    return get_analytics_summary(db)


def get_analytics_dashboard_for_viewer(db: Session, viewer_id: int) -> schemas.AnalyticsDashboardResponse:
    _require_analytics_viewer(db, viewer_id)
    return get_analytics_dashboard(db)
