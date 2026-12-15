from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import growth as growth_service

router = APIRouter()


@router.get("/api/growth/accessible-members", response_model=List[schemas.GrowthAccessibleMemberResponse])
def get_accessible_members(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """自分が1on1・目標設定を閲覧できるメンバー一覧（本人＋配下全階層部下、adminは有効全社員）"""
    return growth_service.get_accessible_members(db, current_user=current_user)


@router.get("/api/growth/members/{user_id}/summary", response_model=schemas.GrowthMemberSummaryResponse)
def get_member_summary(
    user_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """対象社員の1on1画面用統合コンテキスト（基本情報・目標職種・ギャップ・直近変動・目標達成率・直近1on1等）"""
    return growth_service.get_member_summary(db, target_user_id=user_id, current_user=current_user)


@router.get("/api/growth/goals", response_model=List[schemas.UserGoalResponse])
def list_goals(
    user_id: Optional[int] = Query(None, description="対象ユーザーID（省略時は自分自身）"),
    period_label: Optional[str] = Query(None, description="期間ラベルフィルタ"),
    status: Optional[str] = Query(None, description="ステータスフィルタ"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """目標（OKR風）一覧を取得"""
    return growth_service.list_goals(
        db,
        current_user=current_user,
        user_id=user_id,
        period_label=period_label,
        status=status,
    )


@router.post("/api/growth/goals", response_model=schemas.UserGoalResponse)
def create_goal(
    payload: schemas.UserGoalCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """目標（OKR風）を作成"""
    return growth_service.create_goal(db, current_user=current_user, payload=payload)


@router.put("/api/growth/goals/{goal_id}", response_model=schemas.UserGoalResponse)
def update_goal(
    goal_id: int,
    payload: schemas.UserGoalUpdate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """目標（OKR風）を更新"""
    return growth_service.update_goal(db, goal_id=goal_id, current_user=current_user, payload=payload)


@router.delete("/api/growth/goals/{goal_id}", response_model=schemas.GrowthDeleteResponse)
def delete_goal(
    goal_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """目標（OKR風）を削除"""
    return growth_service.delete_goal(db, goal_id=goal_id, current_user=current_user)


@router.get("/api/growth/one-on-ones", response_model=List[schemas.OneOnOneLogResponse])
def list_one_on_ones(
    user_id: Optional[int] = Query(None, description="対象メンバーID（省略時は自分自身）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """1on1ログ一覧を取得"""
    return growth_service.list_one_on_ones(db, current_user=current_user, user_id=user_id)


@router.post("/api/growth/one-on-ones", response_model=schemas.OneOnOneLogResponse)
def create_one_on_one(
    payload: schemas.OneOnOneLogCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """1on1ログを作成（相手側へアプリ内通知を送信）"""
    return growth_service.create_one_on_one(db, current_user=current_user, payload=payload)


@router.put("/api/growth/one-on-ones/{log_id}", response_model=schemas.OneOnOneLogResponse)
def update_one_on_one(
    log_id: int,
    payload: schemas.OneOnOneLogUpdate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """1on1ログを更新"""
    return growth_service.update_one_on_one(db, log_id=log_id, current_user=current_user, payload=payload)


@router.delete("/api/growth/one-on-ones/{log_id}", response_model=schemas.GrowthDeleteResponse)
def delete_one_on_one(
    log_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """1on1ログを削除"""
    return growth_service.delete_one_on_one(db, log_id=log_id, current_user=current_user)


@router.get("/api/growth/skill-endorsements", response_model=List[schemas.SkillEndorsementResponse])
def list_skill_endorsements(
    scope: str = Query("mine", description="取得範囲: mine / reviewable / user"),
    user_id: Optional[int] = Query(None, description="scope=user 時の対象ユーザーID"),
    status: Optional[str] = Query(None, description="ステータスフィルタ: pending / approved / rejected"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """スキル公認申請一覧を取得"""
    return growth_service.list_skill_endorsements(
        db,
        current_user=current_user,
        scope=scope,
        user_id=user_id,
        status=status,
    )


@router.post("/api/growth/skill-endorsements", response_model=schemas.SkillEndorsementResponse)
def create_skill_endorsement(
    payload: schemas.SkillEndorsementCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """本人のスキル公認申請を作成（重複pending防止・直属上長へ通知）"""
    return growth_service.create_skill_endorsement(db, current_user=current_user, payload=payload)


@router.post("/api/growth/skill-endorsements/{request_id}/review", response_model=schemas.SkillEndorsementResponse)
def review_skill_endorsement(
    request_id: int,
    payload: schemas.SkillEndorsementReviewRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """スキル公認申請を承認または差し戻し（上長/メンター/admin限定・自己承認不可）"""
    return growth_service.review_skill_endorsement(
        db,
        request_id=request_id,
        current_user=current_user,
        payload=payload,
    )
