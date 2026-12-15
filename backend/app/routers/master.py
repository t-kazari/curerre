from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import master as master_service

router = APIRouter()

_require_master_manager = auth.require_roles(
    "admin",
    "manager",
    detail="マスタ管理権限がありません（管理職または管理者のみ）",
)


# ---------------------------------------------------------------------------
# 認証済み全ロール参照 API
# ---------------------------------------------------------------------------

@router.get("/api/masters/options", response_model=List[schemas.MasterOptionResponse])
def list_public_master_options(
    category_key: Optional[str] = Query(None, description="カテゴリキー (project_phase / industry / project_role)"),
    include_inactive: bool = Query(False, description="無効化された選択肢を含めるか"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """認証済みユーザー向け汎用選択肢マスタ一覧取得"""
    return master_service.list_master_options(
        db,
        category_key=category_key,
        include_inactive=include_inactive,
    )


# ---------------------------------------------------------------------------
# 管理職・管理者向け マスタ管理 CRUD API
# ---------------------------------------------------------------------------

@router.get("/api/admin/masters/departments", response_model=List[schemas.MasterDepartmentResponse])
def list_admin_departments(
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """部署マスタ一覧（所属社員数付き）"""
    return master_service.list_admin_departments(db)


@router.post("/api/admin/masters/departments", response_model=schemas.MasterDepartmentResponse)
def create_admin_department(
    payload: schemas.MasterDepartmentCreate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """部署マスタ新規作成"""
    return master_service.create_department(db, current_user, payload)


@router.put("/api/admin/masters/departments/{dept_id}", response_model=schemas.MasterDepartmentResponse)
def update_admin_department(
    dept_id: int,
    payload: schemas.MasterDepartmentUpdate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """部署マスタ更新（sync_users=true時は旧部署名の社員を一括リネーム）"""
    return master_service.update_department(db, current_user, dept_id, payload)


@router.delete("/api/admin/masters/departments/{dept_id}", response_model=schemas.MasterDeleteResponse)
def delete_admin_department(
    dept_id: int,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """部署マスタ削除（所属社員がいる場合は409）"""
    return master_service.delete_department(db, current_user, dept_id)


@router.get("/api/admin/masters/certifications", response_model=List[schemas.MasterCertificationResponse])
def list_admin_certifications(
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """資格マスタ一覧（保有者数付き）"""
    return master_service.list_admin_certifications(db)


@router.post("/api/admin/masters/certifications", response_model=schemas.MasterCertificationResponse)
def create_admin_certification(
    payload: schemas.MasterCertificationCreate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """資格マスタ新規作成"""
    return master_service.create_certification(db, current_user, payload)


@router.put("/api/admin/masters/certifications/{cert_id}", response_model=schemas.MasterCertificationResponse)
def update_admin_certification(
    cert_id: int,
    payload: schemas.MasterCertificationUpdate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """資格マスタ更新"""
    return master_service.update_certification(db, current_user, cert_id, payload)


@router.delete("/api/admin/masters/certifications/{cert_id}", response_model=schemas.MasterDeleteResponse)
def delete_admin_certification(
    cert_id: int,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """資格マスタ削除（保有者がいる場合は409）"""
    return master_service.delete_certification(db, current_user, cert_id)


@router.get("/api/admin/masters/tracks", response_model=List[schemas.MasterTrackResponse])
def list_admin_tracks(
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """ラーニングトラック一覧（配下コース順序付き）"""
    return master_service.list_admin_tracks(db)


@router.post("/api/admin/masters/tracks", response_model=schemas.MasterTrackResponse)
def create_admin_track(
    payload: schemas.MasterTrackCreate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """ラーニングトラック新規作成"""
    return master_service.create_track(db, current_user, payload)


@router.put("/api/admin/masters/tracks/{track_id}", response_model=schemas.MasterTrackResponse)
def update_admin_track(
    track_id: int,
    payload: schemas.MasterTrackUpdate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """ラーニングトラック更新"""
    return master_service.update_track(db, current_user, track_id, payload)


@router.delete("/api/admin/masters/tracks/{track_id}", response_model=schemas.MasterDeleteResponse)
def delete_admin_track(
    track_id: int,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """ラーニングトラック削除（コース紐づけ残存時は409）"""
    return master_service.delete_track(db, current_user, track_id)


@router.put("/api/admin/masters/tracks/{track_id}/courses", response_model=schemas.MasterTrackResponse)
def update_admin_track_courses(
    track_id: int,
    payload: schemas.MasterTrackCoursesUpdate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """ラーニングトラック配下コースを順序付きで置換"""
    return master_service.update_track_courses(db, current_user, track_id, payload)


@router.get("/api/admin/masters/study-groups", response_model=List[schemas.MasterStudyGroupResponse])
def list_admin_study_groups(
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """勉強会グループ一覧（休止含む全件・メンバー数/イベント数付き）"""
    return master_service.list_admin_study_groups(db)


@router.put("/api/admin/masters/study-groups/{group_id}", response_model=schemas.MasterStudyGroupResponse)
def update_admin_study_group(
    group_id: int,
    payload: schemas.MasterStudyGroupUpdate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """勉強会グループ更新"""
    return master_service.update_study_group(db, current_user, group_id, payload)


@router.delete("/api/admin/masters/study-groups/{group_id}", response_model=schemas.MasterDeleteResponse)
def delete_admin_study_group(
    group_id: int,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """勉強会グループ削除（イベント参照ありは409）"""
    return master_service.delete_study_group(db, current_user, group_id)


@router.get("/api/admin/masters/options", response_model=List[schemas.MasterOptionResponse])
def list_admin_master_options(
    category_key: Optional[str] = Query(None, description="カテゴリキー"),
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """汎用選択肢マスタ一覧（無効含む全件）"""
    return master_service.list_admin_options(db, category_key=category_key)


@router.post("/api/admin/masters/options", response_model=schemas.MasterOptionResponse)
def create_admin_master_option(
    payload: schemas.MasterOptionCreate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """汎用選択肢マスタ新規作成"""
    return master_service.create_master_option(db, current_user, payload)


@router.put("/api/admin/masters/options/{option_id}", response_model=schemas.MasterOptionResponse)
def update_admin_master_option(
    option_id: int,
    payload: schemas.MasterOptionUpdate,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """汎用選択肢マスタ更新"""
    return master_service.update_master_option(db, current_user, option_id, payload)


@router.delete("/api/admin/masters/options/{option_id}", response_model=schemas.MasterDeleteResponse)
def delete_admin_master_option(
    option_id: int,
    current_user: models.User = Depends(_require_master_manager),
    db: Session = Depends(get_db),
):
    """汎用選択肢マスタ削除"""
    return master_service.delete_master_option(db, current_user, option_id)
