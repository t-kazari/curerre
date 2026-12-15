from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import projects as projects_service

router = APIRouter()

_require_project_manager_roles = auth.require_roles(
    "admin",
    "manager",
    "sales",
    detail="この操作には営業担当（sales）・管理職（manager）・管理者（admin）のいずれかの権限が必要です。",
)


@router.get("/api/accounts", response_model=List[schemas.AccountResponse])
def get_accounts_api(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """顧客・アカウント一覧（配下案件含む）を取得（営業/管理職/管理者限定）"""
    return projects_service.get_accounts(db, viewer=current_user)


@router.post("/api/accounts", response_model=schemas.AccountResponse)
def create_account_api(
    data: schemas.AccountCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """顧客・アカウントを新規作成（営業/管理職/管理者限定）"""
    return projects_service.create_account(db, data=data, viewer=current_user)


@router.put("/api/accounts/{account_id}", response_model=schemas.AccountResponse)
def update_account_api(
    account_id: int,
    data: schemas.AccountUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """顧客・アカウント情報を更新（営業/管理職/管理者限定）"""
    return projects_service.update_account(db, account_id=account_id, data=data, viewer=current_user)


@router.delete("/api/accounts/{account_id}")
def delete_account_api(
    account_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """顧客・アカウントを削除（配下案件がある場合は400・営業/管理職/管理者限定）"""
    return projects_service.delete_account(db, account_id=account_id, viewer=current_user)


@router.get("/api/projects", response_model=schemas.ProjectDashboardResponse)
def get_projects_dashboard_api(
    keyword: Optional[str] = Query(None, description="案件名・アカウント名・技術・参画者名"),
    account_id: Optional[int] = Query(None, description="アカウントID"),
    account_importance: Optional[str] = Query(None, description="アカウント重要度 S/A/B/C"),
    importance: Optional[str] = Query(None, description="案件重要度 S/A/B/C"),
    status: Optional[str] = Query(None, description="案件ステータス"),
    contract_type: Optional[str] = Query(None, description="契約形態"),
    skill_id: Optional[int] = Query(None, description="使用スキルID"),
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """全社 アカウント＆現場・案件一覧、KPI、メンバー稼働状況、リリース予定アラートを取得（営業/管理職/管理者限定）"""
    return projects_service.get_project_dashboard(
        db,
        viewer=current_user,
        keyword=keyword,
        account_id=account_id,
        account_importance=account_importance,
        importance=importance,
        status=status,
        contract_type=contract_type,
        skill_id=skill_id,
    )


@router.get("/api/projects/my", response_model=schemas.MyProjectsResponse)
def get_my_projects_api(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """ログイン中ユーザー本人の参画中・予定・終了済み現場/案件を取得（金額・社内メモ除外）"""
    return projects_service.get_my_projects(db, user=current_user)


@router.get("/api/projects/{project_id}", response_model=schemas.ProjectResponse)
def get_project_detail_api(
    project_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """現場・案件詳細を取得（営業/管理職/管理者限定）"""
    return projects_service.get_project_detail(db, project_id=project_id, viewer=current_user)


@router.get("/api/projects/{project_id}/candidates", response_model=schemas.ProjectCandidatesResponse)
def get_project_candidates_api(
    project_id: int,
    min_score: Optional[int] = Query(None, ge=0, le=100, description="最低適合スコア (0〜100)"),
    availability: Optional[str] = Query(None, description="稼働状況フィルタ (bench/partial/available/full/overloaded/releasing_soon)"),
    include_assigned: bool = Query(False, description="既にアサイン済みのメンバーを含めるか"),
    limit: int = Query(20, ge=1, le=100, description="取得上限件数"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """案件の要件スキル・稼働空き状況に基づく候補者マッチング結果をスコアリング降順で取得（営業/管理職/管理者限定）"""
    return projects_service.get_project_candidates(
        db,
        project_id=project_id,
        viewer=current_user,
        min_score=min_score,
        availability=availability,
        include_assigned=include_assigned,
        limit=limit,
    )


@router.post("/api/projects", response_model=schemas.ProjectResponse)
def create_project_api(
    data: schemas.ProjectCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """現場・案件を新規作成（営業/管理職/管理者限定）"""
    return projects_service.create_project(db, data=data, viewer=current_user)


@router.put("/api/projects/{project_id}", response_model=schemas.ProjectResponse)
def update_project_api(
    project_id: int,
    data: schemas.ProjectUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """現場・案件情報を更新（営業/管理職/管理者限定）"""
    return projects_service.update_project(db, project_id=project_id, data=data, viewer=current_user)


@router.delete("/api/projects/{project_id}")
def delete_project_api(
    project_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """現場・案件を削除（営業/管理職/管理者限定）"""
    return projects_service.delete_project(db, project_id=project_id, viewer=current_user)


@router.post("/api/projects/{project_id}/assignments", response_model=schemas.ProjectAssignmentResponse)
def create_project_assignment_api(
    project_id: int,
    data: schemas.ProjectAssignmentCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """現場・案件にメンバーをアサイン（N:N 兼務対応・営業/管理職/管理者限定）"""
    return projects_service.create_project_assignment(db, project_id=project_id, data=data, viewer=current_user)


@router.put("/api/projects/assignments/{assignment_id}", response_model=schemas.ProjectAssignmentResponse)
def update_project_assignment_api(
    assignment_id: int,
    data: schemas.ProjectAssignmentUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """アサイン情報（稼働率・役割・期間・単価・ステータス等）を更新（営業/管理職/管理者限定）"""
    return projects_service.update_project_assignment(db, assignment_id=assignment_id, data=data, viewer=current_user)


@router.delete("/api/projects/assignments/{assignment_id}")
def delete_project_assignment_api(
    assignment_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(_require_project_manager_roles),
    db: Session = Depends(get_db),
):
    """アサイン情報を削除（営業/管理職/管理者限定）"""
    return projects_service.delete_project_assignment(db, assignment_id=assignment_id, viewer=current_user)


@router.patch("/api/projects/assignments/{assignment_id}/self-note", response_model=schemas.ProjectAssignmentResponse)
def update_my_assignment_note_api(
    assignment_id: int,
    data: schemas.ProjectAssignmentSelfUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """社員本人が自分のアサインの業務メモ・担当フェーズを更新"""
    return projects_service.update_my_assignment_note(db, assignment_id=assignment_id, data=data, user=current_user)


@router.post("/api/users/{user_id}/career-sheet/import-assignment/{assignment_id}", response_model=schemas.ProjectHistoryResponse)
def import_assignment_to_career_sheet_api(
    user_id: int,
    assignment_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """参画案件を業務経歴書へワンクリック取り込み（顧客実名は転記しない）"""
    return projects_service.import_assignment_to_career_sheet(
        db,
        target_user_id=user_id,
        assignment_id=assignment_id,
        viewer=current_user,
    )
