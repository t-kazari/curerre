from typing import Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.schemas.master import VALID_MASTER_OPTION_CATEGORIES
from app.services.shared.audit import record_audit_log


def _require_non_empty(value: str, field_label: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_label}は空文字にできません",
        )
    return trimmed


def _optional_trimmed(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    trimmed = value.strip()
    return trimmed or None


def _validate_option_category(category_key: str) -> str:
    key = category_key.strip()
    if key not in VALID_MASTER_OPTION_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"無効なカテゴリキーです。({', '.join(VALID_MASTER_OPTION_CATEGORIES)} のいずれかを指定してください)",
        )
    return key


def _build_department_response(
    dept: models.Department,
    user_count: int,
) -> schemas.MasterDepartmentResponse:
    return schemas.MasterDepartmentResponse(
        id=dept.id,
        name=dept.name,
        sort_order=dept.sort_order,
        is_active=bool(dept.is_active),
        user_count=user_count,
        created_at=dept.created_at,
        updated_at=dept.updated_at,
    )


def _build_certification_response(
    cert: models.Certification,
    holder_count: int,
) -> schemas.MasterCertificationResponse:
    return schemas.MasterCertificationResponse(
        id=cert.id,
        name=cert.name,
        issuer=cert.issuer,
        holder_count=holder_count,
    )


def _build_track_response(track: models.LearningTrack) -> schemas.MasterTrackResponse:
    courses = [
        schemas.MasterTrackCourseItem(
            course_id=tc.course_id,
            title=tc.course.title if tc.course else f"Course #{tc.course_id}",
            sort_order=tc.sort_order or 0,
            is_published=bool(tc.course.is_published) if tc.course else False,
        )
        for tc in sorted(track.track_courses, key=lambda x: (x.sort_order or 0, x.id))
        if tc.course is not None
    ]
    return schemas.MasterTrackResponse(
        id=track.id,
        title=track.title,
        description=track.description,
        icon_name=track.icon_name or "code",
        target_job_type_id=track.target_job_type_id,
        target_job_type_name=track.target_job_type.name if track.target_job_type else None,
        sort_order=track.sort_order or 0,
        is_published=bool(track.is_published),
        courses=courses,
    )


def _build_study_group_response(
    group: models.StudyGroup,
    member_count: int,
    event_count: int,
) -> schemas.MasterStudyGroupResponse:
    return schemas.MasterStudyGroupResponse(
        id=group.id,
        name=group.name,
        description=group.description,
        category_id=group.category_id,
        category_name=group.category.name if group.category else None,
        leader_id=group.leader_id,
        leader_name=group.leader.name if group.leader else "不明",
        icon_name=group.icon_name or "users",
        is_active=bool(group.is_active),
        member_count=member_count,
        event_count=event_count,
        created_at=group.created_at,
    )


def list_master_options(
    db: Session,
    category_key: Optional[str] = None,
    include_inactive: bool = False,
) -> List[models.MasterOption]:
    query = db.query(models.MasterOption)
    if category_key is not None and category_key.strip():
        validated_key = _validate_option_category(category_key)
        query = query.filter(models.MasterOption.category_key == validated_key)
    if not include_inactive:
        query = query.filter(models.MasterOption.is_active == True)
    return query.order_by(models.MasterOption.sort_order.asc(), models.MasterOption.id.asc()).all()


# ---------------------------------------------------------------------------
# 部署マスタ CRUD
# ---------------------------------------------------------------------------

def list_admin_departments(db: Session) -> List[schemas.MasterDepartmentResponse]:
    depts = (
        db.query(models.Department)
        .order_by(models.Department.sort_order.asc(), models.Department.id.asc())
        .all()
    )
    user_counts: Dict[str, int] = {
        dept_name: cnt
        for dept_name, cnt in (
            db.query(models.User.department, func.count(models.User.id))
            .filter(models.User.department.isnot(None))
            .group_by(models.User.department)
            .all()
        )
        if dept_name
    }
    return [_build_department_response(d, user_counts.get(d.name, 0)) for d in depts]


def create_department(
    db: Session,
    operator: models.User,
    payload: schemas.MasterDepartmentCreate,
) -> schemas.MasterDepartmentResponse:
    name = _require_non_empty(payload.name, "部署名")
    dup = db.query(models.Department).filter(models.Department.name == name).first()
    if dup:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="同名の部署が既に存在します")

    dept = models.Department(
        name=name,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
    )
    db.add(dept)
    db.flush()

    user_count = db.query(func.count(models.User.id)).filter(models.User.department == dept.name).scalar() or 0
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_CREATE_DEPARTMENT",
        target_entity="department",
        target_id=dept.id,
        details=f"Created department '{dept.name}' (sort_order={dept.sort_order}, is_active={dept.is_active})",
    )
    db.refresh(dept)
    return _build_department_response(dept, user_count)


def update_department(
    db: Session,
    operator: models.User,
    dept_id: int,
    payload: schemas.MasterDepartmentUpdate,
) -> schemas.MasterDepartmentResponse:
    dept = db.query(models.Department).filter(models.Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="部署が見つかりません")

    old_name = dept.name
    if payload.name is not None:
        new_name = _require_non_empty(payload.name, "部署名")
        dup = (
            db.query(models.Department)
            .filter(models.Department.name == new_name, models.Department.id != dept_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="同名の部署が既に存在します")
        dept.name = new_name
    if payload.sort_order is not None:
        dept.sort_order = payload.sort_order
    if payload.is_active is not None:
        dept.is_active = payload.is_active

    synced_users = 0
    if payload.sync_users and dept.name != old_name:
        synced_users = (
            db.query(models.User)
            .filter(models.User.department == old_name)
            .update({models.User.department: dept.name}, synchronize_session=False)
        )

    db.flush()
    user_count = db.query(func.count(models.User.id)).filter(models.User.department == dept.name).scalar() or 0
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_UPDATE_DEPARTMENT",
        target_entity="department",
        target_id=dept.id,
        details=f"Updated department '{old_name}' -> '{dept.name}' (synced_users={synced_users}, is_active={dept.is_active})",
    )
    db.refresh(dept)
    return _build_department_response(dept, user_count)


def delete_department(
    db: Session,
    operator: models.User,
    dept_id: int,
) -> schemas.MasterDeleteResponse:
    dept = db.query(models.Department).filter(models.Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="部署が見つかりません")

    user_count = db.query(func.count(models.User.id)).filter(models.User.department == dept.name).scalar() or 0
    if user_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"所属社員が {user_count} 名いるため削除できません。無効化または社員の部署変更を行ってください。",
        )

    dept_name = dept.name
    db.delete(dept)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_DELETE_DEPARTMENT",
        target_entity="department",
        target_id=dept_id,
        details=f"Deleted department '{dept_name}'",
    )
    return schemas.MasterDeleteResponse(message=f"部署「{dept_name}」を削除しました")


# ---------------------------------------------------------------------------
# 保有資格マスタ CRUD
# ---------------------------------------------------------------------------

def list_admin_certifications(db: Session) -> List[schemas.MasterCertificationResponse]:
    certs = db.query(models.Certification).order_by(models.Certification.id.asc()).all()
    holder_counts: Dict[int, int] = {
        cert_id: cnt
        for cert_id, cnt in (
            db.query(models.UserCertification.certification_id, func.count(models.UserCertification.id))
            .group_by(models.UserCertification.certification_id)
            .all()
        )
    }
    return [_build_certification_response(c, holder_counts.get(c.id, 0)) for c in certs]


def create_certification(
    db: Session,
    operator: models.User,
    payload: schemas.MasterCertificationCreate,
) -> schemas.MasterCertificationResponse:
    name = _require_non_empty(payload.name, "資格名")
    dup = db.query(models.Certification).filter(models.Certification.name == name).first()
    if dup:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="同名の資格が既に存在します")

    cert = models.Certification(
        name=name,
        issuer=_optional_trimmed(payload.issuer),
    )
    db.add(cert)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_CREATE_CERTIFICATION",
        target_entity="certification",
        target_id=cert.id,
        details=f"Created certification '{cert.name}'",
    )
    db.refresh(cert)
    return _build_certification_response(cert, 0)


def update_certification(
    db: Session,
    operator: models.User,
    cert_id: int,
    payload: schemas.MasterCertificationUpdate,
) -> schemas.MasterCertificationResponse:
    cert = db.query(models.Certification).filter(models.Certification.id == cert_id).first()
    if not cert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="資格が見つかりません")

    if payload.name is not None:
        new_name = _require_non_empty(payload.name, "資格名")
        dup = (
            db.query(models.Certification)
            .filter(models.Certification.name == new_name, models.Certification.id != cert_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="同名の資格が既に存在します")
        cert.name = new_name

    if "issuer" in payload.model_fields_set:
        cert.issuer = _optional_trimmed(payload.issuer)

    db.flush()
    holder_count = (
        db.query(func.count(models.UserCertification.id))
        .filter(models.UserCertification.certification_id == cert.id)
        .scalar()
        or 0
    )
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_UPDATE_CERTIFICATION",
        target_entity="certification",
        target_id=cert.id,
        details=f"Updated certification '{cert.name}'",
    )
    db.refresh(cert)
    return _build_certification_response(cert, holder_count)


def delete_certification(
    db: Session,
    operator: models.User,
    cert_id: int,
) -> schemas.MasterDeleteResponse:
    cert = db.query(models.Certification).filter(models.Certification.id == cert_id).first()
    if not cert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="資格が見つかりません")

    holder_count = (
        db.query(func.count(models.UserCertification.id))
        .filter(models.UserCertification.certification_id == cert_id)
        .scalar()
        or 0
    )
    if holder_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"この資格を保有する社員が {holder_count} 名いるため削除できません。",
        )

    cert_name = cert.name
    db.delete(cert)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_DELETE_CERTIFICATION",
        target_entity="certification",
        target_id=cert_id,
        details=f"Deleted certification '{cert_name}'",
    )
    return schemas.MasterDeleteResponse(message=f"資格「{cert_name}」を削除しました")


# ---------------------------------------------------------------------------
# ラーニングトラックマスタ CRUD
# ---------------------------------------------------------------------------

def _get_track_or_404(db: Session, track_id: int) -> models.LearningTrack:
    track = (
        db.query(models.LearningTrack)
        .options(
            joinedload(models.LearningTrack.target_job_type),
            selectinload(models.LearningTrack.track_courses).joinedload(models.LearningTrackCourse.course),
        )
        .filter(models.LearningTrack.id == track_id)
        .first()
    )
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ラーニングトラックが見つかりません")
    return track


def _validate_job_type_exists(db: Session, job_type_id: Optional[int]) -> None:
    if job_type_id is None:
        return
    exists = db.query(models.JobType.id).filter(models.JobType.id == job_type_id).first()
    if not exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="指定された対象職種が見つかりません")


def list_admin_tracks(db: Session) -> List[schemas.MasterTrackResponse]:
    tracks = (
        db.query(models.LearningTrack)
        .options(
            joinedload(models.LearningTrack.target_job_type),
            selectinload(models.LearningTrack.track_courses).joinedload(models.LearningTrackCourse.course),
        )
        .order_by(models.LearningTrack.sort_order.asc(), models.LearningTrack.id.asc())
        .all()
    )
    return [_build_track_response(t) for t in tracks]


def create_track(
    db: Session,
    operator: models.User,
    payload: schemas.MasterTrackCreate,
) -> schemas.MasterTrackResponse:
    title = _require_non_empty(payload.title, "トラック名")
    _validate_job_type_exists(db, payload.target_job_type_id)

    track = models.LearningTrack(
        title=title,
        description=_optional_trimmed(payload.description),
        icon_name=_optional_trimmed(payload.icon_name) or "code",
        target_job_type_id=payload.target_job_type_id,
        sort_order=payload.sort_order,
        is_published=payload.is_published,
    )
    db.add(track)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_CREATE_TRACK",
        target_entity="learning_track",
        target_id=track.id,
        details=f"Created learning track '{track.title}'",
    )
    return _build_track_response(_get_track_or_404(db, track.id))


def update_track(
    db: Session,
    operator: models.User,
    track_id: int,
    payload: schemas.MasterTrackUpdate,
) -> schemas.MasterTrackResponse:
    track = _get_track_or_404(db, track_id)

    if payload.title is not None:
        track.title = _require_non_empty(payload.title, "トラック名")
    if "description" in payload.model_fields_set:
        track.description = _optional_trimmed(payload.description)
    if payload.icon_name is not None:
        track.icon_name = _optional_trimmed(payload.icon_name) or "code"
    if "target_job_type_id" in payload.model_fields_set:
        _validate_job_type_exists(db, payload.target_job_type_id)
        track.target_job_type_id = payload.target_job_type_id
    if payload.sort_order is not None:
        track.sort_order = payload.sort_order
    if payload.is_published is not None:
        track.is_published = payload.is_published

    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_UPDATE_TRACK",
        target_entity="learning_track",
        target_id=track.id,
        details=f"Updated learning track '{track.title}'",
    )
    db.expire(track)
    return _build_track_response(_get_track_or_404(db, track.id))


def delete_track(
    db: Session,
    operator: models.User,
    track_id: int,
) -> schemas.MasterDeleteResponse:
    track = db.query(models.LearningTrack).filter(models.LearningTrack.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ラーニングトラックが見つかりません")

    linked_count = (
        db.query(func.count(models.LearningTrackCourse.id))
        .filter(models.LearningTrackCourse.track_id == track_id)
        .scalar()
        or 0
    )
    if linked_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"配下に {linked_count} 件のコースが紐づいているため削除できません。先にコース紐づけを解除してください。",
        )

    track_title = track.title
    db.delete(track)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_DELETE_TRACK",
        target_entity="learning_track",
        target_id=track_id,
        details=f"Deleted learning track '{track_title}'",
    )
    return schemas.MasterDeleteResponse(message=f"ラーニングトラック「{track_title}」を削除しました")


def update_track_courses(
    db: Session,
    operator: models.User,
    track_id: int,
    payload: schemas.MasterTrackCoursesUpdate,
) -> schemas.MasterTrackResponse:
    track = db.query(models.LearningTrack).filter(models.LearningTrack.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ラーニングトラックが見つかりません")

    deduped_ids: List[int] = []
    seen = set()
    for cid in payload.course_ids:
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
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"指定されたコースが見つかりません (ID: {missing[0]})",
            )

    db.query(models.LearningTrackCourse).filter(
        models.LearningTrackCourse.track_id == track_id
    ).delete(synchronize_session=False)
    db.flush()

    for idx, cid in enumerate(deduped_ids, start=1):
        db.add(
            models.LearningTrackCourse(
                track_id=track_id,
                course_id=cid,
                sort_order=idx,
            )
        )

    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_UPDATE_TRACK_COURSES",
        target_entity="learning_track",
        target_id=track_id,
        details=f"Updated courses for track {track_id}: course_ids={deduped_ids}",
    )
    db.expire_all()
    return _build_track_response(_get_track_or_404(db, track_id))


# ---------------------------------------------------------------------------
# 勉強会グループマスタ 管理
# ---------------------------------------------------------------------------

def _get_study_group_counts(db: Session) -> tuple[Dict[int, int], Dict[int, int]]:
    member_counts = {
        gid: cnt
        for gid, cnt in (
            db.query(models.StudyGroupMember.group_id, func.count(models.StudyGroupMember.id))
            .group_by(models.StudyGroupMember.group_id)
            .all()
        )
    }
    event_counts = {
        gid: cnt
        for gid, cnt in (
            db.query(models.StudyEvent.group_id, func.count(models.StudyEvent.id))
            .filter(models.StudyEvent.group_id.isnot(None))
            .group_by(models.StudyEvent.group_id)
            .all()
        )
    }
    return member_counts, event_counts


def list_admin_study_groups(db: Session) -> List[schemas.MasterStudyGroupResponse]:
    groups = (
        db.query(models.StudyGroup)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
        )
        .order_by(models.StudyGroup.id.asc())
        .all()
    )
    member_counts, event_counts = _get_study_group_counts(db)
    return [
        _build_study_group_response(
            g,
            member_counts.get(g.id, 0),
            event_counts.get(g.id, 0),
        )
        for g in groups
    ]


def update_study_group(
    db: Session,
    operator: models.User,
    group_id: int,
    payload: schemas.MasterStudyGroupUpdate,
) -> schemas.MasterStudyGroupResponse:
    group = (
        db.query(models.StudyGroup)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
        )
        .filter(models.StudyGroup.id == group_id)
        .first()
    )
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="勉強会グループが見つかりません")

    if payload.name is not None:
        group.name = _require_non_empty(payload.name, "グループ名")
    if payload.description is not None:
        group.description = _require_non_empty(payload.description, "説明")
    if "category_id" in payload.model_fields_set:
        if payload.category_id is not None:
            cat_exists = (
                db.query(models.SkillCategory.id)
                .filter(models.SkillCategory.id == payload.category_id)
                .first()
            )
            if not cat_exists:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="指定されたスキルカテゴリが見つかりません")
        group.category_id = payload.category_id
    if payload.icon_name is not None:
        group.icon_name = _optional_trimmed(payload.icon_name) or "users"
    if payload.is_active is not None:
        group.is_active = payload.is_active

    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_UPDATE_STUDY_GROUP",
        target_entity="study_group",
        target_id=group.id,
        details=f"Updated study group '{group.name}' (is_active={group.is_active})",
    )
    db.expire(group)
    refreshed = (
        db.query(models.StudyGroup)
        .options(
            joinedload(models.StudyGroup.category),
            joinedload(models.StudyGroup.leader),
        )
        .filter(models.StudyGroup.id == group_id)
        .first()
    )
    member_count = (
        db.query(func.count(models.StudyGroupMember.id))
        .filter(models.StudyGroupMember.group_id == group_id)
        .scalar()
        or 0
    )
    event_count = (
        db.query(func.count(models.StudyEvent.id))
        .filter(models.StudyEvent.group_id == group_id)
        .scalar()
        or 0
    )
    return _build_study_group_response(refreshed, member_count, event_count)


def delete_study_group(
    db: Session,
    operator: models.User,
    group_id: int,
) -> schemas.MasterDeleteResponse:
    group = db.query(models.StudyGroup).filter(models.StudyGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="勉強会グループが見つかりません")

    event_count = (
        db.query(func.count(models.StudyEvent.id))
        .filter(models.StudyEvent.group_id == group_id)
        .scalar()
        or 0
    )
    if event_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"紐づく勉強会イベントが {event_count} 件存在するため削除できません。休止（無効化）をご検討ください。",
        )

    group_name = group.name
    db.query(models.StudyGroupMember).filter(models.StudyGroupMember.group_id == group_id).delete(
        synchronize_session=False
    )
    db.delete(group)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_DELETE_STUDY_GROUP",
        target_entity="study_group",
        target_id=group_id,
        details=f"Deleted study group '{group_name}'",
    )
    return schemas.MasterDeleteResponse(message=f"勉強会グループ「{group_name}」を削除しました")


# ---------------------------------------------------------------------------
# 汎用選択肢マスタ CRUD (project_phase / industry / project_role)
# ---------------------------------------------------------------------------

def list_admin_options(
    db: Session,
    category_key: Optional[str] = None,
) -> List[models.MasterOption]:
    return list_master_options(db, category_key=category_key, include_inactive=True)


def create_master_option(
    db: Session,
    operator: models.User,
    payload: schemas.MasterOptionCreate,
) -> models.MasterOption:
    category_key = _validate_option_category(payload.category_key)
    label = _require_non_empty(payload.label, "ラベル")
    group_name = _optional_trimmed(payload.group_name)

    dup = (
        db.query(models.MasterOption)
        .filter(
            models.MasterOption.category_key == category_key,
            models.MasterOption.label == label,
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"同じカテゴリ ({category_key}) に同名の選択肢「{label}」が既に存在します",
        )

    option = models.MasterOption(
        category_key=category_key,
        group_name=group_name,
        label=label,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
    )
    db.add(option)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_CREATE_OPTION",
        target_entity="master_option",
        target_id=option.id,
        details=f"Created option ({option.category_key}): '{option.label}'",
    )
    db.refresh(option)
    return option


def update_master_option(
    db: Session,
    operator: models.User,
    option_id: int,
    payload: schemas.MasterOptionUpdate,
) -> models.MasterOption:
    option = db.query(models.MasterOption).filter(models.MasterOption.id == option_id).first()
    if not option:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="選択肢が見つかりません")

    if "group_name" in payload.model_fields_set:
        option.group_name = _optional_trimmed(payload.group_name)

    if payload.label is not None:
        new_label = _require_non_empty(payload.label, "ラベル")
        dup = (
            db.query(models.MasterOption)
            .filter(
                models.MasterOption.category_key == option.category_key,
                models.MasterOption.label == new_label,
                models.MasterOption.id != option_id,
            )
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"同じカテゴリ ({option.category_key}) に同名の選択肢「{new_label}」が既に存在します",
            )
        option.label = new_label

    if payload.sort_order is not None:
        option.sort_order = payload.sort_order
    if payload.is_active is not None:
        option.is_active = payload.is_active

    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_UPDATE_OPTION",
        target_entity="master_option",
        target_id=option.id,
        details=f"Updated option ({option.category_key}): '{option.label}' (is_active={option.is_active})",
    )
    db.refresh(option)
    return option


def delete_master_option(
    db: Session,
    operator: models.User,
    option_id: int,
) -> schemas.MasterDeleteResponse:
    option = db.query(models.MasterOption).filter(models.MasterOption.id == option_id).first()
    if not option:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="選択肢が見つかりません")

    label = option.label
    category_key = option.category_key
    db.delete(option)
    db.flush()
    record_audit_log(
        db,
        operator_id=operator.id,
        action="MASTER_DELETE_OPTION",
        target_entity="master_option",
        target_id=option_id,
        details=f"Deleted option ({category_key}): '{label}'",
    )
    return schemas.MasterDeleteResponse(message=f"選択肢「{label}」を削除しました")
