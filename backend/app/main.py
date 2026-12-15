import csv
import io
import mimetypes
import os
import uuid
from datetime import datetime
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, Query, Response, UploadFile, File, Form, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session, joinedload

from sqlalchemy import inspect, text

# SQLite 利用時のみ、Cloud Run 等で /tmp/skill_platform.db が無ければ同梱 DB から安全に複製
_raw_db_url = os.environ.get("DATABASE_URL", "").strip()
if not _raw_db_url or _raw_db_url.startswith("sqlite"):
    for src_candidate in ["/app/skill_platform.db", "./skill_platform.db"]:
        if os.path.exists(src_candidate) and not os.path.exists("/tmp/skill_platform.db"):
            import shutil
            try:
                shutil.copyfile(src_candidate, "/tmp/skill_platform.db")
            except Exception:
                pass
            break

from .database import engine, Base, get_db
from . import models, schemas, crud, auth, career_export
from .seed import seed_database


def run_schema_migrations(target_engine=None):
    """SQLite / PostgreSQL 16 両対応の冪等なカラム自動マイグレーション＆既存データ保護バックフィル"""
    eng = target_engine or engine
    is_pg = eng.dialect.name == "postgresql"
    dt_type = "TIMESTAMP" if is_pg else "DATETIME"
    bool_false = "FALSE" if is_pg else "0"

    inspector = inspect(eng)
    existing_tables = set(inspector.get_table_names())

    migrations = {
        "app_user": [
            ("hashed_password", "VARCHAR(255)"),
            ("is_mentor", f"BOOLEAN DEFAULT {bool_false}"),
            ("teams_id", "VARCHAR(120)"),
            ("target_job_type_id", "INTEGER"),
            ("target_career_notes", "TEXT"),
            ("onboarding_status", "VARCHAR(30) NOT NULL DEFAULT 'not_started'"),
            ("onboarding_completed_at", dt_type),
            ("login_count", "INTEGER NOT NULL DEFAULT 0"),
            ("last_login_at", dt_type),
        ],
        "article": [
            ("tags", "VARCHAR(255) DEFAULT ''"),
        ],
        "study_event": [
            ("status", "VARCHAR(20) DEFAULT 'upcoming'"),
            ("completed_at", dt_type),
        ],
        "project": [
            ("account_id", "INTEGER"),
        ],
    }

    added_onboarding_status = False

    with eng.begin() as conn:
        for table_name, col_defs in migrations.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_type in col_defs:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_type}"))
                    if table_name == "app_user" and col_name == "onboarding_status":
                        added_onboarding_status = True

        # 本番・既存ユーザー保護の1回限りバックフィル（onboarding_status 列を新設したタイミングのみ）
        if added_onboarding_status and "app_user" in existing_tables:
            has_user_skill_item = "user_skill_item" in existing_tables
            if has_user_skill_item:
                conn.execute(
                    text(
                        """
                        UPDATE app_user
                        SET onboarding_status = 'completed',
                            onboarding_completed_at = COALESCE(created_at, CURRENT_TIMESTAMP),
                            login_count = CASE WHEN login_count < 1 THEN 1 ELSE login_count END
                        WHERE target_job_type_id IS NOT NULL
                           OR EXISTS (
                               SELECT 1 FROM user_skill_item
                               WHERE user_skill_item.user_id = app_user.id
                           )
                        """
                    )
                )
            else:
                conn.execute(
                    text(
                        """
                        UPDATE app_user
                        SET onboarding_status = 'completed',
                            onboarding_completed_at = COALESCE(created_at, CURRENT_TIMESTAMP),
                            login_count = CASE WHEN login_count < 1 THEN 1 ELSE login_count END
                        WHERE target_job_type_id IS NOT NULL
                        """
                    )
                )

            # 目標職種もスキルも未設定の既存ユーザー（例: admin@example.com）は強制表示なし＋バナー表示の skipped 扱い
            conn.execute(
                text(
                    """
                    UPDATE app_user
                    SET onboarding_status = 'skipped',
                        login_count = CASE WHEN login_count < 1 THEN 1 ELSE login_count END
                    WHERE onboarding_status = 'not_started'
                    """
                )
            )

        # Phase 15+: 既存の project 行に account_id が未設定の場合は client_account を自動生成して紐付け
        if "project" in existing_tables and "client_account" in existing_tables:
            null_proj_rows = (
                conn.execute(
                    text(
                        """
                        SELECT id,
                               COALESCE(NULLIF(TRIM(client_name), ''), '自社（社内）') AS acc_name,
                               industry,
                               importance,
                               sales_owner_id
                        FROM project
                        WHERE account_id IS NULL
                        ORDER BY id ASC
                        """
                    )
                )
                .mappings()
                .all()
            )
            if null_proj_rows:
                grouped = {}
                for r in null_proj_rows:
                    acc_name = r["acc_name"]
                    if acc_name not in grouped:
                        grouped[acc_name] = {
                            "industry": r["industry"],
                            "importance": r["importance"] if r["importance"] in ("S", "A", "B", "C") else "B",
                            "sales_owner_id": r["sales_owner_id"],
                            "project_ids": [],
                        }
                    else:
                        if not grouped[acc_name]["industry"] and r["industry"]:
                            grouped[acc_name]["industry"] = r["industry"]
                        if not grouped[acc_name]["sales_owner_id"] and r["sales_owner_id"]:
                            grouped[acc_name]["sales_owner_id"] = r["sales_owner_id"]
                    grouped[acc_name]["project_ids"].append(r["id"])

                for acc_name, meta in grouped.items():
                    existing_acc = conn.execute(
                        text("SELECT id FROM client_account WHERE name = :name"),
                        {"name": acc_name},
                    ).first()
                    if existing_acc:
                        acc_id = existing_acc[0]
                    else:
                        is_inhouse = acc_name in ("自社プロダクト", "自社（社内）")
                        conn.execute(
                            text(
                                """
                                INSERT INTO client_account
                                    (name, importance, industry, is_inhouse, sales_owner_id, created_at, updated_at)
                                VALUES
                                    (:name, :importance, :industry, :is_inhouse, :sales_owner_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                                """
                            ),
                            {
                                "name": acc_name,
                                "importance": meta["importance"],
                                "industry": meta["industry"],
                                "is_inhouse": bool(is_inhouse),
                                "sales_owner_id": meta["sales_owner_id"],
                            },
                        )
                        acc_id = conn.execute(
                            text("SELECT id FROM client_account WHERE name = :name"),
                            {"name": acc_name},
                        ).scalar()

                    for pid in meta["project_ids"]:
                        conn.execute(
                            text("UPDATE project SET account_id = :acc_id, client_name = :acc_name WHERE id = :pid"),
                            {"acc_id": acc_id, "acc_name": acc_name, "pid": pid},
                        )


def ensure_default_passwords():
    """既存ユーザーで hashed_password が未設定の場合は初期パスワード password123 を設定"""
    with engine.connect() as conn:
        try:
            import bcrypt
            default_hash = bcrypt.hashpw("password123".encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
            conn.execute(
                text("UPDATE app_user SET hashed_password = :h WHERE hashed_password IS NULL OR hashed_password = ''"),
                {"h": default_hash},
            )
            conn.commit()
        except Exception:
            conn.rollback()


# テーブル自動生成＆マイグレーション＆シード投入
run_schema_migrations()
Base.metadata.create_all(bind=engine)
run_schema_migrations()
ensure_default_passwords()
seed_database()

app = FastAPI(title="キャリア＆ナレッジハブ -Currere- API", version="1.1.0")

# アップロード画像保存設定（GCS バケット指定時は GCS、未指定時はローカルディレクトリを使用）
GCS_BUCKET_NAME = os.environ.get("GCS_BUCKET_NAME", "").strip()
GCS_UPLOAD_PREFIX = os.environ.get("GCS_UPLOAD_PREFIX", "uploads").strip("/")
_gcs_client = None


def _get_gcs_bucket():
    """GCS_BUCKET_NAME 設定時のみ google-cloud-storage クライアントを初期化しバケットを返す"""
    global _gcs_client
    if not GCS_BUCKET_NAME:
        return None
    if _gcs_client is None:
        from google.cloud import storage
        _gcs_client = storage.Client()
    return _gcs_client.bucket(GCS_BUCKET_NAME)


if os.environ.get("K_SERVICE"):
    UPLOAD_DIR = "/tmp/uploads"
else:
    UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@app.get("/uploads/{filename}")
def get_uploaded_image(filename: str):
    """アップロード画像の配信（GCS 非公開バケットまたはローカルディレクトリから返却）"""
    if not filename or os.path.basename(filename) != filename or ".." in filename:
        raise HTTPException(status_code=400, detail="不正なファイル名です")

    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob_name = f"{GCS_UPLOAD_PREFIX}/{filename}" if GCS_UPLOAD_PREFIX else filename
        blob = bucket.blob(blob_name)
        if not blob.exists():
            raise HTTPException(status_code=404, detail="File not found")
        data = blob.download_as_bytes()
        content_type = blob.content_type or mimetypes.guess_type(filename)[0] or "application/octet-stream"
        return Response(
            content=data,
            media_type=content_type,
            headers={"Cache-Control": "public, max-age=86400"},
        )

    file_path = os.path.join(UPLOAD_DIR, filename)
    if not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)

@app.middleware("http")
async def require_jwt_for_api(request: Request, call_next):
    """ログイン・MCPツール内部API以外の全 /api/* エンドポイントに対して Bearer JWT 認証を強制する"""
    path = request.url.path
    if (
        request.method == "OPTIONS"
        or not path.startswith("/api/")
        or (path == "/api/auth/login" and request.method == "POST")
        or path.startswith("/api/mcp/tools/")
    ):
        return await call_next(request)

    auth_header = request.headers.get("authorization") or ""
    parts = auth_header.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return JSONResponse(
            status_code=401,
            content={"detail": "認証が必要です。ログインしてください。"},
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = parts[1].strip()
    try:
        payload = auth.jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        user_id_str = payload.get("sub")
        if user_id_str is None:
            raise ValueError("missing sub")
        user_id = int(user_id_str)
    except (auth.JWTError, ValueError, TypeError):
        return JSONResponse(
            status_code=401,
            content={"detail": "認証トークンが無効または期限切れです。再ログインしてください。"},
            headers={"WWW-Authenticate": "Bearer"},
        )

    db_provider = app.dependency_overrides.get(get_db, get_db)
    db_gen = db_provider()
    db = next(db_gen)
    try:
        user_exists = db.query(models.User.id).filter(models.User.id == user_id).first()
    finally:
        try:
            db_gen.close()
        except Exception:
            pass

    if not user_exists:
        return JSONResponse(
            status_code=401,
            content={"detail": "認証ユーザーが見つかりません。再ログインしてください。"},
            headers={"WWW-Authenticate": "Bearer"},
        )

    return await call_next(request)


# CORS設定（Next.jsフロントエンドからのアクセスを許可）
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 開発用
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.get("/")
def read_root():
    return {"message": "Skill Management Platform API is running."}


# ==========================================
# Phase 6: 認証（Login / Me）エンドポイント
# ==========================================

def build_auth_user_response(
    user: models.User,
    should_show_onboarding: bool = False,
) -> schemas.AuthUserResponse:
    return schemas.AuthUserResponse(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        department=user.department,
        is_mentor=bool(user.is_mentor),
        onboarding_status=user.onboarding_status or "not_started",
        onboarding_completed_at=user.onboarding_completed_at,
        login_count=user.login_count or 0,
        target_job_type_id=user.target_job_type_id,
        should_show_onboarding=should_show_onboarding,
    )


@app.post("/api/auth/login", response_model=schemas.TokenResponse)
def login(login_req: schemas.LoginRequest, db: Session = Depends(get_db)):
    """メールアドレスとパスワードによるログイン＆JWT発行"""
    user = db.query(models.User).filter(models.User.email == login_req.email.strip().lower()).first()
    if not user:
        raise HTTPException(
            status_code=401,
            detail="メールアドレスまたはパスワードが正しくありません",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not auth.verify_password(login_req.password, user.hashed_password):
        raise HTTPException(
            status_code=401,
            detail="メールアドレスまたはパスワードが正しくありません",
            headers={"WWW-Authenticate": "Bearer"},
        )

    prev_login_count = user.login_count or 0
    current_status = user.onboarding_status or "not_started"
    should_show_onboarding = prev_login_count == 0 and current_status == "not_started"

    user.login_count = prev_login_count + 1
    user.last_login_at = datetime.utcnow()
    db.commit()
    db.refresh(user)

    access_token = auth.create_access_token(data={"sub": str(user.id)})
    return schemas.TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=build_auth_user_response(user, should_show_onboarding=should_show_onboarding),
    )


@app.get("/api/auth/me", response_model=schemas.AuthUserResponse)
def get_me(current_user: models.User = Depends(auth.get_current_user)):
    """現在ログイン中のユーザー情報取得"""
    return build_auth_user_response(current_user, should_show_onboarding=False)


def resolve_viewer_user(
    db: Session,
    viewer_id: Optional[int] = None,
    token_user: Optional[models.User] = None,
) -> models.User:
    if token_user:
        return token_user
    if viewer_id:
        u = db.query(models.User).filter(models.User.id == viewer_id).first()
        if u:
            return u
    raise HTTPException(status_code=401, detail="認証情報またはviewer_idが必要です")


@app.post("/api/auth/change-password", response_model=schemas.PasswordChangeResponse)
def change_password(
    req: schemas.PasswordChangeRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """ログイン中ユーザーのパスワード変更"""
    user = resolve_viewer_user(db, viewer_id, token_user)

    if not auth.verify_password(req.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="現在のパスワードが正しくありません")

    if len(req.new_password) < 8:
        raise HTTPException(status_code=400, detail="新しいパスワードは8文字以上で入力してください")

    if req.new_password == req.current_password:
        raise HTTPException(status_code=400, detail="新しいパスワードは現在のパスワードと異なるものを設定してください")

    user.hashed_password = auth.get_password_hash(req.new_password)
    crud.record_audit_log(
        db,
        operator_id=user.id,
        action="CHANGE_PASSWORD",
        target_entity="user",
        target_id=user.id,
        details="User changed password",
    )
    db.commit()
    return schemas.PasswordChangeResponse(message="パスワードを変更しました", success=True)


# ==========================================
# Phase 12: オンボーディング ＆ ネクストアクション API
# ==========================================

@app.post("/api/users/me/onboarding", response_model=schemas.AuthUserResponse)
def update_my_onboarding(
    payload: schemas.OnboardingUpdateRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """初回個人設定（オンボーディング）の途中保存・完了・スキップを一括処理"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    updated_user = crud.save_user_onboarding(db, user=user, payload=payload)
    return build_auth_user_response(updated_user, should_show_onboarding=False)


@app.get("/api/users/me/next-actions", response_model=schemas.NextActionsResponse)
def get_my_next_actions(
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """マイダッシュボード上部のネクストアクション＆スキル↔コース相互導線データを一括取得"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    return crud.get_user_next_actions(db, user=user)


# ==========================================
# Phase 7: 社内通知 API
# ==========================================

@app.get("/api/notifications", response_model=schemas.NotificationListResponse)
def get_my_notifications(
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """ログイン中ユーザーの通知一覧と未読件数を取得"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    return crud.get_user_notifications(db, user_id=user.id)


@app.post("/api/notifications/{notification_id}/read")
def read_notification(
    notification_id: int,
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """単一通知を既読化"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    success = crud.mark_notification_as_read(db, notification_id=notification_id, user_id=user.id)
    if not success:
        raise HTTPException(status_code=404, detail="通知が見つかりません")
    return {"message": "通知を既読にしました", "success": True}


@app.post("/api/notifications/read-all")
def read_all_notifications(
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """全通知を一括既読化"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    count = crud.mark_all_notifications_as_read(db, user_id=user.id)
    return {"message": f"{count}件の通知を既読にしました", "read_count": count, "success": True}


# ==========================================
# Phase 8: ブックマーク（お気に入り） API
# ==========================================

@app.get("/api/bookmarks", response_model=schemas.BookmarkListResponse)
def get_my_bookmarks(
    target_type: Optional[str] = Query(None, description="対象種別（article, snippet）フィルタ"),
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """ログイン中ユーザーの保存したブックマーク一覧を取得"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    return crud.get_user_bookmarks(db, user_id=user.id, target_type=target_type)


@app.post("/api/bookmarks/toggle", response_model=schemas.BookmarkToggleResponse)
def toggle_bookmark(
    req: schemas.BookmarkToggleRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """記事またはスニペットのブックマーク保存・解除トグル"""
    user = resolve_viewer_user(db, viewer_id, token_user)
    result = crud.toggle_bookmark(
        db, user=user, target_type=req.target_type, target_id=req.target_id
    )
    crud.record_audit_log(
        db,
        operator_id=user.id,
        action="TOGGLE_BOOKMARK",
        target_entity=req.target_type,
        target_id=req.target_id,
        details=f"{'Bookmarked' if result.has_bookmarked else 'Unbookmarked'} {req.target_type} {req.target_id}",
    )
    db.commit()
    return result


# --- ユーザー関連 ---
@app.get("/api/users", response_model=List[schemas.SupervisorSimpleResponse])
def get_users(db: Session = Depends(get_db)):
    """デモ切り替え・一覧用の簡易ユーザー一覧取得"""
    users = db.query(models.User).all()
    return users


@app.get("/api/users/{target_id}", response_model=schemas.UserPublicProfile)
def get_user_profile(
    target_id: int,
    viewer_id: int = Query(..., description="閲覧しているユーザーのID"),
    db: Session = Depends(get_db),
):
    """閲覧者の権限に応じたユーザープロフィール（スキル・資格・上司部下・感謝バッジ）の取得"""
    profile = crud.get_user_profile(db, target_user_id=target_id, viewer_user_id=viewer_id)
    if not profile:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")
    return profile


@app.get("/api/users/{user_id}/history", response_model=List[schemas.UserSkillHistoryResponse])
def get_user_skill_history(
    user_id: int,
    viewer_id: int = Query(..., description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
):
    """ユーザーのスキル変動履歴を取得（本人、上司、管理職のみ）"""
    if not crud.check_access_permission(db, target_user_id=user_id, viewer_user_id=viewer_id):
        raise HTTPException(status_code=403, detail="履歴を閲覧する権限がありません")

    histories = (
        db.query(models.UserSkillHistory)
        .filter(models.UserSkillHistory.user_id == user_id)
        .order_by(models.UserSkillHistory.created_at.desc())
        .limit(50)
        .all()
    )
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    return [
        schemas.UserSkillHistoryResponse(
            id=h.id,
            user_id=h.user_id,
            skill_id=h.skill_id,
            skill_name=skill_dict.get(h.skill_id, "不明なスキル"),
            previous_level=h.previous_level,
            new_level=h.new_level,
            previous_point=h.previous_point,
            new_point=h.new_point,
            created_at=h.created_at,
        )
        for h in histories
    ]


@app.put("/api/users/{user_id}/profile", response_model=schemas.UserPublicProfile)
def update_user_profile(
    user_id: int,
    payload: schemas.UserUpdateProfile,
    viewer_id: int = Query(..., description="操作しているユーザーのID"),
    db: Session = Depends(get_db),
):
    """ユーザーのプロフィール（希望職種、志向メモ、メンター設定等）を更新"""
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or (viewer_id != user_id and viewer.role != "admin"):
        raise HTTPException(status_code=403, detail="プロフィールを更新する権限がありません")

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    if payload.target_job_type_id is not None:
        user.target_job_type_id = payload.target_job_type_id
    if payload.target_career_notes is not None:
        user.target_career_notes = payload.target_career_notes
    if payload.is_mentor is not None:
        user.is_mentor = payload.is_mentor
    if payload.teams_id is not None:
        user.teams_id = payload.teams_id

    crud.record_audit_log(
        db,
        operator_id=viewer_id,
        action="UPDATE_PROFILE",
        target_entity="user",
        target_id=user_id,
        details=f"Updated: target_job_type_id={payload.target_job_type_id}, is_mentor={payload.is_mentor}",
    )

    db.commit()
    db.refresh(user)
    return crud.get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


# --- スキル・チェックリスト更新 ---
@app.post("/api/users/{user_id}/skills/check", response_model=schemas.UserPublicProfile)
def update_user_skill_checks(
    user_id: int,
    payload: schemas.UserUpdateSkillItems,
    viewer_id: int = Query(..., description="操作しているユーザーのID"),
    db: Session = Depends(get_db),
):
    """スキルのチェック項目を更新し、合計点数・レベルを自動再計算"""
    if viewer_id != user_id:
        raise HTTPException(status_code=403, detail="他人のスキルチェックを更新することはできません")

    skill_item_ids = [
        item.id for item in db.query(models.SkillItem).filter(models.SkillItem.skill_id == payload.skill_id).all()
    ]

    db.query(models.UserSkillItem).filter(
        models.UserSkillItem.user_id == user_id,
        models.UserSkillItem.skill_item_id.in_(skill_item_ids),
    ).delete(synchronize_session=False)

    for item_id in payload.checked_item_ids:
        if item_id in skill_item_ids:
            db.add(models.UserSkillItem(user_id=user_id, skill_item_id=item_id))

    db.commit()

    # スコアとレベルを再計算（内部で変動があれば履歴テーブルにも追記）
    crud.calculate_and_save_user_skill(db, user_id=user_id, skill_id=payload.skill_id)

    return crud.get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


# --- メンターへのピアボーナス（感謝バッジ） ---
@app.post("/api/mentors/gratitude", response_model=schemas.MentorGratitudeResponse)
def send_mentor_gratitude(
    payload: schemas.MentorGratitudeCreate,
    sender_id: int = Query(..., description="送信者のユーザーID"),
    db: Session = Depends(get_db),
):
    """メンター相談後に感謝バッジとメッセージを贈呈（ピアボーナス）"""
    if sender_id == payload.mentor_id:
        raise HTTPException(status_code=400, detail="自分自身に感謝バッジを贈ることはできません")

    mentor = db.query(models.User).filter(models.User.id == payload.mentor_id).first()
    if not mentor:
        raise HTTPException(status_code=404, detail="メンターが見つかりません")

    gratitude = models.MentorGratitude(
        sender_id=sender_id,
        mentor_id=payload.mentor_id,
        badge_type=payload.badge_type,
        message=payload.message,
    )
    db.add(gratitude)

    crud.record_audit_log(
        db,
        operator_id=sender_id,
        action="SEND_GRATITUDE",
        target_entity="mentor_gratitude",
        target_id=payload.mentor_id,
        details=f"Badge: {payload.badge_type}",
    )

    db.commit()
    db.refresh(gratitude)

    sender = db.query(models.User).filter(models.User.id == sender_id).first()

    badge_label = {
        "gold_mentor": "ゴールドメンター",
        "silver_mentor": "シルバーメンター",
        "bronze_mentor": "ブロンズメンター",
        "problem_solver": "問題解決マスター",
        "kind_teacher": "丁寧な指導者",
    }.get(payload.badge_type, payload.badge_type)

    crud.create_notification(
        db,
        user_id=payload.mentor_id,
        sender_id=sender_id,
        notification_type="mentor_gratitude",
        title="メンター感謝バッジを受け取りました",
        message=f"{sender.name if sender else '同僚'} さんから「{badge_label}」バッジと感謝のメッセージが届きました。",
        link_url="/",
    )

    return schemas.MentorGratitudeResponse(
        id=gratitude.id,
        sender_id=sender_id,
        sender_name=sender.name if sender else "匿名社員",
        mentor_id=payload.mentor_id,
        badge_type=gratitude.badge_type,
        message=gratitude.message,
        created_at=gratitude.created_at,
    )


# --- 全社アナリティクス ---
@app.get("/api/analytics/summary", response_model=schemas.AnalyticsSummaryResponse)
def get_analytics_summary(
    viewer_id: int = Query(..., description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
):
    """経営・人事・管理職向け全社ケイパビリティ・アナリティクス"""
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail="アナリティクス閲覧権限がありません（管理職または管理者のみ）")

    return crud.get_analytics_summary(db)


@app.get("/api/analytics/dashboard", response_model=schemas.AnalyticsDashboardResponse)
def get_analytics_dashboard(
    viewer_id: int = Query(..., description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
):
    """経営・人事・管理職向け 3大ダッシュボード（組織・学習LMS・ナレッジ貢献）総合アナリティクス"""
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail="アナリティクス閲覧権限がありません（管理職または管理者のみ）")

    return crud.get_analytics_dashboard(db)



# --- マスタ取得 ---
@app.get("/api/skills/categories", response_model=List[schemas.SkillCategoryResponse])
def get_skill_categories(db: Session = Depends(get_db)):
    """カテゴリ、スキル、チェック項目、閾値の全マスタを取得"""
    categories = db.query(models.SkillCategory).order_by(models.SkillCategory.sort_order.asc()).all()
    return categories


@app.get("/api/skills", response_model=List[schemas.SkillResponse])
def get_skills(db: Session = Depends(get_db)):
    """全スキル一覧を取得"""
    return db.query(models.Skill).all()



@app.get("/api/job-types", response_model=List[schemas.JobTypeResponse])
def get_job_types(db: Session = Depends(get_db)):
    """職種一覧および目標レーダーチャート基準値を取得"""
    job_types = db.query(models.JobType).all()
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    response = []
    for jt in job_types:
        benchmarks = []
        for bm in jt.benchmarks:
            benchmarks.append(
                schemas.JobTypeSkillResponse(
                    id=bm.id,
                    job_type_id=bm.job_type_id,
                    skill_id=bm.skill_id,
                    target_level=bm.target_level,
                    skill_name=skill_dict.get(bm.skill_id, ""),
                )
            )
        response.append(
            schemas.JobTypeResponse(
                id=jt.id,
                name=jt.name,
                description=jt.description,
                benchmarks=benchmarks,
            )
        )
    return response


@app.get("/api/certifications", response_model=List[schemas.CertificationResponse])
def get_certifications(db: Session = Depends(get_db)):
    """資格マスタ一覧"""
    return db.query(models.Certification).all()


@app.post("/api/users/{user_id}/certifications", response_model=schemas.UserPublicProfile)
def add_user_certification(
    user_id: int,
    payload: schemas.UserCertificationCreate,
    viewer_id: int = Query(..., description="操作しているユーザーID"),
    db: Session = Depends(get_db),
):
    """ユーザーの所持資格を追加"""
    if viewer_id != user_id:
        viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
        if not viewer or viewer.role != "admin":
            raise HTTPException(status_code=403, detail="資格を追加する権限がありません")

    existing = (
        db.query(models.UserCertification)
        .filter(
            models.UserCertification.user_id == user_id,
            models.UserCertification.certification_id == payload.certification_id,
        )
        .first()
    )
    if not existing:
        user_cert = models.UserCertification(
            user_id=user_id,
            certification_id=payload.certification_id,
            acquired_date=payload.acquired_date,
        )
        db.add(user_cert)
        db.commit()

    return crud.get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


@app.delete("/api/users/{user_id}/certifications/{user_cert_id}", response_model=schemas.UserPublicProfile)
def delete_user_certification(
    user_id: int,
    user_cert_id: int,
    viewer_id: int = Query(..., description="操作しているユーザーID"),
    db: Session = Depends(get_db),
):
    """ユーザーの所持資格を削除"""
    if viewer_id != user_id:
        viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
        if not viewer or viewer.role != "admin":
            raise HTTPException(status_code=403, detail="資格を削除する権限がありません")

    user_cert = (
        db.query(models.UserCertification)
        .filter(
            models.UserCertification.id == user_cert_id,
            models.UserCertification.user_id == user_id,
        )
        .first()
    )
    if user_cert:
        db.delete(user_cert)
        db.commit()

    return crud.get_user_profile(db, target_user_id=user_id, viewer_user_id=viewer_id)


# --- タレント検索・社員一覧 ---
@app.get("/api/talent", response_model=List[schemas.UserPublicProfile])
def search_talent(
    viewer_id: int = Query(..., description="閲覧しているユーザーID"),
    keyword: Optional[str] = None,
    skill_id: Optional[int] = None,
    min_level: Optional[int] = None,
    certification_id: Optional[int] = None,
    is_mentor_only: Optional[bool] = False,
    department: Optional[str] = None,
    availability: Optional[str] = None,
    project_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    """社員検索（スキル・レベル・資格・メンター・稼働状況・キーワード）"""
    query = db.query(models.User)

    if keyword:
        kw = f"%{keyword}%"
        query = query.filter(
            (models.User.name.like(kw))
            | (models.User.email.like(kw))
            | (models.User.department.like(kw))
            | (models.User.target_career_notes.like(kw))
        )

    if department:
        query = query.filter(models.User.department == department)

    if is_mentor_only:
        query = query.filter(models.User.is_mentor == True)

    users = query.all()
    viewer_user = db.query(models.User).filter(models.User.id == viewer_id).first()
    # N+1クエリ防止: 一般社員等の場合は逆方向BFSで配下全階層部下IDを1回で先読み
    viewer_sub_ids = None
    is_mgr = crud.is_project_manager_role(viewer_user)
    if viewer_user and not is_mgr:
        viewer_sub_ids = crud.get_all_subordinate_ids(db, viewer_user.id)

    preloaded_summaries = crud.build_all_user_assignment_summaries(db) if is_mgr else None

    results = []
    for u in users:
        if skill_id is not None and min_level is not None:
            user_skill = (
                db.query(models.UserSkill)
                .filter(models.UserSkill.user_id == u.id, models.UserSkill.skill_id == skill_id)
                .first()
            )
            lvl = user_skill.level if user_skill else 1
            if lvl < min_level:
                continue

        if certification_id is not None:
            has_cert = (
                db.query(models.UserCertification)
                .filter(
                    models.UserCertification.user_id == u.id,
                    models.UserCertification.certification_id == certification_id,
                )
                .first()
            )
            if not has_cert:
                continue

        # 稼働状況・参画案件フィルタは営業・管理職・管理者のみ有効（一般社員への機密露出防止）
        if is_mgr and preloaded_summaries is not None:
            summary = preloaded_summaries.get(u.id, schemas.UserAssignmentSummary())
            if availability:
                if availability == "bench" and summary.availability_status != "bench":
                    continue
                elif availability == "partial" and summary.availability_status != "partial":
                    continue
                elif availability == "available" and summary.availability_status not in ("bench", "partial"):
                    continue
                elif availability == "full" and summary.availability_status != "full":
                    continue
                elif availability == "overloaded" and summary.availability_status != "overloaded":
                    continue
                elif availability == "releasing_soon" and not summary.is_releasing_soon:
                    continue
            if project_id is not None:
                if not any(ap.project_id == project_id for ap in summary.active_projects):
                    continue

        prof = crud.get_user_profile(
            db,
            target_user_id=u.id,
            viewer_user_id=viewer_id,
            viewer_user=viewer_user,
            viewer_all_subordinate_ids=viewer_sub_ids,
            preloaded_assignment_summaries=preloaded_summaries,
        )
        if prof:
            results.append(prof)

    return results


# --- 組織リレーション一括取得（フロントエンドのN+1クエリ解消用） ---
@app.get("/api/supervisors/relations", response_model=List[schemas.UserPublicProfile])
def get_all_supervisor_relations(
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """全社員の組織リレーションを1回のリクエストで一括取得"""
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail="組織リレーションの閲覧権限がありません")

    users = db.query(models.User).all()
    return [crud.get_user_profile(db, u.id, viewer_id) for u in users if crud.get_user_profile(db, u.id, viewer_id)]


# --- 上司部下設定 (管理者または管理職) ---
@app.post("/api/supervisors/assign")
def assign_supervisor(
    payload: schemas.AssignSupervisorRequest,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """上司と部下の関係を設定（管理職または管理者のみ可能）"""
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail="上司部下の割り当て権限がありません（管理職または管理者のみ）")

    existing = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == payload.subordinate_id,
            models.UserSupervisor.supervisor_id == payload.supervisor_id,
        )
        .first()
    )
    if not existing:
        rel = models.UserSupervisor(
            subordinate_id=payload.subordinate_id,
            supervisor_id=payload.supervisor_id,
        )
        db.add(rel)

        crud.record_audit_log(
            db,
            operator_id=viewer_id,
            action="ASSIGN_SUPERVISOR",
            target_entity="user_supervisor",
            target_id=payload.subordinate_id,
            details=f"Assigned supervisor {payload.supervisor_id}",
        )
        db.commit()

    return {"message": "上司を設定しました"}


@app.post("/api/supervisors/unassign")
def unassign_supervisor(
    payload: schemas.AssignSupervisorRequest,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """上司と部下の関係を解除"""
    viewer = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not viewer or viewer.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail="上司部下の解除権限がありません")

    rel = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == payload.subordinate_id,
            models.UserSupervisor.supervisor_id == payload.supervisor_id,
        )
        .first()
    )
    if rel:
        db.delete(rel)
        crud.record_audit_log(
            db,
            operator_id=viewer_id,
            action="UNASSIGN_SUPERVISOR",
            target_entity="user_supervisor",
            target_id=payload.subordinate_id,
            details=f"Unassigned supervisor {payload.supervisor_id}",
        )
        db.commit()

    return {"message": "上司の割り当てを解除しました"}


# ==========================================
# Phase 2: LMS 学習機能 API
# ==========================================

@app.get("/api/tracks", response_model=List[schemas.LearningTrackResponse])
def get_tracks(
    viewer_id: Optional[int] = Query(None, description="受講進捗を取得するユーザーID"),
    skill_id: Optional[int] = Query(None, description="スキルIDで関連コースを絞り込み"),
    db: Session = Depends(get_db),
):
    """大コース（ラーニングトラック）一覧を取得"""
    return crud.get_learning_tracks(db, user_id=viewer_id, skill_id=skill_id)


@app.get("/api/courses/{course_id}", response_model=schemas.CourseDetailResponse)
def get_course(
    course_id: int,
    viewer_id: Optional[int] = Query(None, description="受講進捗を取得するユーザーID"),
    db: Session = Depends(get_db),
):
    """コース詳細・単元シラバスを取得"""
    course = crud.get_course_detail(db, course_id=course_id, user_id=viewer_id)
    if not course:
        raise HTTPException(status_code=404, detail="コースが見つかりません")
    return course


@app.get("/api/lessons/{lesson_id}", response_model=schemas.LessonDetailResponse)
def get_lesson(
    lesson_id: int,
    viewer_id: Optional[int] = Query(None, description="受講進捗を取得するユーザーID"),
    db: Session = Depends(get_db),
):
    """単元教材の詳細（Markdown本文、動画URL等）を取得"""
    lesson = crud.get_lesson_detail(db, lesson_id=lesson_id, user_id=viewer_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="単元が見つかりません")
    return lesson


@app.post("/api/lessons/{lesson_id}/complete", response_model=schemas.LessonCompleteResponse)
def complete_lesson(
    lesson_id: int,
    viewer_id: int = Query(..., description="受講者のユーザーID"),
    db: Session = Depends(get_db),
):
    """単元を読了完了にし、スキル自動連動をトリガー"""
    try:
        return crud.complete_lesson(db, user_id=viewer_id, lesson_id=lesson_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/courses/{course_id}/quiz", response_model=schemas.CourseQuizResponse)
def get_course_quiz(
    course_id: int,
    db: Session = Depends(get_db),
):
    """コースの選択式クイズ設問・選択肢を取得（正解は非開示）"""
    quiz = crud.get_course_quiz(db, course_id=course_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="このコースにはクイズが存在しません")
    return quiz


@app.post("/api/courses/{course_id}/quiz/submit", response_model=schemas.QuizSubmissionResponse)
def submit_course_quiz(
    course_id: int,
    submission: schemas.QuizSubmissionRequest,
    viewer_id: int = Query(..., description="受験者のユーザーID"),
    db: Session = Depends(get_db),
):
    """クイズ解答を送信し、自動採点・合否判定・バッジ授与・スキル連動を実行"""
    try:
        return crud.submit_quiz(db, user_id=viewer_id, course_id=course_id, submission=submission)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/users/{user_id}/badges", response_model=List[schemas.UserBadgeResponse])
def get_user_badges(
    user_id: int,
    db: Session = Depends(get_db),
):
    """ユーザーが獲得した認定バッジ一覧を取得"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="ユーザーが見つかりません")

    user_badges = (
        db.query(models.UserBadge)
        .filter(models.UserBadge.user_id == user_id)
        .options(joinedload(models.UserBadge.badge))
        .order_by(models.UserBadge.earned_at.desc())
        .all()
    )
    res = []
    for ub in user_badges:
        if ub.badge:
            res.append(
                schemas.UserBadgeResponse(
                    id=ub.id,
                    badge_id=ub.badge_id,
                    badge=schemas.BadgeResponse.model_validate(ub.badge),
                    earned_at=ub.earned_at,
                )
            )
    return res


# ==========================================
# Phase 3: CMS (コース作成・編集) API
# ==========================================

def get_current_viewer(db: Session, viewer_id: int) -> models.User:
    user = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="指定されたユーザーが見つかりません。")
    return user


@app.get("/api/cms/dashboard", response_model=schemas.CmsDashboardResponse)
def get_cms_dashboard(
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """CMS一覧・サマリーKPI取得（管理者、管理職、作成者向け）"""
    viewer = get_current_viewer(db, viewer_id)
    return crud.get_cms_dashboard(db, viewer)


@app.get("/api/cms/tracks", response_model=List[schemas.LearningTrackResponse])
def get_cms_tracks(
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コース紐付け用トラック全件取得"""
    viewer = get_current_viewer(db, viewer_id)
    crud.check_cms_permission(viewer)
    tracks = db.query(models.LearningTrack).order_by(models.LearningTrack.sort_order.asc()).all()
    res = []
    for t in tracks:
        res.append(
            schemas.LearningTrackResponse(
                id=t.id,
                title=t.title,
                description=t.description,
                icon_name=t.icon_name or "code",
                target_job_type_id=t.target_job_type_id,
                target_job_type_name=t.target_job_type.name if t.target_job_type else None,
                sort_order=t.sort_order,
                courses=[],
                total_courses_count=0,
                completed_courses_count=0,
                progress_percentage=0,
            )
        )
    return res


@app.get("/api/cms/courses/{course_id}", response_model=schemas.CourseAdminDetail)
def get_cms_course_detail(
    course_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コース編集用詳細情報（単元一覧・クイズ設問正解・バッジ情報を含む）を取得"""
    viewer = get_current_viewer(db, viewer_id)
    return crud.get_cms_course_detail(db, course_id, viewer)


@app.post("/api/cms/courses", response_model=schemas.CourseAdminDetail)
def create_cms_course(
    data: schemas.CourseCreate,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """新規コースを作成"""
    viewer = get_current_viewer(db, viewer_id)
    course = crud.create_cms_course(db, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Created course '{course.title}' by {viewer.name}",
    )
    db.commit()
    return crud.get_cms_course_detail(db, course.id, viewer)


@app.put("/api/cms/courses/{course_id}", response_model=schemas.CourseAdminDetail)
def update_cms_course(
    course_id: int,
    data: schemas.CourseUpdate,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コース基本情報を更新"""
    viewer = get_current_viewer(db, viewer_id)
    course = crud.update_cms_course(db, course_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Updated course '{course.title}'",
    )
    db.commit()
    return crud.get_cms_course_detail(db, course.id, viewer)


@app.patch("/api/cms/courses/{course_id}/publish")
def toggle_cms_course_publish(
    course_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コースの公開 / 下書きステータスを即時切り替え"""
    viewer = get_current_viewer(db, viewer_id)
    course = crud.toggle_cms_course_publish(db, course_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_TOGGLE_PUBLISH",
        target_entity="course",
        target_id=course.id,
        details=f"Set is_published={course.is_published} for course '{course.title}'",
    )
    db.commit()
    return {"message": "公開ステータスを更新しました", "is_published": course.is_published}


@app.delete("/api/cms/courses/{course_id}")
def archive_cms_course(
    course_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コースを非公開化（受講履歴保護のため物理削除せずアーカイブ）"""
    viewer = get_current_viewer(db, viewer_id)
    course = crud.archive_cms_course(db, course_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_ARCHIVE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Archived course '{course.title}'",
    )
    db.commit()
    return {"message": "コースをアーカイブ（非公開化）しました"}


@app.post("/api/cms/courses/{course_id}/unarchive")
def unarchive_cms_course(
    course_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コースのアーカイブを解除し、下書き状態として復元"""
    viewer = get_current_viewer(db, viewer_id)
    course = crud.unarchive_cms_course(db, course_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UNARCHIVE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Unarchived course '{course.title}'",
    )
    db.commit()
    return {"message": "コースのアーカイブを解除しました（下書きとして復元）", "is_archived": False, "is_published": False}


# --- 単元 (Lesson) CMS API ---

@app.post("/api/cms/courses/{course_id}/lessons", response_model=schemas.LessonDetailResponse)
def create_cms_lesson(
    course_id: int,
    data: schemas.LessonCreate,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """単元を新規作成"""
    viewer = get_current_viewer(db, viewer_id)
    lesson = crud.create_cms_lesson(db, course_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_LESSON",
        target_entity="lesson",
        target_id=lesson.id,
        details=f"Created lesson '{lesson.title}' in course {course_id}",
    )
    db.commit()
    return schemas.LessonDetailResponse.model_validate(lesson)


@app.put("/api/cms/lessons/{lesson_id}", response_model=schemas.LessonDetailResponse)
def update_cms_lesson(
    lesson_id: int,
    data: schemas.LessonUpdate,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """単元を更新"""
    viewer = get_current_viewer(db, viewer_id)
    lesson = crud.update_cms_lesson(db, lesson_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_LESSON",
        target_entity="lesson",
        target_id=lesson.id,
        details=f"Updated lesson '{lesson.title}'",
    )
    db.commit()
    return schemas.LessonDetailResponse.model_validate(lesson)


@app.put("/api/cms/courses/{course_id}/lessons/reorder")
def reorder_cms_lessons(
    course_id: int,
    data: schemas.LessonsReorderRequest,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """単元の並び順を一括更新"""
    viewer = get_current_viewer(db, viewer_id)
    crud.reorder_cms_lessons(db, course_id, viewer, data.lesson_ids)
    return {"message": "単元の並び順を更新しました"}


@app.delete("/api/cms/lessons/{lesson_id}")
def delete_cms_lesson(
    lesson_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """単元を削除"""
    viewer = get_current_viewer(db, viewer_id)
    crud.delete_cms_lesson(db, lesson_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_LESSON",
        target_entity="lesson",
        target_id=lesson_id,
        details=f"Deleted lesson {lesson_id}",
    )
    db.commit()
    return {"message": "単元を削除しました"}


# --- クイズ (Quiz) CMS API ---

@app.get("/api/cms/courses/{course_id}/quiz", response_model=Optional[schemas.QuizAdminUpsert])
def get_cms_quiz(
    course_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """管理・編集用のクイズ（正解フラグ付き）を取得"""
    viewer = get_current_viewer(db, viewer_id)
    return crud.get_cms_quiz(db, course_id, viewer)


@app.put("/api/cms/courses/{course_id}/quiz", response_model=Optional[schemas.QuizAdminUpsert])
def upsert_cms_quiz(
    course_id: int,
    data: schemas.QuizAdminUpsert,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """クイズおよび設問・正解選択肢を一括保存"""
    viewer = get_current_viewer(db, viewer_id)
    quiz = crud.upsert_cms_quiz(db, course_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_QUIZ",
        target_entity="course_quiz",
        target_id=course_id,
        details=f"Upserted quiz with {len(data.questions)} questions for course {course_id}",
    )
    db.commit()
    return quiz


# --- バッジ (Badge) CMS API ---

@app.put("/api/cms/courses/{course_id}/badge", response_model=schemas.BadgeResponse)
def upsert_cms_badge(
    course_id: int,
    data: schemas.BadgeAdminUpsert,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コースの認定バッジを設定・更新"""
    viewer = get_current_viewer(db, viewer_id)
    badge = crud.upsert_cms_badge(db, course_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_BADGE",
        target_entity="badge",
        target_id=badge.id,
        details=f"Configured badge '{badge.name}' ({badge.badge_tier}) for course {course_id}",
    )
    db.commit()
    return schemas.BadgeResponse.model_validate(badge)


@app.delete("/api/cms/courses/{course_id}/badge")
def delete_cms_badge(
    course_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コースのバッジ設定を解除"""
    viewer = get_current_viewer(db, viewer_id)
    crud.delete_cms_badge(db, course_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_BADGE",
        target_entity="badge",
        target_id=course_id,
        details=f"Removed badge for course {course_id}",
    )
    db.commit()
    return {"message": "バッジ設定を解除しました"}


# ==========================================
# Phase 4: ナレッジプラットフォーム API
# ==========================================

@app.get("/api/articles", response_model=List[schemas.ArticleSummaryResponse])
def get_articles(
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    skill_id: Optional[int] = Query(None, description="スキルIDフィルタ"),
    tag: Optional[str] = Query(None, description="タグフィルタ"),
    query: Optional[str] = Query(None, description="検索キーワード"),
    sort_by: str = Query("latest", description="ソート（latest, popular, my）"),
    author_id: Optional[int] = Query(None, description="作成者IDフィルタ"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """技術記事一覧を取得"""
    effective_viewer_id = token_user.id if token_user else viewer_id
    return crud.get_articles(
        db,
        viewer_id=effective_viewer_id,
        skill_id=skill_id,
        tag=tag,
        query=query,
        sort_by=sort_by,
        author_id=author_id,
    )


@app.get("/api/articles/ranking", response_model=List[schemas.KnowledgeRankingResponse])
def get_popular_article_ranking(
    limit: int = Query(5, ge=1, le=20),
    db: Session = Depends(get_db),
):
    """社内人気記事ランキング TOP N"""
    return crud.get_popular_article_ranking(db, limit=limit)


@app.get("/api/articles/tags", response_model=List[schemas.KnowledgeTagSummary])
def get_popular_tags(
    limit: int = Query(15, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """記事タグ人気一覧（記事数順）"""
    return crud.get_popular_tags(db, limit=limit)


@app.get("/api/articles/badge/{user_id}", response_model=schemas.KnowledgeContributorBadge)
def get_user_knowledge_badge(
    user_id: int,
    db: Session = Depends(get_db),
):
    """指定ユーザーのナレッジ執筆貢献度バッジ取得"""
    return crud.get_user_knowledge_badge(db, user_id=user_id)


@app.get("/api/articles/{article_id}", response_model=schemas.ArticleDetailResponse)
def get_article(
    article_id: int,
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """技術記事詳細を取得（閲覧数インクリメント）"""
    effective_viewer_id = token_user.id if token_user else viewer_id
    return crud.get_article_detail(db, article_id=article_id, viewer_id=effective_viewer_id)


@app.post("/api/articles", response_model=schemas.ArticleDetailResponse)
def create_article(
    data: schemas.ArticleCreate,
    viewer_id: int = Query(..., description="作成者のユーザーID"),
    db: Session = Depends(get_db),
):
    """新しい技術記事を執筆・公開"""
    viewer = get_current_viewer(db, viewer_id)
    article = crud.create_article(db, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_ARTICLE",
        target_entity="article",
        target_id=article.id,
        details=f"Created article '{article.title}'",
    )
    db.commit()
    return crud.get_article_detail(db, article_id=article.id, viewer_id=viewer.id)


@app.put("/api/articles/{article_id}", response_model=schemas.ArticleDetailResponse)
def update_article(
    article_id: int,
    data: schemas.ArticleUpdate,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """技術記事を更新"""
    viewer = get_current_viewer(db, viewer_id)
    article = crud.update_article(db, article_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_ARTICLE",
        target_entity="article",
        target_id=article.id,
        details=f"Updated article '{article.title}'",
    )
    db.commit()
    return crud.get_article_detail(db, article_id=article.id, viewer_id=viewer.id)


@app.delete("/api/articles/{article_id}")
def delete_article(
    article_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """技術記事を削除"""
    viewer = get_current_viewer(db, viewer_id)
    crud.delete_article(db, article_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_ARTICLE",
        target_entity="article",
        target_id=article_id,
        details=f"Deleted article {article_id}",
    )
    db.commit()
    return {"message": "記事を削除しました"}


@app.post("/api/articles/{article_id}/like", response_model=schemas.ArticleLikeResponse)
def toggle_article_like(
    article_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """記事のいいね（LGTM）をトグル切り替え"""
    viewer = get_current_viewer(db, viewer_id)
    return crud.toggle_article_like(db, article_id=article_id, user=viewer)


# --- プログラムストレージ（コードスニペット） API ---

@app.get("/api/snippets", response_model=List[schemas.CodeSnippetResponse])
def get_snippets(
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    skill_id: Optional[int] = Query(None, description="スキルIDフィルタ"),
    language: Optional[str] = Query(None, description="プログラミング言語フィルタ"),
    query: Optional[str] = Query(None, description="検索キーワード"),
    author_id: Optional[int] = Query(None, description="作成者IDフィルタ"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """コードスニペット一覧を取得"""
    effective_viewer_id = token_user.id if token_user else viewer_id
    return crud.get_code_snippets(
        db,
        viewer_id=effective_viewer_id,
        skill_id=skill_id,
        language=language,
        query=query,
        author_id=author_id,
    )


@app.post("/api/snippets", response_model=schemas.CodeSnippetResponse)
def create_snippet(
    data: schemas.CodeSnippetCreate,
    viewer_id: int = Query(..., description="作成者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コードスニペットを新規登録"""
    viewer = get_current_viewer(db, viewer_id)
    snippet = crud.create_code_snippet(db, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CREATE_SNIPPET",
        target_entity="code_snippet",
        target_id=snippet.id,
        details=f"Created code snippet '{snippet.title}' ({snippet.language})",
    )
    db.commit()
    return schemas.CodeSnippetResponse(
        id=snippet.id,
        title=snippet.title,
        description=snippet.description,
        filename=snippet.filename,
        language=snippet.language,
        code_content=snippet.code_content,
        author_id=snippet.author_id,
        author_name=viewer.name,
        skill_id=snippet.skill_id,
        skill_name=snippet.skill.name if snippet.skill else None,
        is_public=snippet.is_public,
        created_at=snippet.created_at,
        updated_at=snippet.updated_at,
    )


@app.put("/api/snippets/{snippet_id}", response_model=schemas.CodeSnippetResponse)
def update_snippet(
    snippet_id: int,
    data: schemas.CodeSnippetUpdate,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コードスニペットを更新"""
    viewer = get_current_viewer(db, viewer_id)
    snippet = crud.update_code_snippet(db, snippet_id, viewer, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="UPDATE_SNIPPET",
        target_entity="code_snippet",
        target_id=snippet.id,
        details=f"Updated code snippet '{snippet.title}'",
    )
    db.commit()
    return schemas.CodeSnippetResponse(
        id=snippet.id,
        title=snippet.title,
        description=snippet.description,
        filename=snippet.filename,
        language=snippet.language,
        code_content=snippet.code_content,
        author_id=snippet.author_id,
        author_name=snippet.author.name if snippet.author else viewer.name,
        skill_id=snippet.skill_id,
        skill_name=snippet.skill.name if snippet.skill else None,
        is_public=snippet.is_public,
        created_at=snippet.created_at,
        updated_at=snippet.updated_at,
    )


@app.delete("/api/snippets/{snippet_id}")
def delete_snippet(
    snippet_id: int,
    viewer_id: int = Query(..., description="操作者のユーザーID"),
    db: Session = Depends(get_db),
):
    """コードスニペットを削除"""
    viewer = get_current_viewer(db, viewer_id)
    crud.delete_code_snippet(db, snippet_id, viewer)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="DELETE_SNIPPET",
        target_entity="code_snippet",
        target_id=snippet_id,
        details=f"Deleted code snippet {snippet_id}",
    )
    db.commit()
    return {"message": "コードスニペットを削除しました"}


# ==========================================
# Phase 9: スキル項目・職種要件 CMS API (admin & manager のみ)
# ==========================================

def check_cms_manager_permission(viewer: models.User):
    if viewer.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=403,
            detail="スキルおよび職種要件の編集権限がありません（管理者または管理職のみ）",
        )


# --- 1. スキルカテゴリ CMS API ---

@app.post("/api/cms/skill-categories", response_model=schemas.SkillCategoryResponse)
def create_cms_skill_category(
    data: schemas.SkillCategoryCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    cat = crud.create_skill_category(db, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_SKILL_CATEGORY",
        target_entity="skill_category",
        target_id=cat.id,
        details=f"Created skill category '{cat.name}'",
    )
    db.commit()
    return cat


@app.put("/api/cms/skill-categories/{category_id}", response_model=schemas.SkillCategoryResponse)
def update_cms_skill_category(
    category_id: int,
    data: schemas.SkillCategoryUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    cat = crud.update_skill_category(db, category_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_SKILL_CATEGORY",
        target_entity="skill_category",
        target_id=cat.id,
        details=f"Updated skill category '{cat.name}'",
    )
    db.commit()
    return cat


@app.delete("/api/cms/skill-categories/{category_id}")
def delete_cms_skill_category(
    category_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    crud.delete_skill_category(db, category_id)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_SKILL_CATEGORY",
        target_entity="skill_category",
        target_id=category_id,
        details=f"Deleted skill category {category_id}",
    )
    db.commit()
    return {"message": "カテゴリを削除しました"}


# --- 2. スキル CMS API ---

@app.post("/api/cms/skills", response_model=schemas.SkillResponse)
def create_cms_skill(
    data: schemas.SkillCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    skill = crud.create_skill(db, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_SKILL",
        target_entity="skill",
        target_id=skill.id,
        details=f"Created skill '{skill.name}' in category {skill.category_id}",
    )
    db.commit()
    return skill


@app.put("/api/cms/skills/{skill_id}", response_model=schemas.SkillResponse)
def update_cms_skill(
    skill_id: int,
    data: schemas.SkillUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    skill = crud.update_skill(db, skill_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_SKILL",
        target_entity="skill",
        target_id=skill.id,
        details=f"Updated skill '{skill.name}'",
    )
    db.commit()
    return skill


@app.delete("/api/cms/skills/{skill_id}")
def delete_cms_skill(
    skill_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    crud.delete_skill(db, skill_id)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_SKILL",
        target_entity="skill",
        target_id=skill_id,
        details=f"Deleted skill {skill_id}",
    )
    db.commit()
    return {"message": "スキルを削除しました"}


# --- 3. スキル項目 (SkillItem) CMS API ---

@app.post("/api/cms/skills/{skill_id}/items", response_model=schemas.SkillItemResponse)
def create_cms_skill_item(
    skill_id: int,
    data: schemas.SkillItemCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    item = crud.create_skill_item(db, skill_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_SKILL_ITEM",
        target_entity="skill_item",
        target_id=item.id,
        details=f"Created skill item '{item.title}' ({item.point}pt) for skill {skill_id}",
    )
    db.commit()
    return item


@app.put("/api/cms/skill-items/{item_id}", response_model=schemas.SkillItemResponse)
def update_cms_skill_item(
    item_id: int,
    data: schemas.SkillItemUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    item = crud.update_skill_item(db, item_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_SKILL_ITEM",
        target_entity="skill_item",
        target_id=item.id,
        details=f"Updated skill item '{item.title}' ({item.point}pt)",
    )
    db.commit()
    return item


@app.delete("/api/cms/skill-items/{item_id}")
def delete_cms_skill_item(
    item_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    crud.delete_skill_item(db, item_id)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_SKILL_ITEM",
        target_entity="skill_item",
        target_id=item_id,
        details=f"Deleted skill item {item_id}",
    )
    db.commit()
    return {"message": "チェック項目を削除しました"}


# --- 4. スキル閾値 (SkillThreshold) CMS API ---

@app.put("/api/cms/skills/{skill_id}/thresholds", response_model=List[schemas.SkillThresholdResponse])
def upsert_cms_skill_thresholds(
    skill_id: int,
    data: schemas.SkillThresholdUpsertRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    ths = crud.upsert_skill_thresholds(db, skill_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_SKILL_THRESHOLDS",
        target_entity="skill_threshold",
        target_id=skill_id,
        details=f"Updated thresholds for skill {skill_id}",
    )
    db.commit()
    return ths


# --- 5. 職種 (JobType) CMS API ---

@app.post("/api/cms/job-types", response_model=schemas.JobTypeResponse)
def create_cms_job_type(
    data: schemas.JobTypeCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    jt = crud.create_job_type(db, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_JOB_TYPE",
        target_entity="job_type",
        target_id=jt.id,
        details=f"Created job type '{jt.name}'",
    )
    db.commit()
    return schemas.JobTypeResponse(
        id=jt.id,
        name=jt.name,
        description=jt.description,
        benchmarks=[],
    )


@app.put("/api/cms/job-types/{job_type_id}", response_model=schemas.JobTypeResponse)
def update_cms_job_type(
    job_type_id: int,
    data: schemas.JobTypeUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    jt = crud.update_job_type(db, job_type_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_JOB_TYPE",
        target_entity="job_type",
        target_id=jt.id,
        details=f"Updated job type '{jt.name}'",
    )
    db.commit()
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    benchmarks = [
        schemas.JobTypeSkillResponse(
            id=bm.id,
            job_type_id=bm.job_type_id,
            skill_id=bm.skill_id,
            target_level=bm.target_level,
            skill_name=skill_dict.get(bm.skill_id, ""),
        )
        for bm in jt.benchmarks
    ]
    return schemas.JobTypeResponse(
        id=jt.id,
        name=jt.name,
        description=jt.description,
        benchmarks=benchmarks,
    )


@app.delete("/api/cms/job-types/{job_type_id}")
def delete_cms_job_type(
    job_type_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    crud.delete_job_type(db, job_type_id)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_JOB_TYPE",
        target_entity="job_type",
        target_id=job_type_id,
        details=f"Deleted job type {job_type_id}",
    )
    db.commit()
    return {"message": "職種を削除しました"}


# --- 6. 職種目標ベンチマーク (JobTypeSkill) CMS API ---

@app.put("/api/cms/job-types/{job_type_id}/benchmarks", response_model=List[schemas.JobTypeSkillResponse])
def upsert_cms_job_type_benchmarks(
    job_type_id: int,
    data: schemas.JobTypeBenchmarksUpsertRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    bms = crud.upsert_job_type_benchmarks(db, job_type_id, data)
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_JOB_TYPE_BENCHMARKS",
        target_entity="job_type_skill",
        target_id=job_type_id,
        details=f"Updated {len(bms)} benchmarks for job type {job_type_id}",
    )
    db.commit()
    skill_dict = {s.id: s.name for s in db.query(models.Skill).all()}
    return [
        schemas.JobTypeSkillResponse(
            id=bm.id,
            job_type_id=bm.job_type_id,
            skill_id=bm.skill_id,
            target_level=bm.target_level,
            skill_name=skill_dict.get(bm.skill_id, ""),
        )
        for bm in bms
    ]


# ==========================================
# Phase 10: スキルマトリクス & 全社ヒートマップ API
# ==========================================

@app.get("/api/matrix/skills", response_model=schemas.SkillMatrixResponse)
def get_skill_matrix_api(
    department: Optional[str] = Query(None, description="部署フィルタ"),
    job_type_id: Optional[int] = Query(None, description="職種フィルタ"),
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """管理者・管理職専用の社員別スキルマトリクスデータ取得"""
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    return crud.get_skill_matrix(db, department=department, job_type_id=job_type_id)


@app.get("/api/matrix/department-heatmap", response_model=schemas.DepartmentHeatmapResponse)
def get_department_heatmap_api(
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """管理者・管理職専用の部署別スキルケイパビリティヒートマップデータ取得"""
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)
    return crud.get_department_skill_heatmap(db)


@app.get("/api/matrix/export-csv")
def export_skill_matrix_csv_api(
    department: Optional[str] = Query(None, description="部署フィルタ"),
    job_type_id: Optional[int] = Query(None, description="職種フィルタ"),
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    db: Session = Depends(get_db),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
):
    """スキルマトリクスデータのCSVエクスポート（BOM付きUTF-8）"""
    viewer = resolve_viewer_user(db, viewer_id, token_user)
    check_cms_manager_permission(viewer)

    matrix_data = crud.get_skill_matrix(db, department=department, job_type_id=job_type_id)

    output = io.StringIO()
    writer = csv.writer(output)

    # ヘッダー行
    header = ["社員ID", "氏名", "メールアドレス", "ロール", "部署", "希望職種", "メンター", "平均レベル"]
    for sk in matrix_data.skills:
        header.append(f"{sk.category_name} - {sk.name}")
    writer.writerow(header)

    # データ行
    for row in matrix_data.rows:
        line = [
            row.user_id,
            row.user_name,
            row.email,
            row.role,
            row.department,
            row.target_job_type_name or "未設定",
            "○" if row.is_mentor else "-",
            f"{row.avg_level:.2f}",
        ]
        for sk in matrix_data.skills:
            cell = row.cells.get(sk.id)
            lvl_str = str(cell.level) if cell else "1"
            if cell and cell.target_level is not None:
                lvl_str += f" (目標:{cell.target_level})"
            line.append(lvl_str)
        writer.writerow(line)

    # BOM付きUTF-8で出力（Excelの文字化け防止）
    csv_bytes = "\ufeff" + output.getvalue()
    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="EXPORT_SKILL_MATRIX_CSV",
        target_entity="skill_matrix",
        target_id=0,
        details=f"Exported matrix CSV for {len(matrix_data.rows)} employees (dept={department}, jt={job_type_id})",
    )
    db.commit()

    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=skill_matrix_export.csv",
        },
    )


# ==========================================
# Phase 11 / Step 1: 画像アップロード API
# ==========================================

ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
ALLOWED_IMAGE_MIME_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp"}
MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10MB


@app.post("/api/uploads/image", response_model=schemas.UploadImageResponse)
async def upload_image(
    request: Request,
    file: UploadFile = File(...),
    viewer_id: Optional[int] = Form(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    画像ファイル（PNG, JPEG, GIF, WebP / 最大10MB）をアップロードしURLを返却
    ナレッジ記事エディタ・LMS単元エディタのCtrl+V・D&D対応
    """
    uploader_id = token_user.id if token_user else (viewer_id or None)

    # 拡張子チェック
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"許可されていない拡張子です（{ext}）。対応形式: PNG, JPG, JPEG, GIF, WebP",
        )

    # MIMEタイプチェック
    if file.content_type not in ALLOWED_IMAGE_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"許可されていないファイル形式です（{file.content_type}）。画像ファイルを選択してください",
        )

    # ファイルデータ読み込みとサイズチェック
    content = await file.read()
    if len(content) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"ファイルサイズが上限（10MB）を超えています（{len(content) / (1024 * 1024):.1f}MB）",
        )

    if len(content) == 0:
        raise HTTPException(status_code=400, detail="空のファイルはアップロードできません")

    # 安全なUUIDファイル名生成
    unique_filename = f"{uuid.uuid4().hex}{ext}"
    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob_name = f"{GCS_UPLOAD_PREFIX}/{unique_filename}" if GCS_UPLOAD_PREFIX else unique_filename
        blob = bucket.blob(blob_name)
        blob.upload_from_string(content, content_type=file.content_type or "application/octet-stream")
    else:
        destination_path = os.path.join(UPLOAD_DIR, unique_filename)
        with open(destination_path, "wb") as f:
            f.write(content)

    # 監査ログ記録
    if uploader_id:
        crud.record_audit_log(
            db,
            operator_id=uploader_id,
            action="UPLOAD_IMAGE",
            target_entity="upload",
            target_id=0,
            details=f"Uploaded {file.filename} as {unique_filename} ({len(content)} bytes)",
        )
        db.commit()

    # URL生成（Cloud Run 等リバースプロキシ配下では X-Forwarded-Proto を考慮して https 化）
    base_url = str(request.base_url).rstrip("/")
    if request.headers.get("x-forwarded-proto") == "https" and base_url.startswith("http://"):
        base_url = "https://" + base_url[len("http://"):]
    full_url = f"{base_url}/uploads/{unique_filename}"
    relative_url = f"/uploads/{unique_filename}"

    return schemas.UploadImageResponse(
        url=full_url,
        relative_url=relative_url,
        filename=unique_filename,
        original_name=file.filename or unique_filename,
        size=len(content),
    )


# ==========================================
# Step 2: 勉強会チーム ＆ イベント API
# ==========================================

@app.get("/api/study-groups", response_model=List[schemas.StudyGroupSummaryResponse])
def get_study_groups(
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """社内勉強会チーム一覧取得"""
    v_id = token_user.id if token_user else viewer_id
    return crud.get_study_groups(db, viewer_id=v_id)


@app.get("/api/study-groups/{group_id}", response_model=schemas.StudyGroupDetailResponse)
def get_study_group_detail(
    group_id: int,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """勉強会チーム詳細（メンバー・イベント一覧含む）取得"""
    v_id = token_user.id if token_user else viewer_id
    return crud.get_study_group_detail(db, group_id=group_id, viewer_id=v_id)


@app.post("/api/study-groups", response_model=schemas.StudyGroupSummaryResponse)
def create_study_group(
    data: schemas.StudyGroupCreate,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """社内勉強会チーム新規立ち上げ（全社員作成可能）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.create_study_group(db, creator_id=viewer.id, data=data)


@app.post("/api/study-groups/{group_id}/join")
def join_study_group(
    group_id: int,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """勉強会チームにメンバー参加"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    success = crud.join_study_group(db, user_id=viewer.id, group_id=group_id)
    return {"message": "チームに参加しました", "is_member": success}


@app.post("/api/study-groups/{group_id}/leave")
def leave_study_group(
    group_id: int,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """勉強会チームから脱退"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    crud.leave_study_group(db, user_id=viewer.id, group_id=group_id)
    return {"message": "チームから脱退しました", "is_member": False}


@app.get("/api/study-events", response_model=List[schemas.StudyEventResponse])
def get_study_events(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    group_id: Optional[int] = Query(None),
    skill_id: Optional[int] = Query(None),
    my_events_only: bool = Query(False),
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """勉強会・イベント一覧取得（カレンダー・月別フィルタ・グループ別対応）"""
    v_id = token_user.id if token_user else viewer_id
    return crud.get_study_events(
        db,
        viewer_id=v_id,
        year=year,
        month=month,
        group_id=group_id,
        skill_id=skill_id,
        my_events_only=my_events_only,
    )


@app.post("/api/study-events", response_model=schemas.StudyEventResponse)
def create_study_event(
    data: schemas.StudyEventCreate,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """勉強会イベント新規企画・募集（全社員作成可能）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.create_study_event(db, organizer_id=viewer.id, data=data)


@app.get("/api/study-events/{event_id}", response_model=schemas.StudyEventResponse)
def get_study_event(
    event_id: int,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """単一イベントの詳細取得"""
    v_id = token_user.id if token_user else viewer_id
    return crud.get_study_event_by_id(db, event_id=event_id, viewer_id=v_id)


@app.post("/api/study-events/{event_id}/participate")
def toggle_event_participation(
    event_id: int,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """イベント参加登録 / キャンセル切り替え（ワンクリック）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.toggle_event_participation(db, user_id=viewer.id, event_id=event_id)


@app.post("/api/study-events/{event_id}/complete", response_model=schemas.StudyEventCompleteResponse)
def complete_study_event(
    event_id: int,
    viewer_id: Optional[int] = Query(None),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """勉強会イベントの開催完了・実績確定（登壇者+2pt/参加者+1pt、バッジ付与）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.complete_study_event(db, event_id=event_id, user=viewer)


# ==========================================
# Phase 13: 業務経歴書（現場アサイン提出用） API
# ==========================================

@app.get("/api/users/{user_id}/career-sheet", response_model=schemas.CareerSheetResponse)
def get_user_career_sheet(
    user_id: int,
    viewer_id: Optional[int] = Query(None, description="閲覧者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """業務経歴書一式を取得（本人 / 全階層上長 / manager / admin / sales のみ許可）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    sheet = crud.get_career_sheet(db, target_user_id=user_id, viewer=viewer)
    if viewer.id != user_id:
        crud.record_audit_log(
            db,
            operator_id=viewer.id,
            action="VIEW_CAREER_SHEET",
            target_entity="career_sheet",
            target_id=user_id,
            details=f"Viewed career sheet of user {user_id} (viewer_role={viewer.role})",
        )
    return sheet


@app.put("/api/users/{user_id}/career-sheet", response_model=schemas.CareerSheetResponse)
def update_user_career_sheet(
    user_id: int,
    payload: schemas.CareerSheetUpdateRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """業務経歴書（基本情報・自己PR・スキルセット・業務経歴明細）を一括保存（本人・admin のみ）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.save_career_sheet(db, target_user_id=user_id, viewer=viewer, payload=payload)


@app.get("/api/users/{user_id}/career-sheet/export")
def export_user_career_sheet(
    user_id: int,
    format: str = Query("xlsx", description="出力形式（xlsx または pdf）"),
    masked: bool = Query(True, description="イニシャルマスキングON/OFF（true=客先提出用マスク）"),
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """業務経歴書を Excel (.xlsx) または PDF (.pdf) バイナリとしてエクスポート"""
    fmt = (format or "xlsx").strip().lower()
    if fmt not in ("xlsx", "pdf"):
        raise HTTPException(status_code=400, detail="出力形式は xlsx または pdf を指定してください")

    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    sheet = crud.get_career_sheet(db, target_user_id=user_id, viewer=viewer)

    if fmt == "xlsx":
        content = career_export.build_career_sheet_xlsx(sheet, masked=masked)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        content = career_export.build_career_sheet_pdf(sheet, masked=masked)
        media_type = "application/pdf"

    content_disposition = career_export.build_content_disposition(sheet, masked=masked, ext=fmt)

    crud.record_audit_log(
        db,
        operator_id=viewer.id,
        action="EXPORT_CAREER_SHEET",
        target_entity="career_sheet",
        target_id=user_id,
        details=f"Exported career sheet of user {user_id} (format={fmt}, masked={masked}, viewer_role={viewer.role})",
    )

    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": content_disposition,
            "Cache-Control": "no-store",
        },
    )


# ==========================================
# Phase 14: AIエージェント連携 (MCP / PAT) ＆ 承認レビュー API
# ==========================================

def _get_mcp_public_url() -> str:
    return os.environ.get("MCP_PUBLIC_URL", "").strip() or "http://127.0.0.1:8001/mcp"


@app.get("/api/mcp/tokens", response_model=schemas.McpTokenListResponse)
def list_my_mcp_tokens(
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """ログイン中ユーザーの MCP 個人APIトークン (PAT) 一覧と接続先URLを取得"""
    user = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    tokens = crud.list_user_api_tokens(db, user=user)
    return schemas.McpTokenListResponse(
        mcp_endpoint_url=_get_mcp_public_url(),
        max_active_tokens=crud.MAX_ACTIVE_API_TOKENS,
        tokens=tokens,
    )


@app.post("/api/mcp/tokens", response_model=schemas.McpTokenCreateResponse)
def create_my_mcp_token(
    req: schemas.McpTokenCreateRequest,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """MCP 個人APIトークン (PAT) を新規発行（平文トークンはこのレスポンスで1回のみ返却）"""
    user = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    summary, plain_token = crud.create_user_api_token(db, user=user, req=req)
    return schemas.McpTokenCreateResponse(
        token=summary,
        plain_token=plain_token,
        mcp_endpoint_url=_get_mcp_public_url(),
    )


@app.delete("/api/mcp/tokens/{token_id}", response_model=schemas.McpTokenRevokeResponse)
def revoke_my_mcp_token(
    token_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """MCP 個人APIトークン (PAT) を即時失効"""
    user = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.revoke_user_api_token(db, user=user, token_id=token_id)


@app.get("/api/admin/drafts", response_model=schemas.AdminDraftsResponse)
def get_admin_drafts(
    viewer_id: Optional[int] = Query(None, description="承認者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """承認者（manager / admin）向け統合レビュー用：全ユーザーの下書き記事・非公開スニペット・下書きコース一覧"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.get_admin_drafts(db, user=viewer)


@app.patch("/api/articles/{article_id}/publish", response_model=schemas.ArticlePublishResponse)
def publish_or_toggle_article_api(
    article_id: int,
    payload: Optional[schemas.PublishStateRequest] = None,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """技術記事の公開/非公開切替（承認者による本公開時は作成者へ通知送信）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    target_state = payload.is_published if payload is not None else None
    return crud.publish_or_toggle_article(db, article_id=article_id, user=viewer, target_state=target_state)


@app.patch("/api/snippets/{snippet_id}/publish", response_model=schemas.SnippetPublishResponse)
def publish_or_toggle_snippet_api(
    snippet_id: int,
    payload: Optional[schemas.PublishStateRequest] = None,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """コードスニペットの公開/非公開切替（承認者による本公開時は作成者へ通知送信）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    target_state = None
    if payload is not None:
        target_state = payload.is_public if payload.is_public is not None else payload.is_published
    return crud.publish_or_toggle_snippet(db, snippet_id=snippet_id, user=viewer, target_state=target_state)


# --- MCP サーバ (`currere-mcp`) 専用バックエンドAPI（PAT認証必須・公開安全ガード二重ロック） ---

@app.get("/api/mcp/tools/verify")
def mcp_verify_pat(
    pat_ctx=Depends(auth.get_mcp_pat_context),
):
    """PAT 検証（currere-mcp ASGI 認証ミドルウェアから呼び出し）"""
    user, token = pat_ctx
    return {
        "valid": True,
        "user_id": user.id,
        "name": user.name,
        "role": user.role,
        "is_mentor": bool(user.is_mentor),
        "token_id": token.id,
        "token_prefix": token.token_prefix,
    }


@app.get("/api/mcp/tools/skills")
def mcp_tool_list_skills(
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return crud.mcp_list_skills(db)


@app.get("/api/mcp/tools/articles")
def mcp_tool_search_articles(
    query: Optional[str] = Query(None),
    skill_id: Optional[int] = Query(None),
    tag: Optional[str] = Query(None),
    limit: int = Query(10, ge=1, le=50),
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return crud.mcp_search_articles(db, query=query, skill_id=skill_id, tag=tag, limit=limit)


@app.get("/api/mcp/tools/articles/{article_id}")
def mcp_tool_get_article(
    article_id: int,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return crud.mcp_get_article(db, user=user, article_id=article_id)


@app.get("/api/mcp/tools/snippets")
def mcp_tool_search_snippets(
    query: Optional[str] = Query(None),
    skill_id: Optional[int] = Query(None),
    language: Optional[str] = Query(None),
    limit: int = Query(10, ge=1, le=50),
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return crud.mcp_search_snippets(db, query=query, skill_id=skill_id, language=language, limit=limit)


@app.get("/api/mcp/tools/snippets/{snippet_id}")
def mcp_tool_get_snippet(
    snippet_id: int,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return crud.mcp_get_snippet(db, user=user, snippet_id=snippet_id)


@app.get("/api/mcp/tools/courses")
def mcp_tool_search_courses(
    query: Optional[str] = Query(None),
    skill_id: Optional[int] = Query(None),
    limit: int = Query(10, ge=1, le=50),
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    return crud.mcp_search_courses(db, query=query, skill_id=skill_id, limit=limit)


@app.get("/api/mcp/tools/courses/{course_id}")
def mcp_tool_get_course_detail(
    course_id: int,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return crud.mcp_get_course_detail(db, user=user, course_id=course_id)


@app.get("/api/mcp/tools/my-drafts")
def mcp_tool_list_my_drafts(
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, _ = pat_ctx
    return crud.mcp_list_my_drafts(db, user=user)


@app.post("/api/mcp/tools/articles/draft")
def mcp_tool_create_article_draft(
    data: schemas.McpArticleDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_create_article_draft(db, user=user, token=token, data=data)


@app.put("/api/mcp/tools/articles/{article_id}/draft")
def mcp_tool_update_article_draft(
    article_id: int,
    data: schemas.McpArticleDraftUpdate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_update_article_draft(db, user=user, token=token, article_id=article_id, data=data)


@app.post("/api/mcp/tools/snippets/draft")
def mcp_tool_create_snippet_draft(
    data: schemas.McpSnippetDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_create_snippet_draft(db, user=user, token=token, data=data)


@app.put("/api/mcp/tools/snippets/{snippet_id}/draft")
def mcp_tool_update_snippet_draft(
    snippet_id: int,
    data: schemas.McpSnippetDraftUpdate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_update_snippet_draft(db, user=user, token=token, snippet_id=snippet_id, data=data)


@app.post("/api/mcp/tools/courses/draft")
def mcp_tool_create_course_draft(
    data: schemas.McpCourseDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_create_course_draft(db, user=user, token=token, data=data)


@app.post("/api/mcp/tools/courses/{course_id}/lessons/draft")
def mcp_tool_add_lesson_to_course_draft(
    course_id: int,
    data: schemas.McpLessonDraftCreate,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_add_lesson_to_course_draft(db, user=user, token=token, course_id=course_id, data=data)


@app.put("/api/mcp/tools/courses/{course_id}/quiz/draft")
def mcp_tool_upsert_quiz_for_course_draft(
    course_id: int,
    data: schemas.McpQuizDraftUpsert,
    pat_ctx=Depends(auth.get_mcp_pat_context),
    db: Session = Depends(get_db),
):
    user, token = pat_ctx
    return crud.mcp_upsert_quiz_for_course_draft(db, user=user, token=token, course_id=course_id, data=data)


# ==========================================
# Phase 15: 現場・参画プロジェクト管理 API（Account -> Project -> Assignment）
# ==========================================

@app.get("/api/accounts", response_model=List[schemas.AccountResponse])
def get_accounts_api(
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """顧客・アカウント一覧（配下案件含む）を取得（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.get_accounts(db, viewer=viewer)


@app.post("/api/accounts", response_model=schemas.AccountResponse)
def create_account_api(
    data: schemas.AccountCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """顧客・アカウントを新規作成（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.create_account(db, data=data, viewer=viewer)


@app.put("/api/accounts/{account_id}", response_model=schemas.AccountResponse)
def update_account_api(
    account_id: int,
    data: schemas.AccountUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """顧客・アカウント情報を更新（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.update_account(db, account_id=account_id, data=data, viewer=viewer)


@app.delete("/api/accounts/{account_id}")
def delete_account_api(
    account_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """顧客・アカウントを削除（配下案件がある場合は400・営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.delete_account(db, account_id=account_id, viewer=viewer)


@app.get("/api/projects", response_model=schemas.ProjectDashboardResponse)
def get_projects_dashboard_api(
    keyword: Optional[str] = Query(None, description="案件名・アカウント名・技術・参画者名"),
    account_id: Optional[int] = Query(None, description="アカウントID"),
    account_importance: Optional[str] = Query(None, description="アカウント重要度 S/A/B/C"),
    importance: Optional[str] = Query(None, description="案件重要度 S/A/B/C"),
    status: Optional[str] = Query(None, description="案件ステータス"),
    contract_type: Optional[str] = Query(None, description="契約形態"),
    skill_id: Optional[int] = Query(None, description="使用スキルID"),
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """全社 アカウント＆現場・案件一覧、KPI、メンバー稼働状況、リリース予定アラートを取得（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.get_project_dashboard(
        db,
        viewer=viewer,
        keyword=keyword,
        account_id=account_id,
        account_importance=account_importance,
        importance=importance,
        status=status,
        contract_type=contract_type,
        skill_id=skill_id,
    )


@app.get("/api/projects/my", response_model=schemas.MyProjectsResponse)
def get_my_projects_api(
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """ログイン中ユーザー本人の参画中・予定・終了済み現場/案件を取得（金額・社内メモ除外）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.get_my_projects(db, user=viewer)


@app.get("/api/projects/{project_id}", response_model=schemas.ProjectResponse)
def get_project_detail_api(
    project_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """現場・案件詳細を取得（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.get_project_detail(db, project_id=project_id, viewer=viewer)


@app.post("/api/projects", response_model=schemas.ProjectResponse)
def create_project_api(
    data: schemas.ProjectCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """現場・案件を新規作成（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.create_project(db, data=data, viewer=viewer)


@app.put("/api/projects/{project_id}", response_model=schemas.ProjectResponse)
def update_project_api(
    project_id: int,
    data: schemas.ProjectUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """現場・案件情報を更新（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.update_project(db, project_id=project_id, data=data, viewer=viewer)


@app.delete("/api/projects/{project_id}")
def delete_project_api(
    project_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """現場・案件を削除（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.delete_project(db, project_id=project_id, viewer=viewer)


@app.post("/api/projects/{project_id}/assignments", response_model=schemas.ProjectAssignmentResponse)
def create_project_assignment_api(
    project_id: int,
    data: schemas.ProjectAssignmentCreate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """現場・案件にメンバーをアサイン（N:N 兼務対応・営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.create_project_assignment(db, project_id=project_id, data=data, viewer=viewer)


@app.put("/api/projects/assignments/{assignment_id}", response_model=schemas.ProjectAssignmentResponse)
def update_project_assignment_api(
    assignment_id: int,
    data: schemas.ProjectAssignmentUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """アサイン情報（稼働率・役割・期間・単価・ステータス等）を更新（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.update_project_assignment(db, assignment_id=assignment_id, data=data, viewer=viewer)


@app.delete("/api/projects/assignments/{assignment_id}")
def delete_project_assignment_api(
    assignment_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """アサイン情報を削除（営業/管理職/管理者限定）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.delete_project_assignment(db, assignment_id=assignment_id, viewer=viewer)


@app.patch("/api/projects/assignments/{assignment_id}/self-note", response_model=schemas.ProjectAssignmentResponse)
def update_my_assignment_note_api(
    assignment_id: int,
    data: schemas.ProjectAssignmentSelfUpdate,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """社員本人が自分のアサインの業務メモ・担当フェーズを更新"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.update_my_assignment_note(db, assignment_id=assignment_id, data=data, user=viewer)


@app.post("/api/users/{user_id}/career-sheet/import-assignment/{assignment_id}", response_model=schemas.ProjectHistoryResponse)
def import_assignment_to_career_sheet_api(
    user_id: int,
    assignment_id: int,
    viewer_id: Optional[int] = Query(None, description="操作者のユーザーID"),
    token_user: Optional[models.User] = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db),
):
    """参画案件を業務経歴書へワンクリック取り込み（顧客実名は転記しない）"""
    viewer = resolve_viewer_user(db, viewer_id=viewer_id, token_user=token_user)
    return crud.import_assignment_to_career_sheet(
        db,
        target_user_id=user_id,
        assignment_id=assignment_id,
        viewer=viewer,
    )





