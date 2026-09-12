from typing import List, Optional, Dict
from datetime import datetime
import re
from fastapi import HTTPException
from sqlalchemy import or_, desc, asc
from sqlalchemy.orm import Session, joinedload, selectinload
from . import models, schemas


def calculate_and_save_user_skill(db: Session, user_id: int, skill_id: int) -> models.UserSkill:
    # ユーザーがこのスキルでチェックしたアイテム群
    checked_items = (
        db.query(models.SkillItem)
        .join(models.UserSkillItem, models.UserSkillItem.skill_item_id == models.SkillItem.id)
        .filter(
            models.UserSkillItem.user_id == user_id,
            models.SkillItem.skill_id == skill_id,
        )
        .all()
    )
    total_point = sum(item.point for item in checked_items)

    # 閾値を取得
    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )

    level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= total_point:
                level = th.level
    else:
        # デフォルトフォールバック
        if total_point >= 101:
            level = 5
        elif total_point >= 61:
            level = 4
        elif total_point >= 31:
            level = 3
        elif total_point >= 11:
            level = 2
        else:
            level = 1

    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )

    prev_level = user_skill.level if user_skill else 1
    prev_point = user_skill.total_point if user_skill else 0

    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=total_point,
            level=level,
        )
        db.add(user_skill)
    else:
        user_skill.total_point = total_point
        user_skill.level = level

    # スキルレベルまたはポイントに変動があった場合、履歴テーブルに追記
    if prev_level != level or prev_point != total_point:
        history = models.UserSkillHistory(
            user_id=user_id,
            skill_id=skill_id,
            previous_level=prev_level,
            new_level=level,
            previous_point=prev_point,
            new_point=total_point,
        )
        db.add(history)

    db.commit()
    db.refresh(user_skill)
    return user_skill


def check_access_permission(db: Session, target_user_id: int, viewer_user_id: int) -> bool:
    if target_user_id == viewer_user_id:
        return True

    viewer = db.query(models.User).filter(models.User.id == viewer_user_id).first()
    if not viewer:
        return False

    # 管理者および管理職は全ユーザーの詳細を閲覧可能
    if viewer.role in ["admin", "manager"]:
        return True

    # viewerがtargetの上司関係にあるか確認
    is_supervisor = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == target_user_id,
            models.UserSupervisor.supervisor_id == viewer_user_id,
        )
        .first()
    )
    if is_supervisor:
        return True

    return False


def get_user_profile(db: Session, target_user_id: int, viewer_user_id: int) -> Optional[schemas.UserPublicProfile]:
    # Eager Loading による N+1 クエリ解消
    target_user = (
        db.query(models.User)
        .options(
            joinedload(models.User.target_job_type),
            joinedload(models.User.user_certifications).joinedload(models.UserCertification.certification),
            joinedload(models.User.supervisors).joinedload(models.UserSupervisor.supervisor),
            joinedload(models.User.subordinates).joinedload(models.UserSupervisor.subordinate),
            joinedload(models.User.received_gratitudes).joinedload(models.MentorGratitude.sender),
            joinedload(models.User.earned_badges).joinedload(models.UserBadge.badge),
            selectinload(models.User.user_skills),
        )
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target_user:
        return None

    has_full_access = check_access_permission(db, target_user_id, viewer_user_id)

    # 資格情報
    certifications = []
    for uc in target_user.user_certifications:
        certifications.append(
            schemas.UserCertificationResponse(
                id=uc.id,
                certification_id=uc.certification_id,
                name=uc.certification.name,
                issuer=uc.certification.issuer,
                acquired_date=uc.acquired_date,
            )
        )

    # スキルサマリを一括ロード
    all_skills = (
        db.query(models.Skill)
        .options(
            joinedload(models.Skill.category),
            selectinload(models.Skill.items),
        )
        .all()
    )
    user_skills_dict = {us.skill_id: us for us in target_user.user_skills}
    checked_items_set = {
        usi.skill_item_id
        for usi in db.query(models.UserSkillItem).filter(models.UserSkillItem.user_id == target_user_id).all()
    }

    skills_summary = []
    for skill in all_skills:
        us = user_skills_dict.get(skill.id)
        level = us.level if us else 1
        total_point = us.total_point if us else 0

        skill_item_ids = [item.id for item in skill.items]
        user_checked = [iid for iid in skill_item_ids if iid in checked_items_set]

        skills_summary.append(
            schemas.UserSkillSummary(
                skill_id=skill.id,
                skill_name=skill.name,
                category_id=skill.category_id,
                category_name=skill.category.name if skill.category else "",
                level=level,
                # フルアクセス権がある場合のみ生データと素点を開示
                total_point=total_point if has_full_access else None,
                checked_item_ids=user_checked if has_full_access else None,
            )
        )

    # 上司・部下一覧
    supervisors = []
    for rel in target_user.supervisors:
        sup = rel.supervisor
        supervisors.append(
            schemas.SupervisorSimpleResponse(
                id=sup.id, name=sup.name, email=sup.email, department=sup.department, role=sup.role, is_mentor=sup.is_mentor
            )
        )

    subordinates = []
    for rel in target_user.subordinates:
        sub = rel.subordinate
        subordinates.append(
            schemas.SupervisorSimpleResponse(
                id=sub.id, name=sub.name, email=sub.email, department=sub.department, role=sub.role, is_mentor=sub.is_mentor
            )
        )

    # 感謝バッジ一覧
    gratitudes = []
    for g in target_user.received_gratitudes:
        gratitudes.append(
            schemas.MentorGratitudeResponse(
                id=g.id,
                sender_id=g.sender_id,
                sender_name=g.sender.name if g.sender else "匿名社員",
                mentor_id=g.mentor_id,
                badge_type=g.badge_type,
                message=g.message,
                created_at=g.created_at,
            )
        )

    # 認定バッジ一覧
    badges = []
    for ub in target_user.earned_badges:
        if ub.badge:
            badges.append(
                schemas.UserBadgeResponse(
                    id=ub.id,
                    badge_id=ub.badge_id,
                    badge=schemas.BadgeResponse.from_orm(ub.badge),
                    earned_at=ub.earned_at,
                )
            )

    return schemas.UserPublicProfile(
        id=target_user.id,
        name=target_user.name,
        email=target_user.email,
        role=target_user.role,
        department=target_user.department,
        target_job_type_id=target_user.target_job_type_id,
        target_job_type_name=target_user.target_job_type.name if target_user.target_job_type else None,
        target_career_notes=target_user.target_career_notes,
        is_mentor=target_user.is_mentor,
        teams_id=target_user.teams_id,
        certifications=certifications,
        skills=skills_summary,
        has_full_access=has_full_access,
        supervisors=supervisors,
        subordinates=subordinates,
        received_gratitudes=gratitudes,
        earned_badges=badges,
    )


def record_audit_log(
    db: Session,
    operator_id: Optional[int],
    action: str,
    target_entity: str,
    target_id: Optional[int],
    details: Optional[str] = None,
):
    log = models.AuditLog(
        operator_id=operator_id,
        action=action,
        target_entity=target_entity,
        target_id=target_id,
        details=details,
    )
    db.add(log)
    db.commit()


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
    total_likes = db.query(models.ArticleLike).count()
    total_views = sum(a.views_count for a in articles)

    # ユーザーごとのナレッジ集計
    user_article_count: Dict[int, int] = {}
    user_views_count: Dict[int, int] = {}
    user_likes_received: Dict[int, int] = {}
    for a in articles:
        user_article_count[a.author_id] = user_article_count.get(a.author_id, 0) + 1
        user_views_count[a.author_id] = user_views_count.get(a.author_id, 0) + a.views_count
        user_likes_received[a.author_id] = user_likes_received.get(a.author_id, 0) + len(a.likes)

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

    popular_articles_sorted = sorted(articles, key=lambda a: (a.likes_count, a.views_count), reverse=True)[:10]
    popular_articles = [
        schemas.KnowledgeArticlePopular(
            id=a.id,
            title=a.title,
            author_name=a.author.name if a.author else "不明",
            skill_name=a.skill.name if a.skill else None,
            likes_count=a.likes_count,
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


# ==========================================
# Phase 2: LMS 学習機能 CRUD
# ==========================================

def apply_skill_linkage(db: Session, user_id: int, skill_item_id: int) -> Optional[schemas.SkillLevelChangeReport]:
    skill_item = db.query(models.SkillItem).filter(models.SkillItem.id == skill_item_id).first()
    if not skill_item:
        return None

    existing = (
        db.query(models.UserSkillItem)
        .filter(models.UserSkillItem.user_id == user_id, models.UserSkillItem.skill_item_id == skill_item_id)
        .first()
    )
    if existing:
        return None

    # スキルレベル再計算前の値を取得
    curr_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_item.skill_id)
        .first()
    )
    prev_level = curr_skill.level if curr_skill else 1
    prev_point = curr_skill.total_point if curr_skill else 0

    new_user_item = models.UserSkillItem(user_id=user_id, skill_item_id=skill_item_id)
    db.add(new_user_item)
    db.flush()

    updated_skill = calculate_and_save_user_skill(db, user_id, skill_item.skill_id)

    skill_model = db.query(models.Skill).filter(models.Skill.id == skill_item.skill_id).first()
    skill_name = skill_model.name if skill_model else "スキル"

    return schemas.SkillLevelChangeReport(
        skill_id=skill_item.skill_id,
        skill_name=skill_name,
        previous_level=prev_level,
        new_level=updated_skill.level,
        previous_point=prev_point,
        new_point=updated_skill.total_point,
        unlocked_item_title=skill_item.title,
    )


def award_badge(db: Session, user_id: int, badge_id: int) -> Optional[schemas.BadgeResponse]:
    badge = db.query(models.Badge).filter(models.Badge.id == badge_id).first()
    if not badge:
        return None

    existing = (
        db.query(models.UserBadge)
        .filter(models.UserBadge.user_id == user_id, models.UserBadge.badge_id == badge_id)
        .first()
    )
    if existing:
        return schemas.BadgeResponse.model_validate(badge)

    new_ub = models.UserBadge(user_id=user_id, badge_id=badge_id)
    db.add(new_ub)
    db.commit()
    db.refresh(new_ub)

    create_notification(
        db,
        user_id=user_id,
        sender_id=None,
        notification_type="badge_earned",
        title="認定バッジを獲得しました",
        message=f"「{badge.name}」の認定バッジを獲得しました。おめでとうございます！",
        link_url="/",
    )

    return schemas.BadgeResponse.model_validate(badge)


def get_learning_tracks(db: Session, user_id: Optional[int] = None) -> List[schemas.LearningTrackResponse]:
    tracks = (
        db.query(models.LearningTrack)
        .filter(models.LearningTrack.is_published == True)
        .order_by(models.LearningTrack.sort_order.asc())
        .options(
            joinedload(models.LearningTrack.target_job_type),
            selectinload(models.LearningTrack.track_courses).joinedload(models.LearningTrackCourse.course).options(
                joinedload(models.Course.skill),
                joinedload(models.Course.badge),
                joinedload(models.Course.quiz),
                selectinload(models.Course.lessons),
            )
        )
        .all()
    )

    # ユーザーの単元進捗セット
    user_completed_lessons = set()
    user_course_statuses = {}
    if user_id:
        completed_records = (
            db.query(models.UserLessonProgress.lesson_id)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.is_completed == True)
            .all()
        )
        user_completed_lessons = {r[0] for r in completed_records}

        course_prog_records = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id)
            .all()
        )
        user_course_statuses = {cp.course_id: cp.status for cp in course_prog_records}

    result = []
    for t in tracks:
        course_responses = []
        track_completed_courses = 0

        for tc in t.track_courses:
            c = tc.course
            if not c or not c.is_published or c.is_archived:
                continue

            lesson_summaries = []
            comp_count = 0
            for l in c.lessons:
                is_comp = l.id in user_completed_lessons
                if is_comp:
                    comp_count += 1
                lesson_summaries.append(
                    schemas.LessonSummaryResponse(
                        id=l.id,
                        course_id=l.course_id,
                        title=l.title,
                        sort_order=l.sort_order,
                        content_type=l.content_type,
                        is_completed=is_comp,
                    )
                )

            total_lessons = len(c.lessons)
            status = user_course_statuses.get(c.id, "not_started")
            if status == "completed":
                track_completed_courses += 1
            elif comp_count > 0:
                status = "in_progress"

            progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
            if status == "completed":
                progress_pct = 100

            course_responses.append(
                schemas.CourseDetailResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    sort_order=tc.sort_order,
                    lessons=lesson_summaries,
                    has_quiz=c.quiz is not None,
                    passing_percentage=c.quiz.passing_percentage if c.quiz else None,
                    badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
                    user_status=status,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                )
            )

        total_courses = len(course_responses)
        track_progress_pct = int((track_completed_courses / total_courses * 100)) if total_courses > 0 else 0

        result.append(
            schemas.LearningTrackResponse(
                id=t.id,
                title=t.title,
                description=t.description,
                icon_name=t.icon_name or "code",
                target_job_type_id=t.target_job_type_id,
                target_job_type_name=t.target_job_type.name if t.target_job_type else None,
                sort_order=t.sort_order,
                courses=course_responses,
                total_courses_count=total_courses,
                completed_courses_count=track_completed_courses,
                progress_percentage=track_progress_pct,
            )
        )

    # トラックに所属していない独立コース（単体・トピック別コース）の収集
    assigned_course_ids = {
        tc.course_id for tc in db.query(models.LearningTrackCourse.course_id).all()
    }
    unassigned_query = db.query(models.Course).filter(
        models.Course.is_published == True,
        models.Course.is_archived == False,
    )
    if assigned_course_ids:
        unassigned_query = unassigned_query.filter(models.Course.id.notin_(assigned_course_ids))

    unassigned_courses = (
        unassigned_query.options(
            joinedload(models.Course.skill),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons),
        )
        .order_by(models.Course.sort_order.asc(), models.Course.id.desc())
        .all()
    )

    if unassigned_courses:
        unassigned_course_responses = []
        unassigned_completed_count = 0
        for c in unassigned_courses:
            lesson_summaries = []
            comp_count = 0
            for l in c.lessons:
                is_comp = l.id in user_completed_lessons
                if is_comp:
                    comp_count += 1
                lesson_summaries.append(
                    schemas.LessonSummaryResponse(
                        id=l.id,
                        course_id=l.course_id,
                        title=l.title,
                        sort_order=l.sort_order,
                        content_type=l.content_type,
                        is_completed=is_comp,
                    )
                )
            total_lessons = len(c.lessons)
            status = user_course_statuses.get(c.id, "not_started")
            if status == "completed":
                unassigned_completed_count += 1
            elif comp_count > 0:
                status = "in_progress"

            progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
            if status == "completed":
                progress_pct = 100

            unassigned_course_responses.append(
                schemas.CourseDetailResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    sort_order=c.sort_order,
                    lessons=lesson_summaries,
                    has_quiz=c.quiz is not None,
                    passing_percentage=c.quiz.passing_percentage if c.quiz else None,
                    badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
                    user_status=status,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                )
            )

        total_unassigned = len(unassigned_course_responses)
        unassigned_pct = int((unassigned_completed_count / total_unassigned * 100)) if total_unassigned > 0 else 0

        result.append(
            schemas.LearningTrackResponse(
                id=9999,
                title="単体・トピック別スキルアップコース",
                description="特定の職種トラックに限定されない、汎用的なスキルアップや新着の個別コースです。",
                icon_name="sparkles",
                target_job_type_id=None,
                target_job_type_name="全職種共通",
                sort_order=999,
                courses=unassigned_course_responses,
                total_courses_count=total_unassigned,
                completed_courses_count=unassigned_completed_count,
                progress_percentage=unassigned_pct,
            )
        )

    return result


def get_course_detail(db: Session, course_id: int, user_id: Optional[int] = None) -> Optional[schemas.CourseDetailResponse]:
    c = (
        db.query(models.Course)
        .filter(models.Course.id == course_id)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons),
        )
        .first()
    )
    if not c:
        return None

    user_completed_lessons = set()
    user_status = "not_started"
    if user_id:
        completed_records = (
            db.query(models.UserLessonProgress.lesson_id)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.is_completed == True)
            .all()
        )
        user_completed_lessons = {r[0] for r in completed_records}

        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == course_id)
            .first()
        )
        if course_prog:
            user_status = course_prog.status

    lesson_summaries = []
    comp_count = 0
    for l in c.lessons:
        is_comp = l.id in user_completed_lessons
        if is_comp:
            comp_count += 1
        lesson_summaries.append(
            schemas.LessonSummaryResponse(
                id=l.id,
                course_id=l.course_id,
                title=l.title,
                sort_order=l.sort_order,
                content_type=l.content_type,
                is_completed=is_comp,
            )
        )

    total_lessons = len(c.lessons)
    if user_status != "completed" and comp_count > 0:
        user_status = "in_progress"

    progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
    if user_status == "completed":
        progress_pct = 100

    return schemas.CourseDetailResponse(
        id=c.id,
        title=c.title,
        description=c.description,
        skill_id=c.skill_id,
        skill_name=c.skill.name if c.skill else None,
        difficulty_level=c.difficulty_level,
        estimated_minutes=c.estimated_minutes,
        sort_order=c.sort_order,
        lessons=lesson_summaries,
        has_quiz=c.quiz is not None,
        passing_percentage=c.quiz.passing_percentage if c.quiz else None,
        badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
        user_status=user_status,
        completed_lessons_count=comp_count,
        total_lessons_count=total_lessons,
        progress_percentage=progress_pct,
    )


def get_lesson_detail(db: Session, lesson_id: int, user_id: Optional[int] = None) -> Optional[schemas.LessonDetailResponse]:
    l = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not l:
        return None

    is_completed = False
    if user_id:
        p = (
            db.query(models.UserLessonProgress)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson_id)
            .first()
        )
        if p and p.is_completed:
            is_completed = True

    return schemas.LessonDetailResponse(
        id=l.id,
        course_id=l.course_id,
        title=l.title,
        sort_order=l.sort_order,
        content_type=l.content_type,
        content_body=l.content_body,
        media_url=l.media_url,
        is_completed=is_completed,
        linked_skill_item_id=l.linked_skill_item_id,
    )


def complete_lesson(db: Session, user_id: int, lesson_id: int) -> schemas.LessonCompleteResponse:
    l = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not l:
        raise ValueError("単元が見つかりません")

    # 進捗保存
    prog = (
        db.query(models.UserLessonProgress)
        .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson_id)
        .first()
    )
    if not prog:
        prog = models.UserLessonProgress(
            user_id=user_id,
            lesson_id=lesson_id,
            is_completed=True,
            completed_at=datetime.utcnow(),
        )
        db.add(prog)
    else:
        prog.is_completed = True
        prog.completed_at = datetime.utcnow()

    # コース受講ステータスを in_progress に
    course_prog = (
        db.query(models.UserCourseProgress)
        .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == l.course_id)
        .first()
    )
    if not course_prog:
        course_prog = models.UserCourseProgress(
            user_id=user_id,
            course_id=l.course_id,
            status="in_progress",
        )
        db.add(course_prog)

    # スキル自動連動（単元に紐づくスキル項目）
    skill_updates: List[schemas.SkillLevelChangeReport] = []
    if l.linked_skill_item_id:
        update_report = apply_skill_linkage(db, user_id, l.linked_skill_item_id)
        if update_report:
            skill_updates.append(update_report)

    # コース内の全単元が完了しているか確認
    all_lessons = db.query(models.Lesson).filter(models.Lesson.course_id == l.course_id).all()
    completed_lessons = (
        db.query(models.UserLessonProgress)
        .filter(
            models.UserLessonProgress.user_id == user_id,
            models.UserLessonProgress.lesson_id.in_([ls.id for ls in all_lessons]),
            models.UserLessonProgress.is_completed == True,
        )
        .count()
    )

    course_completed = False
    badge_earned = None

    # もしクイズが無いコースで、全単元完了した場合は即コース修了
    course = db.query(models.Course).filter(models.Course.id == l.course_id).first()
    if course and not course.quiz and completed_lessons >= len(all_lessons):
        course_completed = True
        course_prog.status = "completed"
        course_prog.completed_at = datetime.utcnow()

        # コース紐づけのスキル項目もあれば連動
        if course.linked_skill_item_id:
            c_report = apply_skill_linkage(db, user_id, course.linked_skill_item_id)
            if c_report:
                skill_updates.append(c_report)

        # バッジ付与
        if course.badge:
            badge_earned = award_badge(db, user_id, course.badge.id)

    db.commit()

    return schemas.LessonCompleteResponse(
        lesson_id=lesson_id,
        is_completed=True,
        course_completed=course_completed,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )


def get_course_quiz(db: Session, course_id: int) -> Optional[schemas.CourseQuizResponse]:
    q = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not q:
        return None

    question_responses = []
    for q_item in q.questions:
        choice_responses = []
        for c in q_item.choices:
            choice_responses.append(
                schemas.QuizChoiceResponse(
                    id=c.id,
                    question_id=c.question_id,
                    choice_text=c.choice_text,
                    sort_order=c.sort_order,
                )
            )
        question_responses.append(
            schemas.QuizQuestionResponse(
                id=q_item.id,
                quiz_id=q_item.quiz_id,
                question_text=q_item.question_text,
                sort_order=q_item.sort_order,
                choices=choice_responses,
            )
        )

    return schemas.CourseQuizResponse(
        id=q.id,
        course_id=q.course_id,
        title=q.title,
        passing_percentage=q.passing_percentage,
        questions=question_responses,
    )


def submit_quiz(
    db: Session,
    user_id: int,
    course_id: int,
    submission: schemas.QuizSubmissionRequest,
) -> schemas.QuizSubmissionResponse:
    quiz = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        raise ValueError("クイズが見つかりません")

    course = db.query(models.Course).filter(models.Course.id == course_id).first()

    # 解答マッピング
    answers_dict = {a.question_id: a.choice_id for a in submission.answers}

    correct_count = 0
    total_questions = len(quiz.questions)
    evaluations: List[schemas.QuizEvaluationItem] = []

    for q in quiz.questions:
        user_choice_id = answers_dict.get(q.id, -1)
        correct_choice = next((c for c in q.choices if c.is_correct), None)
        correct_choice_id = correct_choice.id if correct_choice else -1
        is_correct = (user_choice_id == correct_choice_id)

        if is_correct:
            correct_count += 1

        evaluations.append(
            schemas.QuizEvaluationItem(
                question_id=q.id,
                question_text=q.question_text,
                user_choice_id=user_choice_id,
                correct_choice_id=correct_choice_id,
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    score_pct = int((correct_count / total_questions * 100)) if total_questions > 0 else 0
    is_passed = score_pct >= quiz.passing_percentage

    # 受験ログ保存
    attempt = models.UserQuizAttempt(
        user_id=user_id,
        quiz_id=quiz.id,
        score_percentage=score_pct,
        is_passed=is_passed,
        attempted_at=datetime.utcnow(),
    )
    db.add(attempt)

    badge_earned = None
    skill_updates: List[schemas.SkillLevelChangeReport] = []

    # 合格時の処理
    if is_passed:
        # コース受講ステータスを completed に
        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == course_id)
            .first()
        )
        if not course_prog:
            course_prog = models.UserCourseProgress(
                user_id=user_id,
                course_id=course_id,
                status="completed",
                completed_at=datetime.utcnow(),
            )
            db.add(course_prog)
        else:
            course_prog.status = "completed"
            course_prog.completed_at = datetime.utcnow()

        # コース配下の全単元を完了済みに更新（整合性担保）
        all_course_lessons = db.query(models.Lesson).filter(models.Lesson.course_id == course_id).all()
        for cl in all_course_lessons:
            lp = (
                db.query(models.UserLessonProgress)
                .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == cl.id)
                .first()
            )
            if not lp:
                lp = models.UserLessonProgress(
                    user_id=user_id,
                    lesson_id=cl.id,
                    is_completed=True,
                    completed_at=datetime.utcnow(),
                )
                db.add(lp)
            elif not lp.is_completed:
                lp.is_completed = True
                lp.completed_at = datetime.utcnow()

            # 単元に紐づくスキル項目も未取得なら自動連動
            if cl.linked_skill_item_id:
                l_report = apply_skill_linkage(db, user_id, cl.linked_skill_item_id)
                if l_report:
                    skill_updates.append(l_report)

        # スキル自動連動（コースに紐づくスキル項目）
        if course and course.linked_skill_item_id:
            c_report = apply_skill_linkage(db, user_id, course.linked_skill_item_id)
            if c_report:
                skill_updates.append(c_report)

        # 認定バッジ自動付与
        if course and course.badge:
            badge_earned = award_badge(db, user_id, course.badge.id)

    db.commit()

    return schemas.QuizSubmissionResponse(
        quiz_id=quiz.id,
        course_id=course_id,
        score_percentage=score_pct,
        passing_percentage=quiz.passing_percentage,
        is_passed=is_passed,
        evaluations=evaluations,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )


# ==========================================
# Phase 3: CMS (コース作成・編集) CRUD
# ==========================================

def check_cms_permission(user: models.User, course: Optional[models.Course] = None) -> bool:
    """
    CMS操作権限の検証:
    - admin, manager: 全コースの作成・編集・公開・アーカイブが可能
    - creator:
      - 新規作成は可能
      - 既存コース編集: 自身が作成したコース（author_id == user.id、または初期シード等でauthor_idがNoneのもの）のみ可能
    - is_mentor == True (一般社員でもメンター認定者):
      - コース作成が可能、自身作成コースのみ編集可能
    - 一般社員 (general かつ is_mentor == False): 403 Forbidden
    """
    if user.role in ("admin", "manager"):
        return True

    is_author_eligible = (user.role == "creator") or user.is_mentor

    if not is_author_eligible:
        raise HTTPException(
            status_code=403,
            detail="コース作成・管理（CMS）を利用する権限がありません。管理者、管理職、またはコンテンツ作成者（creator/メンター）のみ利用可能です。",
        )

    if course is not None:
        # 作成者ロールの場合、自分が作成したコースか未割当コースのみ編集可能
        if course.author_id is not None and course.author_id != user.id:
            raise HTTPException(
                status_code=403,
                detail=f"他の作成者（ID: {course.author_id}）が作成したコースを編集・管理する権限はありません。",
            )

    return True


def get_cms_dashboard(db: Session, user: models.User) -> schemas.CmsDashboardResponse:
    """CMSダッシュボード用の一覧およびKPIサマリーを取得"""
    check_cms_permission(user)

    courses = (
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
        .order_by(models.Course.is_archived.asc(), models.Course.id.desc())
        .all()
    )

    total_courses = len(courses)
    published_courses = sum(1 for c in courses if c.is_published and not c.is_archived)
    draft_courses = sum(1 for c in courses if not c.is_published and not c.is_archived)
    total_lessons = sum(len(c.lessons) for c in courses if not c.is_archived)
    badge_courses = sum(1 for c in courses if c.badge is not None and not c.is_archived)

    summaries = []
    for c in courses:
        track = c.track_associations[0].track if c.track_associations else None
        summaries.append(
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

    return schemas.CmsDashboardResponse(
        total_courses=total_courses,
        published_courses=published_courses,
        draft_courses=draft_courses,
        total_lessons=total_lessons,
        badge_courses=badge_courses,
        courses=summaries,
    )


def get_cms_course_detail(db: Session, course_id: int, user: models.User) -> schemas.CourseAdminDetail:
    """コースの編集用詳細情報（全単元・クイズ設問正解フラグ・バッジ）を取得"""
    course = (
        db.query(models.Course)
        .filter(models.Course.id == course_id)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons),
            joinedload(models.Course.quiz).selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices),
        )
        .first()
    )
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    track = course.track_associations[0].track if course.track_associations else None

    # レッスン一覧
    lessons_list = [
        schemas.LessonDetailResponse(
            id=l.id,
            course_id=l.course_id,
            title=l.title,
            sort_order=l.sort_order,
            content_type=l.content_type,
            content_body=l.content_body,
            media_url=l.media_url,
            is_completed=False,
            linked_skill_item_id=l.linked_skill_item_id,
        )
        for l in sorted(course.lessons, key=lambda x: x.sort_order)
    ]

    # クイズ詳細
    quiz_data = None
    if course.quiz:
        questions = []
        for q in sorted(course.quiz.questions, key=lambda x: x.sort_order):
            choices = [
                schemas.QuizChoiceAdmin(
                    id=ch.id,
                    choice_text=ch.choice_text,
                    is_correct=ch.is_correct,
                    sort_order=ch.sort_order,
                )
                for ch in sorted(q.choices, key=lambda x: x.sort_order)
            ]
            questions.append(
                schemas.QuizQuestionAdmin(
                    id=q.id,
                    question_text=q.question_text,
                    explanation=q.explanation,
                    sort_order=q.sort_order,
                    choices=choices,
                )
            )
        quiz_data = schemas.QuizAdminUpsert(
            title=course.quiz.title,
            passing_percentage=course.quiz.passing_percentage,
            questions=questions,
        )

    badge_data = schemas.BadgeResponse.model_validate(course.badge) if course.badge else None

    return schemas.CourseAdminDetail(
        id=course.id,
        title=course.title,
        description=course.description,
        skill_id=course.skill_id,
        skill_name=course.skill.name if course.skill else None,
        difficulty_level=course.difficulty_level,
        estimated_minutes=course.estimated_minutes,
        sort_order=course.sort_order,
        is_published=course.is_published,
        is_archived=course.is_archived,
        author_id=course.author_id,
        author_name=course.author.name if course.author else None,
        track_id=track.id if track else None,
        track_title=track.title if track else None,
        linked_skill_item_id=course.linked_skill_item_id,
        linked_skill_item_title=course.linked_skill_item.title if course.linked_skill_item else None,
        lessons=lessons_list,
        quiz=quiz_data,
        badge=badge_data,
    )


def notify_course_published(db: Session, course: models.Course, sender_id: int):
    """コース公開時に全社員へ通知を発行"""
    users = db.query(models.User).all()
    for u in users:
        if u.id != sender_id:
            create_notification(
                db,
                user_id=u.id,
                sender_id=sender_id,
                notification_type="course_published",
                title="新着コースが公開されました",
                message=f"新しいコース「{course.title}」が公開されました。早速学習を始めてみましょう！",
                link_url=f"/courses/{course.id}",
            )


def create_cms_course(db: Session, user: models.User, data: schemas.CourseCreate) -> models.Course:
    """新規コースを作成"""
    check_cms_permission(user)

    new_course = models.Course(
        title=data.title,
        description=data.description,
        skill_id=data.skill_id,
        difficulty_level=data.difficulty_level,
        estimated_minutes=data.estimated_minutes,
        sort_order=data.sort_order,
        is_published=data.is_published,
        is_archived=False,
        author_id=user.id,
        linked_skill_item_id=data.linked_skill_item_id,
    )
    db.add(new_course)
    db.flush()

    if data.track_id:
        track = db.query(models.LearningTrack).filter(models.LearningTrack.id == data.track_id).first()
        if track:
            max_order = (
                db.query(models.LearningTrackCourse.sort_order)
                .filter(models.LearningTrackCourse.track_id == track.id)
                .order_by(models.LearningTrackCourse.sort_order.desc())
                .first()
            )
            next_sort = (max_order[0] + 1) if max_order else 1
            tc = models.LearningTrackCourse(track_id=track.id, course_id=new_course.id, sort_order=next_sort)
            db.add(tc)

    db.commit()
    db.refresh(new_course)

    if new_course.is_published:
        notify_course_published(db, new_course, sender_id=user.id)

    return new_course


def update_cms_course(db: Session, course_id: int, user: models.User, data: schemas.CourseUpdate) -> models.Course:
    """コース基本情報を更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)
    was_published = course.is_published

    if data.title is not None:
        course.title = data.title
    if data.description is not None:
        course.description = data.description
    if data.skill_id is not None:
        course.skill_id = data.skill_id
    if data.difficulty_level is not None:
        course.difficulty_level = data.difficulty_level
    if data.estimated_minutes is not None:
        course.estimated_minutes = data.estimated_minutes
    if data.sort_order is not None:
        course.sort_order = data.sort_order
    if data.is_published is not None:
        course.is_published = data.is_published
    if data.is_archived is not None:
        course.is_archived = data.is_archived
    if data.linked_skill_item_id is not None:
        course.linked_skill_item_id = data.linked_skill_item_id

    # トラック関連付けの更新
    if data.track_id is not None:
        db.query(models.LearningTrackCourse).filter(models.LearningTrackCourse.course_id == course.id).delete()
        if data.track_id > 0:
            tc = models.LearningTrackCourse(track_id=data.track_id, course_id=course.id, sort_order=course.sort_order)
            db.add(tc)

    db.commit()
    db.refresh(course)

    if not was_published and course.is_published:
        notify_course_published(db, course, sender_id=user.id)

    return course


def toggle_cms_course_publish(db: Session, course_id: int, user: models.User) -> models.Course:
    """公開/下書きの即時切替"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_published = not course.is_published
    db.commit()
    db.refresh(course)

    if course.is_published:
        notify_course_published(db, course, sender_id=user.id)

    return course


def archive_cms_course(db: Session, course_id: int, user: models.User) -> models.Course:
    """受講履歴を保持するため物理削除せず、非公開化（アーカイブ）する"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_archived = True
    course.is_published = False
    db.commit()
    db.refresh(course)
    return course


def unarchive_cms_course(db: Session, course_id: int, user: models.User) -> models.Course:
    """アーカイブを解除し、下書き状態として復元する"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_archived = False
    course.is_published = False
    db.commit()
    db.refresh(course)
    return course


def create_cms_lesson(db: Session, course_id: int, user: models.User, data: schemas.LessonCreate) -> models.Lesson:
    """単元を追加"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    # 順序の自動採番
    max_order = (
        db.query(models.Lesson.sort_order)
        .filter(models.Lesson.course_id == course.id)
        .order_by(models.Lesson.sort_order.desc())
        .first()
    )
    sort_order = data.sort_order or ((max_order[0] + 1) if max_order else 1)

    lesson = models.Lesson(
        course_id=course.id,
        title=data.title,
        sort_order=sort_order,
        content_type=data.content_type,
        content_body=data.content_body,
        media_url=data.media_url,
        is_published=data.is_published,
        linked_skill_item_id=data.linked_skill_item_id,
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)
    return lesson


def update_cms_lesson(db: Session, lesson_id: int, user: models.User, data: schemas.LessonUpdate) -> models.Lesson:
    """単元を更新"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    if data.title is not None:
        lesson.title = data.title
    if data.sort_order is not None:
        lesson.sort_order = data.sort_order
    if data.content_type is not None:
        lesson.content_type = data.content_type
    if data.content_body is not None:
        lesson.content_body = data.content_body
    if data.media_url is not None:
        lesson.media_url = data.media_url
    if data.is_published is not None:
        lesson.is_published = data.is_published
    if data.linked_skill_item_id is not None:
        lesson.linked_skill_item_id = data.linked_skill_item_id

    db.commit()
    db.refresh(lesson)
    return lesson


def reorder_cms_lessons(db: Session, course_id: int, user: models.User, lesson_ids: List[int]) -> bool:
    """単元の並び順を一括更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    for idx, lid in enumerate(lesson_ids):
        db.query(models.Lesson).filter(models.Lesson.id == lid, models.Lesson.course_id == course.id).update(
            {"sort_order": idx + 1}
        )
    db.commit()
    return True


def delete_cms_lesson(db: Session, lesson_id: int, user: models.User) -> bool:
    """単元を削除"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    db.delete(lesson)
    db.commit()
    return True


def get_cms_quiz(db: Session, course_id: int, user: models.User) -> Optional[schemas.QuizAdminUpsert]:
    """管理・編集用クイズデータ（正解フラグ付き）を取得"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    quiz = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        return None

    questions = []
    for q in sorted(quiz.questions, key=lambda x: x.sort_order):
        choices = [
            schemas.QuizChoiceAdmin(
                id=ch.id,
                choice_text=ch.choice_text,
                is_correct=ch.is_correct,
                sort_order=ch.sort_order,
            )
            for ch in sorted(q.choices, key=lambda x: x.sort_order)
        ]
        questions.append(
            schemas.QuizQuestionAdmin(
                id=q.id,
                question_text=q.question_text,
                explanation=q.explanation,
                sort_order=q.sort_order,
                choices=choices,
            )
        )

    return schemas.QuizAdminUpsert(
        title=quiz.title,
        passing_percentage=quiz.passing_percentage,
        questions=questions,
    )


def upsert_cms_quiz(db: Session, course_id: int, user: models.User, data: schemas.QuizAdminUpsert) -> schemas.QuizAdminUpsert:
    """クイズおよび設問・選択肢を一括作成・更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    quiz = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course_id).first()
    if not quiz:
        quiz = models.CourseQuiz(
            course_id=course_id,
            title=data.title,
            passing_percentage=data.passing_percentage,
        )
        db.add(quiz)
        db.flush()
    else:
        quiz.title = data.title
        quiz.passing_percentage = data.passing_percentage
        # 既存設問を安全にリセット（または子レコード更新）
        db.query(models.QuizQuestion).filter(models.QuizQuestion.quiz_id == quiz.id).delete()
        db.flush()

    # 設問と選択肢の再構築
    for q_idx, q_in in enumerate(data.questions):
        question = models.QuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text,
            explanation=q_in.explanation,
            sort_order=q_idx + 1,
        )
        db.add(question)
        db.flush()

        for c_idx, c_in in enumerate(q_in.choices):
            choice = models.QuizChoice(
                question_id=question.id,
                choice_text=c_in.choice_text,
                is_correct=c_in.is_correct,
                sort_order=c_idx + 1,
            )
            db.add(choice)

    db.commit()
    return get_cms_quiz(db, course_id, user)


def upsert_cms_badge(db: Session, course_id: int, user: models.User, data: schemas.BadgeAdminUpsert) -> models.Badge:
    """認定バッジの設定・更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    badge = db.query(models.Badge).filter(models.Badge.id == course.id).first() or (
        db.query(models.Badge).filter(models.Badge.course_id == course_id).first()
    )

    if not badge:
        badge = models.Badge(
            course_id=course_id,
            name=data.name,
            badge_tier=data.badge_tier,
            icon_type=data.icon_type,
            description=data.description,
        )
        db.add(badge)
    else:
        badge.name = data.name
        badge.badge_tier = data.badge_tier
        badge.icon_type = data.icon_type
        badge.description = data.description

    db.commit()
    db.refresh(badge)
    return badge


def delete_cms_badge(db: Session, course_id: int, user: models.User) -> bool:
    """コースのバッジ設定を解除"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    badge = db.query(models.Badge).filter(models.Badge.course_id == course_id).first()
    if badge:
        db.delete(badge)
        db.commit()
    return True


# ==========================================
# Phase 4: ナレッジプラットフォーム CRUD
# ==========================================

def parse_tags_str(tags_str: Optional[str]) -> List[str]:
    if not tags_str:
        return []
    return [t.strip() for t in tags_str.split(",") if t.strip()]


def serialize_tags_list(tags_list: Optional[List[str]]) -> str:
    if not tags_list:
        return ""
    clean_tags = []
    for t in tags_list:
        tag = t.strip().lstrip("#").strip()
        if tag and tag not in clean_tags:
            clean_tags.append(tag)
    return ",".join(clean_tags)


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
        if not viewer_id or viewer_id != a.author_id:
            raise HTTPException(status_code=403, detail="この下書き記事を閲覧する権限がありません。")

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


# --- コードスニペット CRUD ---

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


# ==========================================
# Phase 7: 通知 CRUD 関数
# ==========================================

def create_notification(
    db: Session,
    user_id: int,
    notification_type: str,
    title: str,
    message: str,
    link_url: Optional[str] = None,
    sender_id: Optional[int] = None,
) -> Optional[models.UserNotification]:
    if sender_id is not None and sender_id == user_id:
        return None

    notif = models.UserNotification(
        user_id=user_id,
        sender_id=sender_id,
        notification_type=notification_type,
        title=title,
        message=message,
        link_url=link_url,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif


def get_user_notifications(
    db: Session,
    user_id: int,
    limit: int = 30,
) -> schemas.NotificationListResponse:
    notifs = (
        db.query(models.UserNotification)
        .options(joinedload(models.UserNotification.sender))
        .filter(models.UserNotification.user_id == user_id)
        .order_by(models.UserNotification.created_at.desc())
        .limit(limit)
        .all()
    )

    unread_count = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.user_id == user_id,
            models.UserNotification.is_read == False,
        )
        .count()
    )

    res_items = []
    for n in notifs:
        res_items.append(
            schemas.NotificationResponse(
                id=n.id,
                user_id=n.user_id,
                sender_id=n.sender_id,
                sender_name=n.sender.name if n.sender else None,
                notification_type=n.notification_type,
                title=n.title,
                message=n.message,
                link_url=n.link_url,
                is_read=n.is_read,
                created_at=n.created_at,
            )
        )

    return schemas.NotificationListResponse(
        notifications=res_items,
        unread_count=unread_count,
    )


def mark_notification_as_read(db: Session, notification_id: int, user_id: int) -> bool:
    notif = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.id == notification_id,
            models.UserNotification.user_id == user_id,
        )
        .first()
    )
    if not notif:
        return False
    notif.is_read = True
    db.commit()
    return True


def mark_all_notifications_as_read(db: Session, user_id: int) -> int:
    rows = (
        db.query(models.UserNotification)
        .filter(
            models.UserNotification.user_id == user_id,
            models.UserNotification.is_read == False,
        )
        .update({"is_read": True})
    )
    db.commit()
    return rows


# ==========================================
# Phase 8: ブックマーク CRUD 関数
# ==========================================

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


# ==========================================
# Phase 9: スキル項目・職種要件 CMS CRUD 関数
# ==========================================

# --- 1. スキルカテゴリ (SkillCategory) ---
def create_skill_category(db: Session, data: schemas.SkillCategoryCreate) -> models.SkillCategory:
    existing = db.query(models.SkillCategory).filter(models.SkillCategory.name == data.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="同名のカテゴリが既に存在します")
    cat = models.SkillCategory(name=data.name.strip(), sort_order=data.sort_order)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat

def update_skill_category(db: Session, category_id: int, data: schemas.SkillCategoryUpdate) -> models.SkillCategory:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="カテゴリが見つかりません")
    if data.name is not None:
        trimmed = data.name.strip()
        existing = db.query(models.SkillCategory).filter(models.SkillCategory.name == trimmed, models.SkillCategory.id != category_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="同名のカテゴリが既に存在します")
        cat.name = trimmed
    if data.sort_order is not None:
        cat.sort_order = data.sort_order
    db.commit()
    db.refresh(cat)
    return cat

def delete_skill_category(db: Session, category_id: int) -> bool:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="カテゴリが見つかりません")
    db.delete(cat)
    db.commit()
    return True

# --- 2. スキル (Skill) ---
def create_skill(db: Session, data: schemas.SkillCreate) -> models.Skill:
    cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == data.category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="親カテゴリが見つかりません")
    skill = models.Skill(
        category_id=data.category_id,
        name=data.name.strip(),
        description=data.description.strip() if data.description else None,
    )
    db.add(skill)
    db.commit()
    db.refresh(skill)

    # デフォルトのレベル1〜5閾値を自動生成
    default_thresholds = [
        models.SkillThreshold(skill_id=skill.id, level=1, min_point=0, max_point=1),
        models.SkillThreshold(skill_id=skill.id, level=2, min_point=2, max_point=3),
        models.SkillThreshold(skill_id=skill.id, level=3, min_point=4, max_point=5),
        models.SkillThreshold(skill_id=skill.id, level=4, min_point=6, max_point=7),
        models.SkillThreshold(skill_id=skill.id, level=5, min_point=8, max_point=10),
    ]
    db.add_all(default_thresholds)
    db.commit()
    db.refresh(skill)
    return skill

def update_skill(db: Session, skill_id: int, data: schemas.SkillUpdate) -> models.Skill:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    if data.category_id is not None:
        cat = db.query(models.SkillCategory).filter(models.SkillCategory.id == data.category_id).first()
        if not cat:
            raise HTTPException(status_code=404, detail="親カテゴリが見つかりません")
        skill.category_id = data.category_id
    if data.name is not None:
        skill.name = data.name.strip()
    if data.description is not None:
        skill.description = data.description.strip()
    db.commit()
    db.refresh(skill)
    return skill

def delete_skill(db: Session, skill_id: int) -> bool:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    db.delete(skill)
    db.commit()
    return True

# --- 3. スキル項目 (SkillItem) ---
def create_skill_item(db: Session, skill_id: int, data: schemas.SkillItemCreate) -> models.SkillItem:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")
    item = models.SkillItem(
        skill_id=skill_id,
        title=data.title.strip(),
        point=max(1, data.point),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

def update_skill_item(db: Session, item_id: int, data: schemas.SkillItemUpdate) -> models.SkillItem:
    item = db.query(models.SkillItem).filter(models.SkillItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="チェック項目が見つかりません")
    if data.title is not None:
        item.title = data.title.strip()
    if data.point is not None:
        item.point = max(1, data.point)
    db.commit()
    db.refresh(item)
    return item

def delete_skill_item(db: Session, item_id: int) -> bool:
    item = db.query(models.SkillItem).filter(models.SkillItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="チェック項目が見つかりません")
    db.delete(item)
    db.commit()
    return True

# --- 4. スキル閾値 (SkillThreshold) ---
def upsert_skill_thresholds(
    db: Session, skill_id: int, data: schemas.SkillThresholdUpsertRequest
) -> List[models.SkillThreshold]:
    skill = db.query(models.Skill).filter(models.Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="スキルが見つかりません")

    db.query(models.SkillThreshold).filter(models.SkillThreshold.skill_id == skill_id).delete()
    new_ths = []
    for item in sorted(data.thresholds, key=lambda x: x.level):
        th = models.SkillThreshold(
            skill_id=skill_id,
            level=item.level,
            min_point=item.min_point,
            max_point=item.max_point,
        )
        new_ths.append(th)
        db.add(th)

    db.commit()
    return db.query(models.SkillThreshold).filter(models.SkillThreshold.skill_id == skill_id).order_by(models.SkillThreshold.level.asc()).all()

# --- 5. 職種 (JobType) ---
def create_job_type(db: Session, data: schemas.JobTypeCreate) -> models.JobType:
    existing = db.query(models.JobType).filter(models.JobType.name == data.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="同名の職種が既に存在します")
    jt = models.JobType(name=data.name.strip(), description=data.description.strip() if data.description else None)
    db.add(jt)
    db.commit()
    db.refresh(jt)
    return jt

def update_job_type(db: Session, job_type_id: int, data: schemas.JobTypeUpdate) -> models.JobType:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")
    if data.name is not None:
        trimmed = data.name.strip()
        existing = db.query(models.JobType).filter(models.JobType.name == trimmed, models.JobType.id != job_type_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="同名の職種が既に存在します")
        jt.name = trimmed
    if data.description is not None:
        jt.description = data.description.strip()
    db.commit()
    db.refresh(jt)
    return jt

def delete_job_type(db: Session, job_type_id: int) -> bool:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")
    db.delete(jt)
    db.commit()
    return True

# --- 6. 職種要件・スキル目標ベンチマーク (JobTypeSkill) ---
def upsert_job_type_benchmarks(
    db: Session, job_type_id: int, data: schemas.JobTypeBenchmarksUpsertRequest
) -> List[models.JobTypeSkill]:
    jt = db.query(models.JobType).filter(models.JobType.id == job_type_id).first()
    if not jt:
        raise HTTPException(status_code=404, detail="職種が見つかりません")

    db.query(models.JobTypeSkill).filter(models.JobTypeSkill.job_type_id == job_type_id).delete()

    new_benchmarks = []
    for bm in data.benchmarks:
        if bm.target_level > 0:
            b = models.JobTypeSkill(
                job_type_id=job_type_id,
                skill_id=bm.skill_id,
                target_level=min(5, max(1, bm.target_level)),
            )
            db.add(b)
            new_benchmarks.append(b)

    db.commit()
    return db.query(models.JobTypeSkill).filter(models.JobTypeSkill.job_type_id == job_type_id).all()


# ==========================================
# Phase 10: スキルマトリクス & 全社ヒートマップ CRUD
# ==========================================

def get_skill_matrix(
    db: Session,
    department: Optional[str] = None,
    job_type_id: Optional[int] = None,
) -> schemas.SkillMatrixResponse:
    # 1. 全カテゴリとスキルを取得
    categories_raw = (
        db.query(models.SkillCategory)
        .options(joinedload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc(), models.SkillCategory.id.asc())
        .all()
    )

    skill_headers: List[schemas.SkillMatrixSkillHeader] = []
    category_summaries: List[schemas.SkillCategorySummary] = []

    for cat in categories_raw:
        cat_skills = sorted(cat.skills, key=lambda s: s.id)
        category_summaries.append(
            schemas.SkillCategorySummary(
                id=cat.id,
                name=cat.name,
                skill_count=len(cat_skills),
            )
        )
        for s in cat_skills:
            skill_headers.append(
                schemas.SkillMatrixSkillHeader(
                    id=s.id,
                    name=s.name,
                    category_id=cat.id,
                    category_name=cat.name,
                )
            )

    # 2. 職種マスタ & 目標ベンチマークマップ
    job_types_raw = db.query(models.JobType).options(joinedload(models.JobType.benchmarks)).all()
    job_type_benchmark_map: Dict[int, Dict[int, int]] = {}
    job_type_list: List[schemas.JobTypeSimple] = []

    for jt in job_types_raw:
        job_type_list.append(schemas.JobTypeSimple(id=jt.id, name=jt.name))
        job_type_benchmark_map[jt.id] = {bm.skill_id: bm.target_level for bm in jt.benchmarks}

    # 3. 社員一覧のクエリ
    q = (
        db.query(models.User)
        .options(
            joinedload(models.User.user_skills),
            joinedload(models.User.target_job_type),
        )
    )

    # フィルター適用
    if department:
        q = q.filter(models.User.department == department)
    if job_type_id:
        q = q.filter(models.User.target_job_type_id == job_type_id)

    users = q.order_by(models.User.id.asc()).all()

    # 全部署一覧（フィルター前の全体から取得）
    all_depts_rows = db.query(models.User.department).distinct().filter(models.User.department != None).all()
    all_depts = sorted([r[0] for r in all_depts_rows if r[0]])

    # 4. マトリクス行の構築
    rows: List[schemas.SkillMatrixRow] = []

    for u in users:
        u_skill_map = {us.skill_id: us.level for us in u.user_skills}
        target_benchmarks = job_type_benchmark_map.get(u.target_job_type_id, {}) if u.target_job_type_id else {}

        cells: Dict[int, schemas.SkillMatrixCell] = {}
        total_level = 0

        for sk in skill_headers:
            lvl = u_skill_map.get(sk.id, 1)  # 未保有時はレベル1
            total_level += lvl
            tgt = target_benchmarks.get(sk.id)
            gap = (lvl - tgt) if tgt is not None else None

            cells[sk.id] = schemas.SkillMatrixCell(
                skill_id=sk.id,
                level=lvl,
                target_level=tgt,
                gap=gap,
            )

        avg_lvl = round(total_level / len(skill_headers), 2) if skill_headers else 1.0

        rows.append(
            schemas.SkillMatrixRow(
                user_id=u.id,
                user_name=u.name,
                email=u.email,
                role=u.role,
                department=u.department or "未配属",
                target_job_type_id=u.target_job_type_id,
                target_job_type_name=u.target_job_type.name if u.target_job_type else None,
                is_mentor=bool(u.is_mentor),
                avg_level=avg_lvl,
                cells=cells,
            )
        )

    return schemas.SkillMatrixResponse(
        skills=skill_headers,
        categories=category_summaries,
        rows=rows,
        departments=all_depts,
        job_types=job_type_list,
        total_users=len(rows),
    )


def get_department_skill_heatmap(db: Session) -> schemas.DepartmentHeatmapResponse:
    # 1. 全スキルヘッダー
    categories_raw = (
        db.query(models.SkillCategory)
        .options(joinedload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc(), models.SkillCategory.id.asc())
        .all()
    )

    skill_headers: List[schemas.SkillMatrixSkillHeader] = []
    for cat in categories_raw:
        cat_skills = sorted(cat.skills, key=lambda s: s.id)
        for s in cat_skills:
            skill_headers.append(
                schemas.SkillMatrixSkillHeader(
                    id=s.id,
                    name=s.name,
                    category_id=cat.id,
                    category_name=cat.name,
                )
            )

    # 2. 全ユーザー
    users = db.query(models.User).options(joinedload(models.User.user_skills)).all()
    departments_set = {u.department or "未配属" for u in users}
    departments = sorted(list(departments_set))

    # 部署ごとのユーザーマップ
    dept_users: Dict[str, List[models.User]] = {d: [] for d in departments}
    for u in users:
        d = u.department or "未配属"
        dept_users[d].append(u)

    # 3. 部署 × スキルの平均値算出
    cells: List[schemas.DepartmentHeatmapCell] = []
    for dept in departments:
        d_users = dept_users[dept]
        u_count = len(d_users)

        for sk in skill_headers:
            if u_count == 0:
                avg_val = 1.0
            else:
                total_sk_level = 0
                for u in d_users:
                    us = next((x for x in u.user_skills if x.skill_id == sk.id), None)
                    total_sk_level += us.level if us else 1
                avg_val = round(total_sk_level / u_count, 2)

            cells.append(
                schemas.DepartmentHeatmapCell(
                    department=dept,
                    skill_id=sk.id,
                    skill_name=sk.name,
                    category_name=sk.category_name,
                    avg_level=avg_val,
                    user_count=u_count,
                )
            )

    return schemas.DepartmentHeatmapResponse(
        departments=departments,
        skills=skill_headers,
        cells=cells,
    )


# ==========================================
# Step 2: 勉強会チーム ＆ イベント CRUD
# ==========================================

def get_study_groups(db: Session, viewer_id: Optional[int] = None) -> List[schemas.StudyGroupSummaryResponse]:
    """社内勉強会チーム一覧を取得"""
    groups = (
        db.query(models.StudyGroup)
        .filter(models.StudyGroup.is_active == True)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
            selectinload(models.StudyGroup.members).joinedload(models.StudyGroupMember.user),
            selectinload(models.StudyGroup.events),
        )
        .order_by(desc(models.StudyGroup.created_at))
        .all()
    )

    now = datetime.utcnow()
    results = []
    for g in groups:
        member_ids = [m.user_id for m in g.members]
        is_member = viewer_id in member_ids if viewer_id else False
        is_leader = (g.leader_id == viewer_id) if viewer_id else False
        upcoming_count = sum(1 for e in g.events if e.end_time >= now)

        results.append(
            schemas.StudyGroupSummaryResponse(
                id=g.id,
                name=g.name,
                description=g.description,
                category_id=g.category_id,
                category_name=g.category.name if g.category else None,
                leader_id=g.leader_id,
                leader_name=g.leader.name if g.leader else "不明",
                icon_name=g.icon_name or "users",
                member_count=len(g.members),
                is_member=is_member,
                is_leader=is_leader,
                upcoming_event_count=upcoming_count,
                created_at=g.created_at,
            )
        )
    return results


def get_study_group_detail(db: Session, group_id: int, viewer_id: Optional[int] = None) -> schemas.StudyGroupDetailResponse:
    """勉強会チーム詳細（メンバー・イベント一覧含む）を取得"""
    g = (
        db.query(models.StudyGroup)
        .filter(models.StudyGroup.id == group_id, models.StudyGroup.is_active == True)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
            selectinload(models.StudyGroup.members).joinedload(models.StudyGroupMember.user),
            selectinload(models.StudyGroup.events).joinedload(models.StudyEvent.organizer),
            selectinload(models.StudyGroup.events).joinedload(models.StudyEvent.skill),
            selectinload(models.StudyGroup.events).selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
        )
        .first()
    )
    if not g:
        raise HTTPException(status_code=404, detail="指定された勉強会チームが見つかりません。")

    now = datetime.utcnow()
    member_ids = [m.user_id for m in g.members]
    is_member = viewer_id in member_ids if viewer_id else False
    is_leader = (g.leader_id == viewer_id) if viewer_id else False
    upcoming_count = sum(1 for e in g.events if e.end_time >= now)

    # メンバー詳細リスト
    member_responses = [
        schemas.StudyGroupMemberResponse(
            id=m.id,
            user_id=m.user_id,
            user_name=m.user.name if m.user else "不明",
            role=m.role,
            department=m.user.department if m.user else None,
            joined_at=m.joined_at,
        )
        for m in g.members
    ]

    # イベント一覧
    event_responses = []
    for e in sorted(g.events, key=lambda x: x.start_time, reverse=True):
        active_participants = [p for p in e.participants if p.status == "attending"]
        p_uids = [p.user_id for p in active_participants]
        is_part = viewer_id in p_uids if viewer_id else False
        is_org = (e.organizer_id == viewer_id) if viewer_id else False
        is_full = bool(e.capacity and len(active_participants) >= e.capacity)

        event_responses.append(
            schemas.StudyEventResponse(
                id=e.id,
                title=e.title,
                description=e.description,
                event_type=e.event_type,
                group_id=e.group_id,
                group_name=g.name,
                organizer_id=e.organizer_id,
                organizer_name=e.organizer.name if e.organizer else "不明",
                start_time=e.start_time,
                end_time=e.end_time,
                location_type=e.location_type,
                location_url=e.location_url,
                capacity=e.capacity,
                skill_id=e.skill_id,
                skill_name=e.skill.name if e.skill else None,
                participant_count=len(active_participants),
                is_participating=is_part,
                is_organizer=is_org,
                is_full=is_full,
                participants=[
                    schemas.StudyEventParticipantResponse(
                        id=p.id,
                        user_id=p.user_id,
                        user_name=p.user.name if p.user else "不明",
                        department=p.user.department if p.user else None,
                        registered_at=p.registered_at,
                    )
                    for p in active_participants
                ],
                created_at=e.created_at,
            )
        )

    return schemas.StudyGroupDetailResponse(
        id=g.id,
        name=g.name,
        description=g.description,
        category_id=g.category_id,
        category_name=g.category.name if g.category else None,
        leader_id=g.leader_id,
        leader_name=g.leader.name if g.leader else "不明",
        icon_name=g.icon_name or "users",
        member_count=len(g.members),
        is_member=is_member,
        is_leader=is_leader,
        upcoming_event_count=upcoming_count,
        created_at=g.created_at,
        members=member_responses,
        events=event_responses,
    )


def create_study_group(db: Session, creator_id: int, data: schemas.StudyGroupCreate) -> schemas.StudyGroupSummaryResponse:
    """社内勉強会チームを新規作成（作成者は自動的にリーダー）"""
    group = models.StudyGroup(
        name=data.name.strip(),
        description=data.description.strip(),
        category_id=data.category_id,
        leader_id=creator_id,
        icon_name=data.icon_name or "users",
        is_active=True,
    )
    db.add(group)
    db.flush()

    # リーダーとしてメンバー登録
    leader_membership = models.StudyGroupMember(
        group_id=group.id,
        user_id=creator_id,
        role="leader",
    )
    db.add(leader_membership)

    record_audit_log(
        db,
        operator_id=creator_id,
        action="CREATE_STUDY_GROUP",
        target_entity="study_group",
        target_id=group.id,
        details=f"Created study group '{group.name}'",
    )
    db.commit()
    db.refresh(group)

    return get_study_group_detail(db, group.id, creator_id)


def join_study_group(db: Session, user_id: int, group_id: int) -> bool:
    """勉強会チームにメンバー参加"""
    group = db.query(models.StudyGroup).filter(models.StudyGroup.id == group_id, models.StudyGroup.is_active == True).first()
    if not group:
        raise HTTPException(status_code=404, detail="勉強会チームが見つかりません。")

    existing = db.query(models.StudyGroupMember).filter(
        models.StudyGroupMember.group_id == group_id,
        models.StudyGroupMember.user_id == user_id,
    ).first()

    if existing:
        return True  # 既に参加中

    member = models.StudyGroupMember(
        group_id=group_id,
        user_id=user_id,
        role="member",
    )
    db.add(member)

    # リーダー宛てに参加通知を送信（自分自身でない場合）
    user = db.query(models.User).filter(models.User.id == user_id).first()
    user_name = user.name if user else "社員"
    if group.leader_id != user_id:
        notif = models.UserNotification(
            user_id=group.leader_id,
            sender_id=user_id,
            notification_type="study_group_join",
            title=f"チーム「{group.name}」に新メンバーが参加しました",
            message=f"{user_name} さんが勉強会チーム【{group.name}】に参加しました！",
            link_url=f"/events?tab=groups&group_id={group.id}",
        )
        db.add(notif)

    record_audit_log(
        db,
        operator_id=user_id,
        action="JOIN_STUDY_GROUP",
        target_entity="study_group",
        target_id=group_id,
        details=f"User {user_id} joined study group '{group.name}'",
    )
    db.commit()
    return True


def leave_study_group(db: Session, user_id: int, group_id: int) -> bool:
    """勉強会チームから脱退（リーダーの場合は脱退不可）"""
    group = db.query(models.StudyGroup).filter(models.StudyGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="勉強会チームが見つかりません。")

    if group.leader_id == user_id:
        raise HTTPException(status_code=400, detail="チームリーダーは脱退できません。解散または管理者に相談してください。")

    member = db.query(models.StudyGroupMember).filter(
        models.StudyGroupMember.group_id == group_id,
        models.StudyGroupMember.user_id == user_id,
    ).first()

    if not member:
        return False

    db.delete(member)
    record_audit_log(
        db,
        operator_id=user_id,
        action="LEAVE_STUDY_GROUP",
        target_entity="study_group",
        target_id=group_id,
        details=f"User {user_id} left study group '{group.name}'",
    )
    db.commit()
    return True


def get_study_events(
    db: Session,
    viewer_id: Optional[int] = None,
    year: Optional[int] = None,
    month: Optional[int] = None,
    group_id: Optional[int] = None,
    skill_id: Optional[int] = None,
    my_events_only: bool = False,
) -> List[schemas.StudyEventResponse]:
    """勉強会イベント一覧を取得（月別・グループ・スキル絞り込み対応）"""
    query = db.query(models.StudyEvent).options(
        joinedload(models.StudyEvent.group),
        joinedload(models.StudyEvent.organizer),
        joinedload(models.StudyEvent.skill),
        selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
    )

    if group_id:
        query = query.filter(models.StudyEvent.group_id == group_id)
    if skill_id:
        query = query.filter(models.StudyEvent.skill_id == skill_id)

    # 年月絞り込み
    if year and month:
        start_date = datetime(year, month, 1)
        if month == 12:
            end_date = datetime(year + 1, 1, 1)
        else:
            end_date = datetime(year, month + 1, 1)
        query = query.filter(models.StudyEvent.start_time >= start_date, models.StudyEvent.start_time < end_date)

    events = query.order_by(models.StudyEvent.start_time.asc()).all()

    results = []
    for e in events:
        active_participants = [p for p in e.participants if p.status == "attending"]
        p_uids = [p.user_id for p in active_participants]
        is_part = (viewer_id in p_uids) if viewer_id else False
        is_org = (e.organizer_id == viewer_id) if viewer_id else False

        if my_events_only and not (is_part or is_org):
            continue

        is_full = bool(e.capacity and len(active_participants) >= e.capacity)

        results.append(
            schemas.StudyEventResponse(
                id=e.id,
                title=e.title,
                description=e.description,
                event_type=e.event_type,
                group_id=e.group_id,
                group_name=e.group.name if e.group else None,
                organizer_id=e.organizer_id,
                organizer_name=e.organizer.name if e.organizer else "不明",
                start_time=e.start_time,
                end_time=e.end_time,
                location_type=e.location_type,
                location_url=e.location_url,
                capacity=e.capacity,
                skill_id=e.skill_id,
                skill_name=e.skill.name if e.skill else None,
                status=e.status or "upcoming",
                completed_at=e.completed_at,
                participant_count=len(active_participants),
                is_participating=is_part,
                is_organizer=is_org,
                is_full=is_full,
                participants=[
                    schemas.StudyEventParticipantResponse(
                        id=p.id,
                        user_id=p.user_id,
                        user_name=p.user.name if p.user else "不明",
                        department=p.user.department if p.user else None,
                        registered_at=p.registered_at,
                    )
                    for p in active_participants
                ],
                created_at=e.created_at,
            )
        )

    return results


def get_study_event_by_id(db: Session, event_id: int, viewer_id: Optional[int] = None) -> schemas.StudyEventResponse:
    """単一イベントの詳細情報を取得"""
    e = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.group),
            joinedload(models.StudyEvent.organizer),
            joinedload(models.StudyEvent.skill),
            selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
        )
        .filter(models.StudyEvent.id == event_id)
        .first()
    )
    if not e:
        raise HTTPException(status_code=404, detail="イベントが見つかりません。")

    active_participants = [p for p in e.participants if p.status == "attending"]
    p_uids = [p.user_id for p in active_participants]
    is_part = (viewer_id in p_uids) if viewer_id else False
    is_org = (e.organizer_id == viewer_id) if viewer_id else False
    is_full = bool(e.capacity and len(active_participants) >= e.capacity)

    return schemas.StudyEventResponse(
        id=e.id,
        title=e.title,
        description=e.description,
        event_type=e.event_type,
        group_id=e.group_id,
        group_name=e.group.name if e.group else None,
        organizer_id=e.organizer_id,
        organizer_name=e.organizer.name if e.organizer else "不明",
        start_time=e.start_time,
        end_time=e.end_time,
        location_type=e.location_type,
        location_url=e.location_url,
        capacity=e.capacity,
        skill_id=e.skill_id,
        skill_name=e.skill.name if e.skill else None,
        status=e.status or "upcoming",
        completed_at=e.completed_at,
        participant_count=len(active_participants),
        is_participating=is_part,
        is_organizer=is_org,
        is_full=is_full,
        participants=[
            schemas.StudyEventParticipantResponse(
                id=p.id,
                user_id=p.user_id,
                user_name=p.user.name if p.user else "不明",
                department=p.user.department if p.user else None,
                registered_at=p.registered_at,
            )
            for p in active_participants
        ],
        created_at=e.created_at,
    )


def create_study_event(db: Session, organizer_id: int, data: schemas.StudyEventCreate) -> schemas.StudyEventResponse:
    """新規イベント作成（主催者は自動的に参加登録）"""
    if data.end_time <= data.start_time:
        raise HTTPException(status_code=400, detail="終了日時は開始日時より後に設定してください。")

    event = models.StudyEvent(
        title=data.title.strip(),
        description=data.description.strip(),
        event_type=data.event_type,
        group_id=data.group_id,
        organizer_id=organizer_id,
        start_time=data.start_time,
        end_time=data.end_time,
        location_type=data.location_type,
        location_url=data.location_url.strip() if data.location_url else None,
        capacity=data.capacity if data.capacity and data.capacity > 0 else None,
        skill_id=data.skill_id,
    )
    db.add(event)
    db.flush()

    # 主催者を参加登録
    organizer_part = models.StudyEventParticipant(
        event_id=event.id,
        user_id=organizer_id,
        status="attending",
    )
    db.add(organizer_part)

    # グループ紐づけがある場合、グループメンバー全員（主催者除く）に開催通知
    if event.group_id:
        group = db.query(models.StudyGroup).options(selectinload(models.StudyGroup.members)).filter(models.StudyGroup.id == event.group_id).first()
        if group:
            for m in group.members:
                if m.user_id != organizer_id:
                    notif = models.UserNotification(
                        user_id=m.user_id,
                        sender_id=organizer_id,
                        notification_type="study_event_created",
                        title=f"【{group.name}】新しいイベントが企画されました！",
                        message=f"「{event.title}」の参加受付が開始されました（{event.start_time.strftime('%m/%d %H:%M')}〜）",
                        link_url=f"/events?event_id={event.id}",
                    )
                    db.add(notif)

    record_audit_log(
        db,
        operator_id=organizer_id,
        action="CREATE_STUDY_EVENT",
        target_entity="study_event",
        target_id=event.id,
        details=f"Created event '{event.title}' (type={event.event_type})",
    )
    db.commit()
    db.refresh(event)

    return get_study_event_by_id(db, event_id=event.id, viewer_id=organizer_id)


def toggle_event_participation(db: Session, user_id: int, event_id: int) -> dict:
    """イベント参加登録 / キャンセル切り替え"""
    event = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.organizer),
            selectinload(models.StudyEvent.participants),
        )
        .filter(models.StudyEvent.id == event_id)
        .first()
    )
    if not event:
        raise HTTPException(status_code=404, detail="指定されたイベントが見つかりません。")

    active_participants = [p for p in event.participants if p.status == "attending"]
    existing_participant = next((p for p in event.participants if p.user_id == user_id), None)

    if existing_participant and existing_participant.status == "attending":
        # 主催者はキャンセル不可
        if event.organizer_id == user_id:
            raise HTTPException(status_code=400, detail="主催者は参加をキャンセルできません。")
        existing_participant.status = "canceled"
        is_participating = False
        action_log = "CANCEL_STUDY_EVENT_PARTICIPATION"
    else:
        # 参加登録: 定員チェック
        if event.capacity and len(active_participants) >= event.capacity:
            raise HTTPException(status_code=400, detail="このイベントは定員に達したため、参加登録できません。")

        if existing_participant:
            existing_participant.status = "attending"
            existing_participant.registered_at = datetime.utcnow()
        else:
            new_p = models.StudyEventParticipant(
                event_id=event_id,
                user_id=user_id,
                status="attending",
            )
            db.add(new_p)

        is_participating = True
        action_log = "REGISTER_STUDY_EVENT_PARTICIPATION"

        # 主催者宛てに参加通知（自分自身でない場合）
        if event.organizer_id != user_id:
            user = db.query(models.User).filter(models.User.id == user_id).first()
            user_name = user.name if user else "社員"
            notif = models.UserNotification(
                user_id=event.organizer_id,
                sender_id=user_id,
                notification_type="study_event_registered",
                title=f"「{event.title}」に参加登録がありました",
                message=f"{user_name} さんが「{event.title}」に参加登録しました！",
                link_url=f"/events?event_id={event.id}",
            )
            db.add(notif)

    record_audit_log(
        db,
        operator_id=user_id,
        action=action_log,
        target_entity="study_event",
        target_id=event_id,
        details=f"User {user_id} toggled participation on event {event_id} (attending={is_participating})",
    )
    db.commit()

    # 最新の参加者数と満席フラグを再計算
    new_active_count = len([p for p in event.participants if p.status == "attending"])
    is_full = bool(event.capacity and new_active_count >= event.capacity)

    return {
        "event_id": event_id,
        "is_participating": is_participating,
        "participant_count": new_active_count,
        "is_full": is_full,
    }


def add_points_to_user_skill(db: Session, user_id: int, skill_id: int, points: int) -> models.UserSkill:
    """ユーザーのスキルにポイントを加算し、レベルを再計算"""
    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == user_id, models.UserSkill.skill_id == skill_id)
        .first()
    )
    if not user_skill:
        user_skill = models.UserSkill(
            user_id=user_id,
            skill_id=skill_id,
            total_point=0,
            level=1,
        )
        db.add(user_skill)
        db.flush()

    user_skill.total_point += points

    # 閾値に基づいてレベル再計算
    thresholds = (
        db.query(models.SkillThreshold)
        .filter(models.SkillThreshold.skill_id == skill_id)
        .order_by(models.SkillThreshold.level.asc())
        .all()
    )
    new_level = 1
    if thresholds:
        for th in thresholds:
            if th.min_point <= user_skill.total_point:
                new_level = th.level
    else:
        tp = user_skill.total_point
        if tp >= 101:
            new_level = 5
        elif tp >= 61:
            new_level = 4
        elif tp >= 31:
            new_level = 3
        elif tp >= 11:
            new_level = 2
        else:
            new_level = 1

    user_skill.level = new_level
    return user_skill


def complete_study_event(db: Session, event_id: int, user: models.User) -> schemas.StudyEventCompleteResponse:
    """勉強会イベントの開催完了・実績確定処理（登壇者+2pt/参加者+1pt、登壇バッジ付与、通知送付）"""
    event = (
        db.query(models.StudyEvent)
        .options(
            joinedload(models.StudyEvent.organizer),
            joinedload(models.StudyEvent.skill),
            selectinload(models.StudyEvent.participants).joinedload(models.StudyEventParticipant.user),
        )
        .filter(models.StudyEvent.id == event_id)
        .first()
    )
    if not event:
        raise HTTPException(status_code=404, detail="イベントが見つかりません。")

    if event.organizer_id != user.id and user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="イベントの開催完了を確定できるのは主催者または管理者のみです。")

    if event.status == "completed":
        raise HTTPException(status_code=400, detail="このイベントは既に開催完了・実績確定済みです。")

    # ステータス更新
    event.status = "completed"
    event.completed_at = datetime.utcnow()

    organizer_points_added = 0
    participant_points_added = 0
    badge_awarded_name = None

    # スキル加点（イベントにスキルが紐付いている場合）
    if event.skill_id:
        # 主催者（登壇者）: +2pt
        add_points_to_user_skill(db, event.organizer_id, event.skill_id, 2)
        organizer_points_added = 2

        # 参加者: +1pt（主催者除く）
        for p in event.participants:
            if p.status == "attending" and p.user_id != event.organizer_id:
                add_points_to_user_skill(db, p.user_id, event.skill_id, 1)
                participant_points_added = 1

    # 主催者に「勉強会スピーカー」バッジを付与
    speaker_badge = db.query(models.Badge).filter(models.Badge.name == "勉強会スピーカー").first()
    if not speaker_badge:
        speaker_badge = models.Badge(
            name="勉強会スピーカー",
            badge_tier="gold",
            icon_type="award",
            description="社内勉強会やLT会で登壇・主催したナレッジリーダーに授与される称号",
        )
        db.add(speaker_badge)
        db.flush()

    awarded = award_badge(db, event.organizer_id, speaker_badge.id)
    if awarded:
        badge_awarded_name = speaker_badge.name

    # 通知発行
    skill_info = f"（対象スキル: {event.skill.name}）" if event.skill else ""

    # 主催者への通知
    create_notification(
        db,
        user_id=event.organizer_id,
        notification_type="event_completed",
        title="勉強会主催の実績が確定しました",
        message=f"勉強会「{event.title}」の開催を完了しました。登壇ボーナス（+{organizer_points_added}pt）{skill_info}が付与され、「勉強会スピーカー」バッジを獲得しました！",
        link_url=f"/events?event_id={event.id}",
    )

    # 参加者への通知
    updated_participants_count = 0
    for p in event.participants:
        if p.status == "attending" and p.user_id != event.organizer_id:
            updated_participants_count += 1
            create_notification(
                db,
                user_id=p.user_id,
                notification_type="event_completed",
                title="勉強会の参加実績が確定しました",
                message=f"勉強会「{event.title}」の開催が完了し、参加スキルポイント（+{participant_points_added}pt）{skill_info}が付与されました。",
                link_url=f"/events?event_id={event.id}",
            )

    record_audit_log(
        db,
        operator_id=user.id,
        action="COMPLETE_STUDY_EVENT",
        target_entity="study_event",
        target_id=event.id,
        details=f"User {user.id} marked event {event.id} as completed. Org points: +{organizer_points_added}, Part points: +{participant_points_added}",
    )

    db.commit()

    return schemas.StudyEventCompleteResponse(
        event_id=event.id,
        status="completed",
        organizer_id=event.organizer_id,
        organizer_name=event.organizer.name if event.organizer else "不明",
        organizer_points_added=organizer_points_added,
        participant_points_added=participant_points_added,
        participants_updated_count=updated_participants_count,
        badge_awarded_to_organizer=badge_awarded_name,
        message=f"勉強会「{event.title}」の開催完了・実績を確定しました。",
    )






