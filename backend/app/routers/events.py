from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import events as events_service

router = APIRouter()


@router.get("/api/study-groups", response_model=List[schemas.StudyGroupSummaryResponse])
def get_study_groups(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """社内勉強会チーム一覧取得"""
    return events_service.get_study_groups(db, viewer_id=current_user.id)


@router.get("/api/study-groups/{group_id}", response_model=schemas.StudyGroupDetailResponse)
def get_study_group_detail(
    group_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """勉強会チーム詳細（メンバー・イベント一覧含む）取得"""
    return events_service.get_study_group_detail(db, group_id=group_id, viewer_id=current_user.id)


@router.post("/api/study-groups", response_model=schemas.StudyGroupSummaryResponse)
def create_study_group(
    data: schemas.StudyGroupCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """社内勉強会チーム新規立ち上げ（全社員作成可能）"""
    return events_service.create_study_group(db, creator_id=current_user.id, data=data)


@router.post("/api/study-groups/{group_id}/join")
def join_study_group(
    group_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """勉強会チームにメンバー参加"""
    success = events_service.join_study_group(db, user_id=current_user.id, group_id=group_id)
    return {"message": "チームに参加しました", "is_member": success}


@router.post("/api/study-groups/{group_id}/leave")
def leave_study_group(
    group_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """勉強会チームから脱退"""
    events_service.leave_study_group(db, user_id=current_user.id, group_id=group_id)
    return {"message": "チームから脱退しました", "is_member": False}


@router.get("/api/study-events", response_model=List[schemas.StudyEventResponse])
def get_study_events(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    group_id: Optional[int] = Query(None),
    skill_id: Optional[int] = Query(None),
    my_events_only: bool = Query(False),
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """勉強会・イベント一覧取得（カレンダー・月別フィルタ・グループ別対応）"""
    return events_service.get_study_events(
        db,
        viewer_id=current_user.id,
        year=year,
        month=month,
        group_id=group_id,
        skill_id=skill_id,
        my_events_only=my_events_only,
    )


@router.post("/api/study-events", response_model=schemas.StudyEventResponse)
def create_study_event(
    data: schemas.StudyEventCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """勉強会イベント新規企画・募集（全社員作成可能）"""
    return events_service.create_study_event(db, organizer_id=current_user.id, data=data)


@router.get("/api/study-events/{event_id}", response_model=schemas.StudyEventResponse)
def get_study_event(
    event_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """単一イベントの詳細取得"""
    return events_service.get_study_event_by_id(db, event_id=event_id, viewer_id=current_user.id)


@router.post("/api/study-events/{event_id}/participate")
def toggle_event_participation(
    event_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """イベント参加登録 / キャンセル切り替え（ワンクリック）"""
    return events_service.toggle_event_participation(db, user_id=current_user.id, event_id=event_id)


@router.post("/api/study-events/{event_id}/complete", response_model=schemas.StudyEventCompleteResponse)
def complete_study_event(
    event_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """勉強会イベントの開催完了・実績確定（登壇者+2pt/参加者+1pt、バッジ付与）"""
    return events_service.complete_study_event(db, event_id=event_id, user=current_user)
