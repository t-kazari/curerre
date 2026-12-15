from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import users as users_service

router = APIRouter()

_require_supervisor_relations_view = auth.require_roles(
    "admin",
    "manager",
    detail="組織リレーションの閲覧権限がありません",
)
_require_supervisor_assign = auth.require_roles(
    "admin",
    "manager",
    detail="上司部下の割り当て権限がありません（管理職または管理者のみ）",
)
_require_supervisor_unassign = auth.require_roles(
    "admin",
    "manager",
    detail="上司部下の解除権限がありません",
)


@router.get("/api/users", response_model=List[schemas.SupervisorSimpleResponse])
def get_users(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """デモ切り替え・一覧用の簡易ユーザー一覧取得"""
    return users_service.list_simple_users(db)


@router.get("/api/users/departments", response_model=List[str])
def get_departments(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """有効な社員の所属部署一覧（重複排除・昇順）を取得"""
    return users_service.list_departments(db)


@router.get("/api/users/{target_id}", response_model=schemas.UserPublicProfile)
def get_user_profile(
    target_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """閲覧者の権限に応じたユーザープロフィール（スキル・資格・上司部下・感謝バッジ）の取得"""
    profile = users_service.get_user_profile(
        db,
        target_user_id=target_id,
        viewer_user_id=current_user.id,
        viewer_user=current_user,
    )
    if not profile:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")
    return profile


@router.get("/api/users/{user_id}/history", response_model=List[schemas.UserSkillHistoryResponse])
def get_user_skill_history(
    user_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ユーザーのスキル変動履歴を取得（本人、上司、管理職のみ）"""
    return users_service.get_user_skill_history(db, user_id=user_id, viewer_id=current_user.id)


@router.put("/api/users/{user_id}/profile", response_model=schemas.UserPublicProfile)
def update_user_profile(
    user_id: int,
    payload: schemas.UserUpdateProfile,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ユーザーのプロフィール（希望職種、志向メモ、メンター設定等）を更新"""
    return users_service.update_user_profile(db, user_id=user_id, viewer_id=current_user.id, payload=payload)


@router.post("/api/users/{user_id}/skills/check", response_model=schemas.UserPublicProfile)
def update_user_skill_checks(
    user_id: int,
    payload: schemas.UserUpdateSkillItems,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """スキルのチェック項目を更新し、合計点数・レベルを自動再計算"""
    return users_service.update_user_skill_checks(db, user_id=user_id, viewer_id=current_user.id, payload=payload)


@router.post("/api/mentors/gratitude", response_model=schemas.MentorGratitudeResponse)
def send_mentor_gratitude(
    payload: schemas.MentorGratitudeCreate,
    sender_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """メンター相談後に感謝バッジとメッセージを贈呈（ピアボーナス）"""
    return users_service.send_mentor_gratitude(db, sender_id=current_user.id, payload=payload)


@router.post("/api/users/{user_id}/certifications", response_model=schemas.UserPublicProfile)
def add_user_certification(
    user_id: int,
    payload: schemas.UserCertificationCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ユーザーの所持資格を追加"""
    return users_service.add_user_certification(db, user_id=user_id, viewer_id=current_user.id, payload=payload)


@router.delete("/api/users/{user_id}/certifications/{user_cert_id}", response_model=schemas.UserPublicProfile)
def delete_user_certification(
    user_id: int,
    user_cert_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ユーザーの所持資格を削除"""
    return users_service.delete_user_certification(
        db, user_id=user_id, user_cert_id=user_cert_id, viewer_id=current_user.id
    )


@router.get("/api/talent", response_model=List[schemas.UserPublicProfile])
def search_talent(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    keyword: Optional[str] = None,
    skill_id: Optional[int] = None,
    min_level: Optional[int] = None,
    certification_id: Optional[int] = None,
    is_mentor_only: Optional[bool] = False,
    department: Optional[str] = None,
    availability: Optional[str] = None,
    project_id: Optional[int] = None,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """社員検索（スキル・レベル・資格・メンター・稼働状況・キーワード）"""
    return users_service.search_talent(
        db,
        viewer_id=current_user.id,
        keyword=keyword,
        skill_id=skill_id,
        min_level=min_level,
        certification_id=certification_id,
        is_mentor_only=is_mentor_only,
        department=department,
        availability=availability,
        project_id=project_id,
    )


@router.get("/api/supervisors/relations", response_model=List[schemas.UserPublicProfile])
def get_all_supervisor_relations(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_supervisor_relations_view),
    db: Session = Depends(get_db),
):
    """全社員の組織リレーションを1回のリクエストで一括取得"""
    return users_service.get_all_supervisor_relations(db, viewer_id=current_user.id)


@router.post("/api/supervisors/assign")
def assign_supervisor(
    payload: schemas.AssignSupervisorRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_supervisor_assign),
    db: Session = Depends(get_db),
):
    """上司と部下の関係を設定（管理職または管理者のみ可能）"""
    return users_service.assign_supervisor(db, viewer_id=current_user.id, payload=payload)


@router.post("/api/supervisors/unassign")
def unassign_supervisor(
    payload: schemas.AssignSupervisorRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_supervisor_unassign),
    db: Session = Depends(get_db),
):
    """上司と部下の関係を解除"""
    return users_service.unassign_supervisor(db, viewer_id=current_user.id, payload=payload)


@router.get("/api/users/{user_id}/badges", response_model=List[schemas.UserBadgeResponse])
def get_user_badges(
    user_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ユーザーが獲得した認定バッジ一覧を取得"""
    return users_service.get_user_badges(db, user_id=user_id)
