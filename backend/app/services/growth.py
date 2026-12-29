import json
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.core.time import utc_now
from app.schemas.growth import GrowthActiveProjectBrief
from app.services.shared.audit import record_audit_log
from app.services.shared.notifications import create_notification
from app.services.shared.permissions import (
    can_review_skill_endorsement,
    check_growth_view_permission,
    get_all_subordinate_ids,
)


def _parse_json_items(raw: Optional[str]) -> List[Dict[str, Any]]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _serialize_key_results(items: List[schemas.GoalKeyResultItem]) -> str:
    return json.dumps([item.model_dump() for item in items], ensure_ascii=False)


def _serialize_action_items(items: List[schemas.OneOnOneActionItem]) -> str:
    return json.dumps([item.model_dump() for item in items], ensure_ascii=False)


def _require_growth_view(db: Session, target_user_id: int, viewer: models.User) -> models.User:
    if not check_growth_view_permission(db, target_user_id=target_user_id, viewer_user_id=viewer.id, viewer=viewer):
        raise HTTPException(
            status_code=403,
            detail="対象メンバーの1on1ログ・目標を閲覧または操作する権限がありません（本人・全階層上長・管理者のみ）",
        )
    target = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.id == target_user_id)
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="対象ユーザーが見つかりません")
    return target


def _build_goal_response(goal: models.UserGoal) -> schemas.UserGoalResponse:
    raw_krs = _parse_json_items(goal.key_results)
    krs = [
        schemas.GoalKeyResultItem(
            title=str(kr.get("title", "")),
            current=float(kr.get("current", 0)),
            target=float(kr.get("target", 100)),
            unit=str(kr.get("unit", "%")),
            done=bool(kr.get("done", False)),
        )
        for kr in raw_krs
        if isinstance(kr, dict)
    ]
    return schemas.UserGoalResponse(
        id=goal.id,
        user_id=goal.user_id,
        user_name=goal.user.name if goal.user else "不明なユーザー",
        period_label=goal.period_label,
        title=goal.title,
        description=goal.description,
        category=goal.category,
        target_skill_id=goal.target_skill_id,
        target_skill_name=goal.target_skill.name if goal.target_skill else None,
        target_course_id=goal.target_course_id,
        target_course_title=goal.target_course.title if goal.target_course else None,
        key_results=krs,
        progress_pct=goal.progress_pct,
        status=goal.status,
        due_date=goal.due_date,
        created_by_id=goal.created_by_id,
        created_by_name=goal.created_by.name if goal.created_by else None,
        created_at=goal.created_at,
        updated_at=goal.updated_at,
    )


def _build_one_on_one_response(log: models.OneOnOneLog) -> schemas.OneOnOneLogResponse:
    raw_items = _parse_json_items(log.action_items)
    items = [
        schemas.OneOnOneActionItem(
            title=str(ai.get("title", "")),
            owner=ai.get("owner"),
            due_date=ai.get("due_date"),
            done=bool(ai.get("done", False)),
        )
        for ai in raw_items
        if isinstance(ai, dict)
    ]
    return schemas.OneOnOneLogResponse(
        id=log.id,
        member_id=log.member_id,
        member_name=log.member.name if log.member else "不明なユーザー",
        supervisor_id=log.supervisor_id,
        supervisor_name=log.supervisor.name if log.supervisor else None,
        meeting_date=log.meeting_date,
        agenda=log.agenda,
        summary=log.summary,
        action_items=items,
        condition_score=log.condition_score,
        next_meeting_date=log.next_meeting_date,
        created_by_id=log.created_by_id,
        created_by_name=log.created_by.name if log.created_by else None,
        created_at=log.created_at,
        updated_at=log.updated_at,
    )


def _build_endorsement_response(
    req: models.SkillEndorsementRequest,
    user_skill: Optional[models.UserSkill],
) -> schemas.SkillEndorsementResponse:
    assignment_project_name = None
    if req.assignment and req.assignment.project:
        assignment_project_name = req.assignment.project.name
    return schemas.SkillEndorsementResponse(
        id=req.id,
        user_id=req.user_id,
        user_name=req.user.name if req.user else "不明なユーザー",
        user_department=req.user.department if req.user else None,
        skill_id=req.skill_id,
        skill_name=req.skill.name if req.skill else "不明なスキル",
        category_name=req.skill.category.name if (req.skill and req.skill.category) else None,
        self_level=user_skill.level if user_skill else 1,
        current_endorsed_level=user_skill.endorsed_level if user_skill else None,
        requested_level=req.requested_level,
        evidence_note=req.evidence_note,
        evidence_url=req.evidence_url,
        assignment_id=req.assignment_id,
        assignment_project_name=assignment_project_name,
        status=req.status,
        reviewer_id=req.reviewer_id,
        reviewer_name=req.reviewer.name if req.reviewer else None,
        review_comment=req.review_comment,
        reviewed_at=req.reviewed_at,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


def _load_user_skill_map_for_pairs(
    db: Session,
    requests: List[models.SkillEndorsementRequest],
) -> Dict[tuple, models.UserSkill]:
    if not requests:
        return {}
    user_ids = list({r.user_id for r in requests})
    skill_ids = list({r.skill_id for r in requests})
    rows = (
        db.query(models.UserSkill)
        .filter(
            models.UserSkill.user_id.in_(user_ids),
            models.UserSkill.skill_id.in_(skill_ids),
        )
        .all()
    )
    return {(us.user_id, us.skill_id): us for us in rows}


def get_accessible_members(db: Session, current_user: models.User) -> List[schemas.GrowthAccessibleMemberResponse]:
    direct_sub_ids = {
        r[0]
        for r in db.query(models.UserSupervisor.subordinate_id)
        .filter(models.UserSupervisor.supervisor_id == current_user.id)
        .all()
    }
    all_sub_ids = get_all_subordinate_ids(db, current_user.id)

    query = (
        db.query(models.User)
        .options(joinedload(models.User.target_job_type))
        .filter(models.User.is_active == True)
    )
    if current_user.role != "admin":
        allowed_ids = list(all_sub_ids | {current_user.id})
        query = query.filter(models.User.id.in_(allowed_ids))

    users = query.all()
    users.sort(key=lambda u: (0 if u.id == current_user.id else 1, u.name or "", u.id))

    user_ids = [u.id for u in users]
    pending_endorsements_map: Dict[int, int] = {}
    goals_in_progress_map: Dict[int, int] = {}
    latest_condition_map: Dict[int, Optional[int]] = {}
    if user_ids:
        pending_rows = (
            db.query(
                models.SkillEndorsementRequest.user_id,
                func.count(models.SkillEndorsementRequest.id),
            )
            .filter(
                models.SkillEndorsementRequest.user_id.in_(user_ids),
                models.SkillEndorsementRequest.status == "pending",
            )
            .group_by(models.SkillEndorsementRequest.user_id)
            .all()
        )
        pending_endorsements_map = {uid: cnt for uid, cnt in pending_rows}

        goals_rows = (
            db.query(models.UserGoal.user_id, func.count(models.UserGoal.id))
            .filter(
                models.UserGoal.user_id.in_(user_ids),
                models.UserGoal.status == "in_progress",
            )
            .group_by(models.UserGoal.user_id)
            .all()
        )
        goals_in_progress_map = {uid: cnt for uid, cnt in goals_rows}

        log_rows = (
            db.query(models.OneOnOneLog.member_id, models.OneOnOneLog.condition_score)
            .filter(
                models.OneOnOneLog.member_id.in_(user_ids),
                models.OneOnOneLog.condition_score.isnot(None),
            )
            .order_by(models.OneOnOneLog.meeting_date.desc(), models.OneOnOneLog.id.desc())
            .all()
        )
        for member_id, score in log_rows:
            if member_id not in latest_condition_map:
                latest_condition_map[member_id] = score

    result: List[schemas.GrowthAccessibleMemberResponse] = []
    for u in users:
        is_self = u.id == current_user.id
        if is_self:
            relation_label = "本人"
        elif u.id in direct_sub_ids:
            relation_label = "直属部下"
        elif u.id in all_sub_ids:
            relation_label = "配下メンバー"
        else:
            relation_label = "社員（管理者閲覧）"
        result.append(
            schemas.GrowthAccessibleMemberResponse(
                id=u.id,
                name=u.name,
                email=u.email,
                role=u.role,
                department=u.department,
                target_job_type_id=u.target_job_type_id,
                target_job_type_name=u.target_job_type.name if u.target_job_type else None,
                is_self=is_self,
                relation_label=relation_label,
                pending_endorsements_count=pending_endorsements_map.get(u.id, 0),
                goals_in_progress_count=goals_in_progress_map.get(u.id, 0),
                latest_condition_score=latest_condition_map.get(u.id),
            )
        )
    return result


def get_member_summary(
    db: Session,
    target_user_id: int,
    current_user: models.User,
) -> schemas.GrowthMemberSummaryResponse:
    target = _require_growth_view(db, target_user_id=target_user_id, viewer=current_user)

    user_skills = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == target_user_id)
        .all()
    )
    us_map = {us.skill_id: us for us in user_skills}

    skill_gaps: List[schemas.GrowthSkillGapItem] = []
    if target.target_job_type_id is not None:
        benchmarks = (
            db.query(models.JobTypeSkill)
            .options(joinedload(models.JobTypeSkill.skill))
            .filter(models.JobTypeSkill.job_type_id == target.target_job_type_id)
            .all()
        )
        for bm in benchmarks:
            us = us_map.get(bm.skill_id)
            curr_lvl = us.level if us else 1
            gap = bm.target_level - curr_lvl
            if gap > 0:
                skill_gaps.append(
                    schemas.GrowthSkillGapItem(
                        skill_id=bm.skill_id,
                        skill_name=bm.skill.name if bm.skill else f"Skill #{bm.skill_id}",
                        current_level=curr_lvl,
                        endorsed_level=us.endorsed_level if us else None,
                        target_level=bm.target_level,
                        gap=gap,
                    )
                )
        skill_gaps.sort(key=lambda g: (-g.gap, -g.target_level, g.skill_id))
        skill_gaps = skill_gaps[:5]

    histories = (
        db.query(models.UserSkillHistory)
        .filter(models.UserSkillHistory.user_id == target_user_id)
        .order_by(models.UserSkillHistory.created_at.desc(), models.UserSkillHistory.id.desc())
        .limit(5)
        .all()
    )
    skill_name_map = {s.id: s.name for s in db.query(models.Skill).all()}
    recent_histories = [
        schemas.GrowthSkillHistoryBrief(
            id=h.id,
            skill_id=h.skill_id,
            skill_name=skill_name_map.get(h.skill_id, f"Skill #{h.skill_id}"),
            previous_level=h.previous_level,
            new_level=h.new_level,
            created_at=h.created_at,
        )
        for h in histories
    ]

    goals = db.query(models.UserGoal).filter(models.UserGoal.user_id == target_user_id).all()
    goals_total = len(goals)
    goals_achieved = sum(1 for g in goals if g.status == "achieved")
    goals_in_progress = sum(1 for g in goals if g.status == "in_progress")
    avg_goal_progress_pct = int(round(sum(g.progress_pct for g in goals) / goals_total)) if goals_total > 0 else 0

    logs = (
        db.query(models.OneOnOneLog)
        .filter(models.OneOnOneLog.member_id == target_user_id)
        .order_by(models.OneOnOneLog.meeting_date.desc(), models.OneOnOneLog.id.desc())
        .all()
    )
    latest_log = logs[0] if logs else None
    pending_action_items_count = 0
    for lg in logs:
        for ai in _parse_json_items(lg.action_items):
            if isinstance(ai, dict) and not bool(ai.get("done", False)):
                pending_action_items_count += 1

    pending_endorsements_count = (
        db.query(models.SkillEndorsementRequest)
        .filter(
            models.SkillEndorsementRequest.user_id == target_user_id,
            models.SkillEndorsementRequest.status == "pending",
        )
        .count()
    )
    endorsed_skills_count = sum(1 for us in user_skills if us.endorsed_level is not None)

    today = date.today()
    releasing_cutoff = today + timedelta(days=60)
    assignments = (
        db.query(models.ProjectAssignment)
        .options(
            joinedload(models.ProjectAssignment.project).joinedload(models.Project.account)
        )
        .filter(
            models.ProjectAssignment.user_id == target_user_id,
            models.ProjectAssignment.status == "active",
        )
        .all()
    )
    assignments.sort(key=lambda a: (a.end_date is None, a.end_date or date.max, a.id))
    active_projects = [
        GrowthActiveProjectBrief(
            assignment_id=a.id,
            project_id=a.project_id,
            project_name=a.project.name if a.project else f"Project #{a.project_id}",
            account_name=(
                a.project.account.name
                if (a.project and a.project.account)
                else (a.project.client_name if a.project else None)
            ),
            role_name=a.role_name,
            allocation_percentage=a.allocation_percentage or 0,
            end_date=a.end_date,
            is_releasing_soon=bool(a.end_date and today <= a.end_date <= releasing_cutoff),
        )
        for a in assignments
    ]
    total_allocation_pct = sum(a.allocation_percentage or 0 for a in assignments)
    has_releasing_soon_project = any(p.is_releasing_soon for p in active_projects)

    return schemas.GrowthMemberSummaryResponse(
        user_id=target.id,
        user_name=target.name,
        email=target.email,
        role=target.role,
        department=target.department,
        is_mentor=bool(target.is_mentor),
        target_job_type_id=target.target_job_type_id,
        target_job_type_name=target.target_job_type.name if target.target_job_type else None,
        target_career_notes=target.target_career_notes,
        skill_gaps=skill_gaps,
        recent_skill_histories=recent_histories,
        goals_total=goals_total,
        goals_achieved=goals_achieved,
        goals_in_progress=goals_in_progress,
        avg_goal_progress_pct=avg_goal_progress_pct,
        latest_one_on_one_date=latest_log.meeting_date if latest_log else None,
        latest_condition_score=latest_log.condition_score if latest_log else None,
        pending_action_items_count=pending_action_items_count,
        pending_endorsements_count=pending_endorsements_count,
        endorsed_skills_count=endorsed_skills_count,
        active_projects=active_projects,
        total_allocation_pct=total_allocation_pct,
        has_releasing_soon_project=has_releasing_soon_project,
    )


def list_goals(
    db: Session,
    current_user: models.User,
    user_id: Optional[int] = None,
    period_label: Optional[str] = None,
    status: Optional[str] = None,
) -> List[schemas.UserGoalResponse]:
    target_user_id = user_id if user_id is not None else current_user.id
    _require_growth_view(db, target_user_id=target_user_id, viewer=current_user)

    query = (
        db.query(models.UserGoal)
        .options(
            joinedload(models.UserGoal.user),
            joinedload(models.UserGoal.target_skill),
            joinedload(models.UserGoal.target_course),
            joinedload(models.UserGoal.created_by),
        )
        .filter(models.UserGoal.user_id == target_user_id)
    )
    if period_label:
        query = query.filter(models.UserGoal.period_label == period_label)
    if status:
        if status not in schemas.VALID_GOAL_STATUSES:
            raise HTTPException(status_code=400, detail="不正な目標ステータスです")
        query = query.filter(models.UserGoal.status == status)

    goals = query.order_by(models.UserGoal.updated_at.desc(), models.UserGoal.id.desc()).all()
    return [_build_goal_response(g) for g in goals]


def _validate_goal_fields(
    db: Session,
    category: Optional[str],
    status: Optional[str],
    target_skill_id: Optional[int],
    target_course_id: Optional[int],
) -> None:
    if category is not None and category not in schemas.VALID_GOAL_CATEGORIES:
        raise HTTPException(status_code=400, detail="目標カテゴリは skill / career / project / other のいずれかを指定してください")
    if status is not None and status not in schemas.VALID_GOAL_STATUSES:
        raise HTTPException(status_code=400, detail="目標ステータスは not_started / in_progress / achieved / paused のいずれかを指定してください")
    if target_skill_id is not None:
        if not db.query(models.Skill.id).filter(models.Skill.id == target_skill_id).first():
            raise HTTPException(status_code=404, detail="指定されたスキルが見つかりません")
    if target_course_id is not None:
        if not db.query(models.Course.id).filter(models.Course.id == target_course_id).first():
            raise HTTPException(status_code=404, detail="指定された学習コースが見つかりません")


def create_goal(
    db: Session,
    current_user: models.User,
    payload: schemas.UserGoalCreate,
) -> schemas.UserGoalResponse:
    target_user_id = payload.user_id if payload.user_id is not None else current_user.id
    _require_growth_view(db, target_user_id=target_user_id, viewer=current_user)
    _validate_goal_fields(
        db,
        category=payload.category,
        status=payload.status,
        target_skill_id=payload.target_skill_id,
        target_course_id=payload.target_course_id,
    )

    progress_pct = payload.progress_pct
    if progress_pct is None:
        if payload.key_results:
            done_count = sum(1 for kr in payload.key_results if kr.done)
            progress_pct = int(round((done_count / len(payload.key_results)) * 100))
        elif payload.status == "achieved":
            progress_pct = 100
        else:
            progress_pct = 0

    goal = models.UserGoal(
        user_id=target_user_id,
        period_label=payload.period_label.strip(),
        title=payload.title.strip(),
        description=payload.description,
        category=payload.category,
        target_skill_id=payload.target_skill_id,
        target_course_id=payload.target_course_id,
        key_results=_serialize_key_results(payload.key_results),
        progress_pct=progress_pct,
        status=payload.status,
        due_date=payload.due_date,
        created_by_id=current_user.id,
    )
    db.add(goal)
    db.flush()

    record_audit_log(
        db,
        operator_id=current_user.id,
        action="CREATE_USER_GOAL",
        target_entity="user_goal",
        target_id=goal.id,
        details=f"user_id={target_user_id}, title={goal.title}",
    )

    loaded = (
        db.query(models.UserGoal)
        .options(
            joinedload(models.UserGoal.user),
            joinedload(models.UserGoal.target_skill),
            joinedload(models.UserGoal.target_course),
            joinedload(models.UserGoal.created_by),
        )
        .filter(models.UserGoal.id == goal.id)
        .first()
    )
    return _build_goal_response(loaded)


def update_goal(
    db: Session,
    goal_id: int,
    current_user: models.User,
    payload: schemas.UserGoalUpdate,
) -> schemas.UserGoalResponse:
    goal = db.query(models.UserGoal).filter(models.UserGoal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="指定された目標が見つかりません")
    _require_growth_view(db, target_user_id=goal.user_id, viewer=current_user)

    fields_set = payload.model_fields_set
    _validate_goal_fields(
        db,
        category=payload.category if "category" in fields_set else None,
        status=payload.status if "status" in fields_set else None,
        target_skill_id=payload.target_skill_id if "target_skill_id" in fields_set else None,
        target_course_id=payload.target_course_id if "target_course_id" in fields_set else None,
    )

    if "period_label" in fields_set and payload.period_label is not None:
        goal.period_label = payload.period_label.strip()
    if "title" in fields_set and payload.title is not None:
        goal.title = payload.title.strip()
    if "description" in fields_set:
        goal.description = payload.description
    if "category" in fields_set and payload.category is not None:
        goal.category = payload.category
    if "target_skill_id" in fields_set:
        goal.target_skill_id = payload.target_skill_id
    if "target_course_id" in fields_set:
        goal.target_course_id = payload.target_course_id
    if "key_results" in fields_set and payload.key_results is not None:
        goal.key_results = _serialize_key_results(payload.key_results)
    if "progress_pct" in fields_set and payload.progress_pct is not None:
        goal.progress_pct = payload.progress_pct
    if "status" in fields_set and payload.status is not None:
        goal.status = payload.status
    if "due_date" in fields_set:
        goal.due_date = payload.due_date

    record_audit_log(
        db,
        operator_id=current_user.id,
        action="UPDATE_USER_GOAL",
        target_entity="user_goal",
        target_id=goal.id,
        details=f"user_id={goal.user_id}, status={goal.status}, progress_pct={goal.progress_pct}",
    )

    loaded = (
        db.query(models.UserGoal)
        .options(
            joinedload(models.UserGoal.user),
            joinedload(models.UserGoal.target_skill),
            joinedload(models.UserGoal.target_course),
            joinedload(models.UserGoal.created_by),
        )
        .filter(models.UserGoal.id == goal.id)
        .first()
    )
    return _build_goal_response(loaded)


def delete_goal(
    db: Session,
    goal_id: int,
    current_user: models.User,
) -> schemas.GrowthDeleteResponse:
    goal = db.query(models.UserGoal).filter(models.UserGoal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="指定された目標が見つかりません")
    _require_growth_view(db, target_user_id=goal.user_id, viewer=current_user)

    target_uid = goal.user_id
    title = goal.title
    db.delete(goal)
    record_audit_log(
        db,
        operator_id=current_user.id,
        action="DELETE_USER_GOAL",
        target_entity="user_goal",
        target_id=goal_id,
        details=f"user_id={target_uid}, title={title}",
    )
    return schemas.GrowthDeleteResponse(message="目標を削除しました", id=goal_id)


def list_one_on_ones(
    db: Session,
    current_user: models.User,
    user_id: Optional[int] = None,
) -> List[schemas.OneOnOneLogResponse]:
    target_user_id = user_id if user_id is not None else current_user.id
    _require_growth_view(db, target_user_id=target_user_id, viewer=current_user)

    logs = (
        db.query(models.OneOnOneLog)
        .options(
            joinedload(models.OneOnOneLog.member),
            joinedload(models.OneOnOneLog.supervisor),
            joinedload(models.OneOnOneLog.created_by),
        )
        .filter(models.OneOnOneLog.member_id == target_user_id)
        .order_by(models.OneOnOneLog.meeting_date.desc(), models.OneOnOneLog.id.desc())
        .all()
    )
    return [_build_one_on_one_response(lg) for lg in logs]


def create_one_on_one(
    db: Session,
    current_user: models.User,
    payload: schemas.OneOnOneLogCreate,
) -> schemas.OneOnOneLogResponse:
    member_id = payload.member_id if payload.member_id is not None else current_user.id
    member = _require_growth_view(db, target_user_id=member_id, viewer=current_user)

    supervisor_id = payload.supervisor_id
    if supervisor_id is None and current_user.id != member_id:
        supervisor_id = current_user.id
    if supervisor_id is not None:
        sup = db.query(models.User).filter(models.User.id == supervisor_id).first()
        if not sup:
            raise HTTPException(status_code=404, detail="指定された上長ユーザーが見つかりません")

    log = models.OneOnOneLog(
        member_id=member_id,
        supervisor_id=supervisor_id,
        meeting_date=payload.meeting_date,
        agenda=payload.agenda,
        summary=payload.summary.strip(),
        action_items=_serialize_action_items(payload.action_items),
        condition_score=payload.condition_score,
        next_meeting_date=payload.next_meeting_date,
        created_by_id=current_user.id,
    )
    db.add(log)
    db.flush()

    record_audit_log(
        db,
        operator_id=current_user.id,
        action="CREATE_ONE_ON_ONE_LOG",
        target_entity="one_on_one_log",
        target_id=log.id,
        details=f"member_id={member_id}, supervisor_id={supervisor_id}, date={payload.meeting_date.isoformat()}",
    )

    notify_user_id: Optional[int] = None
    if current_user.id == member_id:
        if supervisor_id and supervisor_id != current_user.id:
            notify_user_id = supervisor_id
    else:
        notify_user_id = member_id

    if notify_user_id is not None:
        create_notification(
            db,
            user_id=notify_user_id,
            sender_id=current_user.id,
            notification_type="one_on_one",
            title="1on1 ログが記録されました",
            message=f"{current_user.name} さんが {payload.meeting_date.isoformat()} の1on1ログ（対象: {member.name}）を登録しました。",
            link_url="/growth",
        )

    loaded = (
        db.query(models.OneOnOneLog)
        .options(
            joinedload(models.OneOnOneLog.member),
            joinedload(models.OneOnOneLog.supervisor),
            joinedload(models.OneOnOneLog.created_by),
        )
        .filter(models.OneOnOneLog.id == log.id)
        .first()
    )
    return _build_one_on_one_response(loaded)


def update_one_on_one(
    db: Session,
    log_id: int,
    current_user: models.User,
    payload: schemas.OneOnOneLogUpdate,
) -> schemas.OneOnOneLogResponse:
    log = db.query(models.OneOnOneLog).filter(models.OneOnOneLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="指定された1on1ログが見つかりません")
    _require_growth_view(db, target_user_id=log.member_id, viewer=current_user)

    fields_set = payload.model_fields_set
    if "supervisor_id" in fields_set:
        if payload.supervisor_id is not None:
            if not db.query(models.User.id).filter(models.User.id == payload.supervisor_id).first():
                raise HTTPException(status_code=404, detail="指定された上長ユーザーが見つかりません")
        log.supervisor_id = payload.supervisor_id
    if "meeting_date" in fields_set and payload.meeting_date is not None:
        log.meeting_date = payload.meeting_date
    if "agenda" in fields_set:
        log.agenda = payload.agenda
    if "summary" in fields_set and payload.summary is not None:
        log.summary = payload.summary.strip()
    if "action_items" in fields_set and payload.action_items is not None:
        log.action_items = _serialize_action_items(payload.action_items)
    if "condition_score" in fields_set:
        log.condition_score = payload.condition_score
    if "next_meeting_date" in fields_set:
        log.next_meeting_date = payload.next_meeting_date

    record_audit_log(
        db,
        operator_id=current_user.id,
        action="UPDATE_ONE_ON_ONE_LOG",
        target_entity="one_on_one_log",
        target_id=log.id,
        details=f"member_id={log.member_id}, date={log.meeting_date.isoformat()}",
    )

    loaded = (
        db.query(models.OneOnOneLog)
        .options(
            joinedload(models.OneOnOneLog.member),
            joinedload(models.OneOnOneLog.supervisor),
            joinedload(models.OneOnOneLog.created_by),
        )
        .filter(models.OneOnOneLog.id == log.id)
        .first()
    )
    return _build_one_on_one_response(loaded)


def delete_one_on_one(
    db: Session,
    log_id: int,
    current_user: models.User,
) -> schemas.GrowthDeleteResponse:
    log = db.query(models.OneOnOneLog).filter(models.OneOnOneLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="指定された1on1ログが見つかりません")
    _require_growth_view(db, target_user_id=log.member_id, viewer=current_user)

    member_id = log.member_id
    db.delete(log)
    record_audit_log(
        db,
        operator_id=current_user.id,
        action="DELETE_ONE_ON_ONE_LOG",
        target_entity="one_on_one_log",
        target_id=log_id,
        details=f"member_id={member_id}",
    )
    return schemas.GrowthDeleteResponse(message="1on1ログを削除しました", id=log_id)


def list_skill_endorsements(
    db: Session,
    current_user: models.User,
    scope: str = "mine",
    user_id: Optional[int] = None,
    status: Optional[str] = None,
) -> List[schemas.SkillEndorsementResponse]:
    if scope not in ("mine", "reviewable", "user"):
        raise HTTPException(status_code=400, detail="scope は mine / reviewable / user のいずれかを指定してください")
    if status is not None and status not in schemas.VALID_ENDORSEMENT_STATUSES:
        raise HTTPException(status_code=400, detail="status は pending / approved / rejected のいずれかを指定してください")

    query = db.query(models.SkillEndorsementRequest).options(
        joinedload(models.SkillEndorsementRequest.user),
        joinedload(models.SkillEndorsementRequest.skill).joinedload(models.Skill.category),
        joinedload(models.SkillEndorsementRequest.assignment).joinedload(models.ProjectAssignment.project),
        joinedload(models.SkillEndorsementRequest.reviewer),
    )

    if scope == "mine":
        query = query.filter(models.SkillEndorsementRequest.user_id == current_user.id)
    elif scope == "user":
        target_uid = user_id if user_id is not None else current_user.id
        _require_growth_view(db, target_user_id=target_uid, viewer=current_user)
        query = query.filter(models.SkillEndorsementRequest.user_id == target_uid)
    else:  # reviewable
        query = query.filter(models.SkillEndorsementRequest.user_id != current_user.id)
        if current_user.role != "admin" and not bool(current_user.is_mentor):
            sub_ids = get_all_subordinate_ids(db, current_user.id)
            if not sub_ids:
                return []
            query = query.filter(models.SkillEndorsementRequest.user_id.in_(list(sub_ids)))

    if status:
        query = query.filter(models.SkillEndorsementRequest.status == status)

    rows = query.order_by(
        models.SkillEndorsementRequest.created_at.desc(),
        models.SkillEndorsementRequest.id.desc(),
    ).all()
    us_map = _load_user_skill_map_for_pairs(db, rows)
    return [_build_endorsement_response(r, us_map.get((r.user_id, r.skill_id))) for r in rows]


def create_skill_endorsement(
    db: Session,
    current_user: models.User,
    payload: schemas.SkillEndorsementCreate,
) -> schemas.SkillEndorsementResponse:
    skill = db.query(models.Skill).filter(models.Skill.id == payload.skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="指定されたスキルが見つかりません")

    if payload.assignment_id is not None:
        assignment = (
            db.query(models.ProjectAssignment)
            .filter(models.ProjectAssignment.id == payload.assignment_id)
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="指定された参画案件が見つかりません")
        if assignment.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="他社員の参画案件を証跡として紐付けることはできません")

    duplicate = (
        db.query(models.SkillEndorsementRequest)
        .filter(
            models.SkillEndorsementRequest.user_id == current_user.id,
            models.SkillEndorsementRequest.skill_id == payload.skill_id,
            models.SkillEndorsementRequest.status == "pending",
        )
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="このスキルにはすでに承認待ちの公認申請があります")

    req = models.SkillEndorsementRequest(
        user_id=current_user.id,
        skill_id=payload.skill_id,
        requested_level=payload.requested_level,
        evidence_note=payload.evidence_note,
        evidence_url=payload.evidence_url,
        assignment_id=payload.assignment_id,
        status="pending",
    )
    db.add(req)
    db.flush()

    record_audit_log(
        db,
        operator_id=current_user.id,
        action="REQUEST_SKILL_ENDORSEMENT",
        target_entity="skill_endorsement_request",
        target_id=req.id,
        details=f"skill_id={payload.skill_id}, requested_level={payload.requested_level}",
    )

    supervisor_rels = (
        db.query(models.UserSupervisor)
        .options(joinedload(models.UserSupervisor.supervisor))
        .filter(models.UserSupervisor.subordinate_id == current_user.id)
        .all()
    )
    for rel in supervisor_rels:
        sup = rel.supervisor
        if sup and sup.is_active and sup.id != current_user.id:
            create_notification(
                db,
                user_id=sup.id,
                sender_id=current_user.id,
                notification_type="skill_endorsement_request",
                title="スキル公認の承認申請が届きました",
                message=f"{current_user.name} さんから「{skill.name} (Lv.{payload.requested_level})」の公認申請が届いています。",
                link_url="/growth",
            )

    loaded = (
        db.query(models.SkillEndorsementRequest)
        .options(
            joinedload(models.SkillEndorsementRequest.user),
            joinedload(models.SkillEndorsementRequest.skill).joinedload(models.Skill.category),
            joinedload(models.SkillEndorsementRequest.assignment).joinedload(models.ProjectAssignment.project),
            joinedload(models.SkillEndorsementRequest.reviewer),
        )
        .filter(models.SkillEndorsementRequest.id == req.id)
        .first()
    )
    us = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == current_user.id, models.UserSkill.skill_id == payload.skill_id)
        .first()
    )
    return _build_endorsement_response(loaded, us)


def review_skill_endorsement(
    db: Session,
    request_id: int,
    current_user: models.User,
    payload: schemas.SkillEndorsementReviewRequest,
) -> schemas.SkillEndorsementResponse:
    req = (
        db.query(models.SkillEndorsementRequest)
        .options(joinedload(models.SkillEndorsementRequest.skill))
        .filter(models.SkillEndorsementRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="指定されたスキル公認申請が見つかりません")

    if not can_review_skill_endorsement(db, target_user_id=req.user_id, reviewer=current_user):
        raise HTTPException(
            status_code=403,
            detail="このスキル公認申請を審査する権限がありません（自己承認不可・上長/メンター/管理者のみ）",
        )

    if req.status != "pending":
        raise HTTPException(status_code=400, detail="この申請はすでに審査済みです")

    if payload.decision not in schemas.VALID_ENDORSEMENT_DECISIONS:
        raise HTTPException(status_code=400, detail="decision は approved または rejected を指定してください")

    now_dt = utc_now()
    req.status = payload.decision
    req.reviewer_id = current_user.id
    req.review_comment = payload.review_comment
    req.reviewed_at = now_dt

    user_skill = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == req.user_id, models.UserSkill.skill_id == req.skill_id)
        .first()
    )

    skill_name = req.skill.name if req.skill else f"Skill #{req.skill_id}"

    if payload.decision == "approved":
        if not user_skill:
            user_skill = models.UserSkill(
                user_id=req.user_id,
                skill_id=req.skill_id,
                total_point=0,
                level=1,
            )
            db.add(user_skill)
        user_skill.endorsed_level = req.requested_level
        user_skill.endorsed_by_id = current_user.id
        user_skill.endorsed_at = now_dt
        user_skill.endorsement_note = payload.review_comment or req.evidence_note

        record_audit_log(
            db,
            operator_id=current_user.id,
            action="APPROVE_SKILL_ENDORSEMENT",
            target_entity="skill_endorsement_request",
            target_id=req.id,
            details=f"user_id={req.user_id}, skill_id={req.skill_id}, endorsed_level={req.requested_level}",
        )
        create_notification(
            db,
            user_id=req.user_id,
            sender_id=current_user.id,
            notification_type="skill_endorsement_approved",
            title="スキル公認が承認されました",
            message=f"{current_user.name} さんが「{skill_name} (Lv.{req.requested_level})」を公認しました。",
            link_url="/growth",
        )
    else:
        record_audit_log(
            db,
            operator_id=current_user.id,
            action="REJECT_SKILL_ENDORSEMENT",
            target_entity="skill_endorsement_request",
            target_id=req.id,
            details=f"user_id={req.user_id}, skill_id={req.skill_id}, comment={payload.review_comment or ''}",
        )
        create_notification(
            db,
            user_id=req.user_id,
            sender_id=current_user.id,
            notification_type="skill_endorsement_rejected",
            title="スキル公認申請が差し戻されました",
            message=f"{current_user.name} さんが「{skill_name} (Lv.{req.requested_level})」の公認申請を差し戻しました。コメントをご確認ください。",
            link_url="/growth",
        )

    loaded = (
        db.query(models.SkillEndorsementRequest)
        .options(
            joinedload(models.SkillEndorsementRequest.user),
            joinedload(models.SkillEndorsementRequest.skill).joinedload(models.Skill.category),
            joinedload(models.SkillEndorsementRequest.assignment).joinedload(models.ProjectAssignment.project),
            joinedload(models.SkillEndorsementRequest.reviewer),
        )
        .filter(models.SkillEndorsementRequest.id == req.id)
        .first()
    )
    us = (
        db.query(models.UserSkill)
        .filter(models.UserSkill.user_id == req.user_id, models.UserSkill.skill_id == req.skill_id)
        .first()
    )
    return _build_endorsement_response(loaded, us)
