from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import cms as cms_service

router = APIRouter()


@router.get("/api/cms/dashboard", response_model=schemas.CmsDashboardResponse)
def get_cms_dashboard(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """CMS一覧・サマリーKPI取得（管理者、管理職、作成者向け）"""
    return cms_service.get_cms_dashboard(db, current_user)


@router.get("/api/cms/tracks", response_model=List[schemas.LearningTrackResponse])
def get_cms_tracks(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コース紐付け用トラック全件取得"""
    return cms_service.get_cms_tracks(db, current_user)


@router.get("/api/cms/courses/{course_id}", response_model=schemas.CourseAdminDetail)
def get_cms_course_detail(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コース編集用詳細情報（単元一覧・クイズ設問正解・バッジ情報を含む）を取得"""
    return cms_service.get_cms_course_detail(db, course_id, current_user)


@router.post("/api/cms/courses", response_model=schemas.CourseAdminDetail)
def create_cms_course(
    data: schemas.CourseCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """新規コースを作成"""
    return cms_service.create_cms_course_with_audit(db, current_user, data)


@router.put("/api/cms/courses/{course_id}", response_model=schemas.CourseAdminDetail)
def update_cms_course(
    course_id: int,
    data: schemas.CourseUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コース基本情報を更新"""
    return cms_service.update_cms_course_with_audit(db, course_id, current_user, data)


@router.patch("/api/cms/courses/{course_id}/publish")
def toggle_cms_course_publish(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コースの公開 / 下書きステータスを即時切り替え"""
    return cms_service.toggle_cms_course_publish_with_audit(db, course_id, current_user)


@router.delete("/api/cms/courses/{course_id}")
def archive_cms_course(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コースを非公開化（受講履歴保護のため物理削除せずアーカイブ）"""
    return cms_service.archive_cms_course_with_audit(db, course_id, current_user)


@router.post("/api/cms/courses/{course_id}/unarchive")
def unarchive_cms_course(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コースのアーカイブを解除し、下書き状態として復元"""
    return cms_service.unarchive_cms_course_with_audit(db, course_id, current_user)


@router.post("/api/cms/courses/{course_id}/lessons", response_model=schemas.LessonDetailResponse)
def create_cms_lesson(
    course_id: int,
    data: schemas.LessonCreate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """単元を新規作成"""
    return cms_service.create_cms_lesson_with_audit(db, course_id, current_user, data)


@router.put("/api/cms/courses/{course_id}/lessons/reorder")
def reorder_cms_lessons(
    course_id: int,
    data: schemas.LessonsReorderRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """単元の並び順を一括更新"""
    cms_service.reorder_cms_lessons(db, course_id, current_user, data.lesson_ids)
    return {"message": "単元の並び順を更新しました"}


@router.put("/api/cms/lessons/{lesson_id}", response_model=schemas.LessonDetailResponse)
def update_cms_lesson(
    lesson_id: int,
    data: schemas.LessonUpdate,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """単元を更新"""
    return cms_service.update_cms_lesson_with_audit(db, lesson_id, current_user, data)


@router.delete("/api/cms/lessons/{lesson_id}")
def delete_cms_lesson(
    lesson_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """単元を削除"""
    return cms_service.delete_cms_lesson_with_audit(db, lesson_id, current_user)


@router.get("/api/cms/courses/{course_id}/quiz", response_model=Optional[schemas.QuizAdminUpsert])
def get_cms_quiz(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """管理・編集用のクイズ（正解フラグ付き）を取得"""
    return cms_service.get_cms_quiz(db, course_id, current_user)


@router.put("/api/cms/courses/{course_id}/quiz", response_model=Optional[schemas.QuizAdminUpsert])
def upsert_cms_quiz(
    course_id: int,
    data: schemas.QuizAdminUpsert,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """クイズおよび設問・正解選択肢を一括保存"""
    return cms_service.upsert_cms_quiz_with_audit(db, course_id, current_user, data)


@router.delete("/api/cms/courses/{course_id}/quiz")
def delete_cms_quiz(
    course_id: int,
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コース修了テストを削除（既完了状態は巻き戻さない）"""
    return cms_service.delete_cms_quiz_with_audit(db, course_id, current_user)


@router.get("/api/cms/lessons/{lesson_id}/quiz", response_model=Optional[schemas.LessonQuizAdminUpsert])
def get_cms_lesson_quiz(
    lesson_id: int,
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """管理・編集用の単元確認テスト（正解フラグ付き）を取得"""
    return cms_service.get_cms_lesson_quiz(db, lesson_id, current_user)


@router.put("/api/cms/lessons/{lesson_id}/quiz", response_model=schemas.LessonQuizAdminUpsert)
def upsert_cms_lesson_quiz(
    lesson_id: int,
    data: schemas.LessonQuizAdminUpsert,
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """単元確認テストを作成・更新（既存履歴を保持）"""
    return cms_service.upsert_cms_lesson_quiz_with_audit(db, lesson_id, current_user, data)


@router.delete("/api/cms/lessons/{lesson_id}/quiz")
def delete_cms_lesson_quiz(
    lesson_id: int,
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """単元確認テストを削除（既完了状態は巻き戻さない）"""
    return cms_service.delete_cms_lesson_quiz_with_audit(db, lesson_id, current_user)


@router.put("/api/cms/courses/{course_id}/badge", response_model=schemas.BadgeResponse)
def upsert_cms_badge(
    course_id: int,
    data: schemas.BadgeAdminUpsert,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コースの認定バッジを設定・更新"""
    return cms_service.upsert_cms_badge_with_audit(db, course_id, current_user, data)


@router.delete("/api/cms/courses/{course_id}/badge")
def delete_cms_badge(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.require_cms_editor),
    db: Session = Depends(get_db),
):
    """コースのバッジ設定を解除"""
    return cms_service.delete_cms_badge_with_audit(db, course_id, current_user)
