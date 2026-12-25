from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.services import lms as lms_service

router = APIRouter()


@router.get("/api/tracks", response_model=List[schemas.LearningTrackResponse])
def get_tracks(
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    skill_id: Optional[int] = Query(None, description="スキルIDで関連コースを絞り込み"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """大コース（ラーニングトラック）一覧を取得"""
    return lms_service.get_learning_tracks(db, user_id=current_user.id, skill_id=skill_id)


@router.get("/api/courses/{course_id}", response_model=schemas.CourseDetailResponse)
def get_course(
    course_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """コース詳細・単元シラバスを取得"""
    course = lms_service.get_course_detail(db, course_id=course_id, user_id=current_user.id)
    if not course:
        raise HTTPException(status_code=404, detail="コースが見つかりません")
    return course


@router.get("/api/lessons/{lesson_id}", response_model=schemas.LessonDetailResponse)
def get_lesson(
    lesson_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """単元教材の詳細（Markdown本文、動画URL等）を取得"""
    lesson = lms_service.get_lesson_detail(db, lesson_id=lesson_id, user_id=current_user.id)
    if not lesson:
        raise HTTPException(status_code=404, detail="単元が見つかりません")
    return lesson


@router.post("/api/lessons/{lesson_id}/complete", response_model=schemas.LessonCompleteResponse)
def complete_lesson(
    lesson_id: int,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """単元を読了完了にし、スキル自動連動をトリガー"""
    try:
        return lms_service.complete_lesson(db, user_id=current_user.id, lesson_id=lesson_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/api/lessons/{lesson_id}/quiz", response_model=schemas.LessonQuizResponse)
def get_lesson_quiz(
    lesson_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """単元の確認テスト設問・選択肢を取得（正解は非開示）"""
    quiz = lms_service.get_lesson_quiz(db, lesson_id=lesson_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="この単元には確認テストが存在しません")
    return quiz


@router.post("/api/lessons/{lesson_id}/quiz/submit", response_model=schemas.LessonQuizSubmissionResponse)
def submit_lesson_quiz(
    lesson_id: int,
    submission: schemas.QuizSubmissionRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """単元確認テストの解答を送信し、自動採点・履歴保存・合格時の自動完了を実行"""
    try:
        return lms_service.submit_lesson_quiz(
            db, user_id=current_user.id, lesson_id=lesson_id, submission=submission
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/api/courses/{course_id}/quiz", response_model=schemas.CourseQuizResponse)
def get_course_quiz(
    course_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """コースの選択式クイズ設問・選択肢を取得（正解は非開示）"""
    quiz = lms_service.get_course_quiz(db, course_id=course_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="このコースにはクイズが存在しません")
    return quiz


@router.post("/api/courses/{course_id}/quiz/submit", response_model=schemas.QuizSubmissionResponse)
def submit_course_quiz(
    course_id: int,
    submission: schemas.QuizSubmissionRequest,
    viewer_id: Optional[int] = Query(None, deprecated=True, description="互換用（非推奨・認証ユーザーIDを使用）"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """クイズ解答を送信し、自動採点・合否判定・バッジ授与・スキル連動を実行"""
    try:
        return lms_service.submit_quiz(db, user_id=current_user.id, course_id=course_id, submission=submission)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
