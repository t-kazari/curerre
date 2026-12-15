from datetime import datetime
from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.core.time import utc_now
from app.services.shared.audit import record_audit_log
from app.services.shared.badges import award_badge
from app.services.shared.notifications import create_notification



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

    now = utc_now()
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

    now = utc_now()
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
            existing_participant.registered_at = utc_now()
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
    event.completed_at = utc_now()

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
