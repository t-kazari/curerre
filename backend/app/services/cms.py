from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.services.shared.audit import record_audit_log
from app.services.shared.notifications import create_notification
from app.services.shared.permissions import check_cms_permission
from app.services.shared.quiz import (
    build_lesson_quiz_summary_map,
    validate_quiz_payload,
)



def get_cms_dashboard(db: Session, user: models.User) -> schemas.CmsDashboardResponse:
    """CMSダッシュボード用の一覧およびKPIサマリーを取得"""
    check_cms_permission(user)

    courses = (
        db.query(models.Course)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons),
        )
        .order_by(models.Course.is_archived.asc(), models.Course.id.desc())
        .all()
    )

    total_courses = len(courses)
    published_courses = sum(1 for c in courses if c.is_published and not c.is_archived)
    draft_courses = sum(1 for c in courses if not c.is_published and not c.is_archived)
    total_lessons = sum(len(c.lessons) for c in courses if not c.is_archived)
    badge_courses = sum(1 for c in courses if c.badge is not None and not c.is_archived)

    summaries = []
    for c in courses:
        track = c.track_associations[0].track if c.track_associations else None
        summaries.append(
            schemas.CourseAdminSummary(
                id=c.id,
                title=c.title,
                description=c.description,
                skill_id=c.skill_id,
                skill_name=c.skill.name if c.skill else None,
                difficulty_level=c.difficulty_level,
                estimated_minutes=c.estimated_minutes,
                sort_order=c.sort_order,
                is_published=c.is_published,
                is_archived=c.is_archived,
                author_id=c.author_id,
                author_name=c.author.name if c.author else None,
                track_id=track.id if track else None,
                track_title=track.title if track else None,
                lessons_count=len(c.lessons),
                has_quiz=c.quiz is not None,
                has_badge=c.badge is not None,
                badge_tier=c.badge.badge_tier if c.badge else None,
                badge_name=c.badge.name if c.badge else None,
                linked_skill_item_id=c.linked_skill_item_id,
                linked_skill_item_title=c.linked_skill_item.title if c.linked_skill_item else None,
            )
        )

    return schemas.CmsDashboardResponse(
        total_courses=total_courses,
        published_courses=published_courses,
        draft_courses=draft_courses,
        total_lessons=total_lessons,
        badge_courses=badge_courses,
        courses=summaries,
    )


def get_cms_course_detail(db: Session, course_id: int, user: models.User) -> schemas.CourseAdminDetail:
    """コースの編集用詳細情報（全単元・クイズ設問正解フラグ・バッジ）を取得"""
    course = (
        db.query(models.Course)
        .filter(models.Course.id == course_id)
        .options(
            joinedload(models.Course.author),
            joinedload(models.Course.skill),
            joinedload(models.Course.linked_skill_item),
            joinedload(models.Course.badge),
            joinedload(models.Course.track_associations).joinedload(models.LearningTrackCourse.track),
            selectinload(models.Course.lessons)
            .joinedload(models.Lesson.quiz)
            .selectinload(models.LessonQuiz.questions),
            joinedload(models.Course.quiz).selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices),
        )
        .first()
    )
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    track = course.track_associations[0].track if course.track_associations else None

    # レッスン一覧（確認テストメタ情報含む）
    quiz_summary_map = build_lesson_quiz_summary_map(db, course.lessons, user_id=None)
    lessons_list = []
    for l in sorted(course.lessons, key=lambda x: x.sort_order):
        q_sum = quiz_summary_map.get(l.id, {})
        lessons_list.append(
            schemas.LessonDetailResponse(
                id=l.id,
                course_id=l.course_id,
                title=l.title,
                sort_order=l.sort_order,
                content_type=l.content_type,
                content_body=l.content_body,
                media_url=l.media_url,
                is_completed=False,
                linked_skill_item_id=l.linked_skill_item_id,
                has_quiz=q_sum.get("has_quiz", False),
                quiz_is_required=q_sum.get("quiz_is_required", False),
                quiz_passed=False,
                quiz_best_score=None,
                quiz_attempts_count=0,
                quiz_question_count=q_sum.get("quiz_question_count", 0),
                quiz_passing_percentage=q_sum.get("quiz_passing_percentage"),
                quiz_title=q_sum.get("quiz_title"),
            )
        )

    # クイズ詳細
    quiz_data = None
    if course.quiz:
        questions = []
        for q in sorted(course.quiz.questions, key=lambda x: x.sort_order):
            choices = [
                schemas.QuizChoiceAdmin(
                    id=ch.id,
                    choice_text=ch.choice_text,
                    is_correct=ch.is_correct,
                    sort_order=ch.sort_order,
                )
                for ch in sorted(q.choices, key=lambda x: x.sort_order)
            ]
            questions.append(
                schemas.QuizQuestionAdmin(
                    id=q.id,
                    question_text=q.question_text,
                    question_type=q.question_type or "single",
                    explanation=q.explanation,
                    sort_order=q.sort_order,
                    choices=choices,
                )
            )
        quiz_data = schemas.QuizAdminUpsert(
            title=course.quiz.title,
            passing_percentage=course.quiz.passing_percentage,
            questions=questions,
        )

    badge_data = schemas.BadgeResponse.model_validate(course.badge) if course.badge else None

    return schemas.CourseAdminDetail(
        id=course.id,
        title=course.title,
        description=course.description,
        skill_id=course.skill_id,
        skill_name=course.skill.name if course.skill else None,
        difficulty_level=course.difficulty_level,
        estimated_minutes=course.estimated_minutes,
        sort_order=course.sort_order,
        is_published=course.is_published,
        is_archived=course.is_archived,
        author_id=course.author_id,
        author_name=course.author.name if course.author else None,
        track_id=track.id if track else None,
        track_title=track.title if track else None,
        linked_skill_item_id=course.linked_skill_item_id,
        linked_skill_item_title=course.linked_skill_item.title if course.linked_skill_item else None,
        lessons=lessons_list,
        quiz=quiz_data,
        badge=badge_data,
    )


def notify_course_published(db: Session, course: models.Course, sender_id: int):
    """コース公開時に全社員へ通知を発行"""
    users = db.query(models.User).all()
    for u in users:
        if u.id != sender_id:
            create_notification(
                db,
                user_id=u.id,
                sender_id=sender_id,
                notification_type="course_published",
                title="新着コースが公開されました",
                message=f"新しいコース「{course.title}」が公開されました。早速学習を始めてみましょう！",
                link_url=f"/courses/{course.id}",
            )


def create_cms_course(db: Session, user: models.User, data: schemas.CourseCreate) -> models.Course:
    """新規コースを作成"""
    check_cms_permission(user)

    new_course = models.Course(
        title=data.title,
        description=data.description,
        skill_id=data.skill_id,
        difficulty_level=data.difficulty_level,
        estimated_minutes=data.estimated_minutes,
        sort_order=data.sort_order,
        is_published=data.is_published,
        is_archived=False,
        author_id=user.id,
        linked_skill_item_id=data.linked_skill_item_id,
    )
    db.add(new_course)
    db.flush()

    if data.track_id:
        track = db.query(models.LearningTrack).filter(models.LearningTrack.id == data.track_id).first()
        if track:
            max_order = (
                db.query(models.LearningTrackCourse.sort_order)
                .filter(models.LearningTrackCourse.track_id == track.id)
                .order_by(models.LearningTrackCourse.sort_order.desc())
                .first()
            )
            next_sort = (max_order[0] + 1) if max_order else 1
            tc = models.LearningTrackCourse(track_id=track.id, course_id=new_course.id, sort_order=next_sort)
            db.add(tc)

    db.commit()
    db.refresh(new_course)

    if new_course.is_published:
        notify_course_published(db, new_course, sender_id=user.id)

    return new_course


def update_cms_course(db: Session, course_id: int, user: models.User, data: schemas.CourseUpdate) -> models.Course:
    """コース基本情報を更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)
    was_published = course.is_published

    if data.title is not None:
        course.title = data.title
    if data.description is not None:
        course.description = data.description
    if data.skill_id is not None:
        course.skill_id = data.skill_id
    if data.difficulty_level is not None:
        course.difficulty_level = data.difficulty_level
    if data.estimated_minutes is not None:
        course.estimated_minutes = data.estimated_minutes
    if data.sort_order is not None:
        course.sort_order = data.sort_order
    if data.is_published is not None:
        course.is_published = data.is_published
    if data.is_archived is not None:
        course.is_archived = data.is_archived
    if data.linked_skill_item_id is not None:
        course.linked_skill_item_id = data.linked_skill_item_id

    # トラック関連付けの更新
    if data.track_id is not None:
        db.query(models.LearningTrackCourse).filter(models.LearningTrackCourse.course_id == course.id).delete()
        if data.track_id > 0:
            tc = models.LearningTrackCourse(track_id=data.track_id, course_id=course.id, sort_order=course.sort_order)
            db.add(tc)

    db.commit()
    db.refresh(course)

    if not was_published and course.is_published:
        notify_course_published(db, course, sender_id=user.id)

    return course


def toggle_cms_course_publish(db: Session, course_id: int, user: models.User) -> models.Course:
    """公開/下書きの即時切替"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_published = not course.is_published
    db.commit()
    db.refresh(course)

    if course.is_published:
        notify_course_published(db, course, sender_id=user.id)
        if course.author_id and course.author_id != user.id:
            create_notification(
                db,
                user_id=course.author_id,
                sender_id=user.id,
                notification_type="course_published",
                title="学習コースが承認・公開されました",
                message=f"あなたが作成した学習コース「{course.title}」が {user.name} さんにより承認・公開されました！",
                link_url=f"/courses/{course.id}",
            )

    return course


def archive_cms_course(db: Session, course_id: int, user: models.User) -> models.Course:
    """受講履歴を保持するため物理削除せず、非公開化（アーカイブ）する"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_archived = True
    course.is_published = False
    db.commit()
    db.refresh(course)
    return course


def unarchive_cms_course(db: Session, course_id: int, user: models.User) -> models.Course:
    """アーカイブを解除し、下書き状態として復元する"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    course.is_archived = False
    course.is_published = False
    db.commit()
    db.refresh(course)
    return course


def create_cms_lesson(db: Session, course_id: int, user: models.User, data: schemas.LessonCreate) -> models.Lesson:
    """単元を追加"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    # 順序の自動採番
    max_order = (
        db.query(models.Lesson.sort_order)
        .filter(models.Lesson.course_id == course.id)
        .order_by(models.Lesson.sort_order.desc())
        .first()
    )
    sort_order = data.sort_order or ((max_order[0] + 1) if max_order else 1)

    lesson = models.Lesson(
        course_id=course.id,
        title=data.title,
        sort_order=sort_order,
        content_type=data.content_type,
        content_body=data.content_body,
        media_url=data.media_url,
        is_published=data.is_published,
        linked_skill_item_id=data.linked_skill_item_id,
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)
    return lesson


def update_cms_lesson(db: Session, lesson_id: int, user: models.User, data: schemas.LessonUpdate) -> models.Lesson:
    """単元を更新"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    if data.title is not None:
        lesson.title = data.title
    if data.sort_order is not None:
        lesson.sort_order = data.sort_order
    if data.content_type is not None:
        lesson.content_type = data.content_type
    if data.content_body is not None:
        lesson.content_body = data.content_body
    if data.media_url is not None:
        lesson.media_url = data.media_url
    if data.is_published is not None:
        lesson.is_published = data.is_published
    if data.linked_skill_item_id is not None:
        lesson.linked_skill_item_id = data.linked_skill_item_id

    db.commit()
    db.refresh(lesson)
    return lesson


def reorder_cms_lessons(db: Session, course_id: int, user: models.User, lesson_ids: List[int]) -> bool:
    """単元の並び順を一括更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    for idx, lid in enumerate(lesson_ids):
        db.query(models.Lesson).filter(models.Lesson.id == lid, models.Lesson.course_id == course.id).update(
            {"sort_order": idx + 1}
        )
    db.commit()
    return True


def delete_cms_lesson(db: Session, lesson_id: int, user: models.User) -> bool:
    """単元を削除"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    db.delete(lesson)
    db.commit()
    return True


def get_cms_quiz(db: Session, course_id: int, user: models.User) -> Optional[schemas.QuizAdminUpsert]:
    """管理・編集用クイズデータ（正解フラグ付き）を取得"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    quiz = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        return None

    questions = []
    for q in sorted(quiz.questions, key=lambda x: x.sort_order):
        choices = [
            schemas.QuizChoiceAdmin(
                id=ch.id,
                choice_text=ch.choice_text,
                is_correct=ch.is_correct,
                sort_order=ch.sort_order,
            )
            for ch in sorted(q.choices, key=lambda x: x.sort_order)
        ]
        questions.append(
            schemas.QuizQuestionAdmin(
                id=q.id,
                question_text=q.question_text,
                question_type=q.question_type or "single",
                explanation=q.explanation,
                sort_order=q.sort_order,
                choices=choices,
            )
        )

    return schemas.QuizAdminUpsert(
        title=quiz.title,
        passing_percentage=quiz.passing_percentage,
        questions=questions,
    )


def upsert_cms_quiz(db: Session, course_id: int, user: models.User, data: schemas.QuizAdminUpsert) -> schemas.QuizAdminUpsert:
    """クイズおよび設問・選択肢を一括作成・更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    clean_title = validate_quiz_payload(data.title, data.passing_percentage, data.questions)

    quiz = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course_id).first()
    if not quiz:
        quiz = models.CourseQuiz(
            course_id=course_id,
            title=clean_title,
            passing_percentage=data.passing_percentage,
        )
        db.add(quiz)
        db.flush()
    else:
        quiz.title = clean_title
        quiz.passing_percentage = data.passing_percentage
        # SQLiteでPRAGMA foreign_keys未設定のためORMカスケードで確実に子を削除
        for old_q in list(quiz.questions):
            db.delete(old_q)
        db.flush()

    # 設問と選択肢の再構築
    for q_idx, q_in in enumerate(data.questions):
        question = models.QuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text.strip(),
            question_type=q_in.question_type,
            explanation=q_in.explanation,
            sort_order=q_idx + 1,
        )
        db.add(question)
        db.flush()

        for c_idx, c_in in enumerate(q_in.choices):
            choice = models.QuizChoice(
                question_id=question.id,
                choice_text=c_in.choice_text.strip(),
                is_correct=c_in.is_correct,
                sort_order=c_idx + 1,
            )
            db.add(choice)

    db.commit()
    return get_cms_quiz(db, course_id, user)


def delete_cms_quiz(db: Session, course_id: int, user: models.User) -> bool:
    """コース修了テストを削除（既完了単元・修了済コースは巻き戻さない）"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    quiz = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course_id).first()
    if quiz:
        db.delete(quiz)
        db.commit()
    return True


def _serialize_lesson_quiz_admin(quiz: models.LessonQuiz) -> schemas.LessonQuizAdminUpsert:
    questions = []
    for q in sorted(quiz.questions, key=lambda x: x.sort_order):
        choices = [
            schemas.QuizChoiceAdmin(
                id=ch.id,
                choice_text=ch.choice_text,
                is_correct=ch.is_correct,
                sort_order=ch.sort_order,
            )
            for ch in sorted(q.choices, key=lambda x: x.sort_order)
        ]
        questions.append(
            schemas.QuizQuestionAdmin(
                id=q.id,
                question_text=q.question_text,
                question_type=q.question_type or "single",
                explanation=q.explanation,
                sort_order=q.sort_order,
                choices=choices,
            )
        )
    return schemas.LessonQuizAdminUpsert(
        title=quiz.title,
        passing_percentage=quiz.passing_percentage,
        is_required=bool(quiz.is_required),
        questions=questions,
    )


def get_cms_lesson_quiz(db: Session, lesson_id: int, user: models.User) -> Optional[schemas.LessonQuizAdminUpsert]:
    """管理・編集用の単元確認テスト（正解フラグ付き）を取得"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    quiz = (
        db.query(models.LessonQuiz)
        .filter(models.LessonQuiz.lesson_id == lesson_id)
        .options(
            selectinload(models.LessonQuiz.questions).selectinload(models.LessonQuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        return None
    return _serialize_lesson_quiz_admin(quiz)


def upsert_cms_lesson_quiz(
    db: Session,
    lesson_id: int,
    user: models.User,
    data: schemas.LessonQuizAdminUpsert,
) -> schemas.LessonQuizAdminUpsert:
    """単元確認テストを作成・更新（既存 lesson_quiz.id を維持し過去の受験履歴を保持）"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    clean_title = validate_quiz_payload(data.title, data.passing_percentage, data.questions)

    quiz = db.query(models.LessonQuiz).filter(models.LessonQuiz.lesson_id == lesson_id).first()
    if not quiz:
        quiz = models.LessonQuiz(
            lesson_id=lesson_id,
            title=clean_title,
            passing_percentage=data.passing_percentage,
            is_required=bool(data.is_required),
        )
        db.add(quiz)
        db.flush()
    else:
        quiz.title = clean_title
        quiz.passing_percentage = data.passing_percentage
        quiz.is_required = bool(data.is_required)
        # 親 lesson_quiz.id を維持して過去履歴を残しつつ、ORMカスケードで設問・選択肢を差し替え
        for old_q in list(quiz.questions):
            db.delete(old_q)
        db.flush()

    for q_idx, q_in in enumerate(data.questions):
        question = models.LessonQuizQuestion(
            quiz_id=quiz.id,
            question_text=q_in.question_text.strip(),
            question_type=q_in.question_type,
            explanation=q_in.explanation,
            sort_order=q_idx + 1,
        )
        db.add(question)
        db.flush()

        for c_idx, c_in in enumerate(q_in.choices):
            choice = models.LessonQuizChoice(
                question_id=question.id,
                choice_text=c_in.choice_text.strip(),
                is_correct=c_in.is_correct,
                sort_order=c_idx + 1,
            )
            db.add(choice)

    db.commit()
    return get_cms_lesson_quiz(db, lesson_id, user)


def delete_cms_lesson_quiz(db: Session, lesson_id: int, user: models.User) -> bool:
    """単元確認テストを削除（既完了単元・修了済コースは巻き戻さない）"""
    lesson = db.query(models.Lesson).filter(models.Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="指定された単元が見つかりません。")

    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    check_cms_permission(user, course)

    quiz = db.query(models.LessonQuiz).filter(models.LessonQuiz.lesson_id == lesson_id).first()
    if quiz:
        db.delete(quiz)
        db.commit()
    return True


def upsert_cms_badge(db: Session, course_id: int, user: models.User, data: schemas.BadgeAdminUpsert) -> models.Badge:
    """認定バッジの設定・更新"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    badge = db.query(models.Badge).filter(models.Badge.id == course.id).first() or (
        db.query(models.Badge).filter(models.Badge.course_id == course_id).first()
    )

    if not badge:
        badge = models.Badge(
            course_id=course_id,
            name=data.name,
            badge_tier=data.badge_tier,
            icon_type=data.icon_type,
            description=data.description,
        )
        db.add(badge)
    else:
        badge.name = data.name
        badge.badge_tier = data.badge_tier
        badge.icon_type = data.icon_type
        badge.description = data.description

    db.commit()
    db.refresh(badge)
    return badge


def delete_cms_badge(db: Session, course_id: int, user: models.User) -> bool:
    """コースのバッジ設定を解除"""
    course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="指定されたコースが見つかりません。")

    check_cms_permission(user, course)

    badge = db.query(models.Badge).filter(models.Badge.course_id == course_id).first()
    if badge:
        db.delete(badge)
        db.commit()
    return True


def get_cms_tracks(db: Session, viewer: models.User) -> List[schemas.LearningTrackResponse]:
    check_cms_permission(viewer)
    tracks = db.query(models.LearningTrack).order_by(models.LearningTrack.sort_order.asc()).all()
    return [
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
        for t in tracks
    ]


def create_cms_course_with_audit(
    db: Session, viewer: models.User, data: schemas.CourseCreate
) -> schemas.CourseAdminDetail:
    course = create_cms_course(db, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Created course '{course.title}' by {viewer.name}",
    )
    return get_cms_course_detail(db, course.id, viewer)


def update_cms_course_with_audit(
    db: Session, course_id: int, viewer: models.User, data: schemas.CourseUpdate
) -> schemas.CourseAdminDetail:
    course = update_cms_course(db, course_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Updated course '{course.title}'",
    )
    return get_cms_course_detail(db, course.id, viewer)


def toggle_cms_course_publish_with_audit(db: Session, course_id: int, viewer: models.User) -> dict:
    course = toggle_cms_course_publish(db, course_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_TOGGLE_PUBLISH",
        target_entity="course",
        target_id=course.id,
        details=f"Set is_published={course.is_published} for course '{course.title}'",
    )
    return {"message": "公開ステータスを更新しました", "is_published": course.is_published}


def archive_cms_course_with_audit(db: Session, course_id: int, viewer: models.User) -> dict:
    course = archive_cms_course(db, course_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_ARCHIVE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Archived course '{course.title}'",
    )
    return {"message": "コースをアーカイブ（非公開化）しました"}


def unarchive_cms_course_with_audit(db: Session, course_id: int, viewer: models.User) -> dict:
    course = unarchive_cms_course(db, course_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UNARCHIVE_COURSE",
        target_entity="course",
        target_id=course.id,
        details=f"Unarchived course '{course.title}'",
    )
    return {"message": "コースのアーカイブを解除しました（下書きとして復元）", "is_archived": False, "is_published": False}


def _build_cms_lesson_detail_response(db: Session, lesson: models.Lesson) -> schemas.LessonDetailResponse:
    q_sum = build_lesson_quiz_summary_map(db, [lesson], user_id=None).get(lesson.id, {})
    return schemas.LessonDetailResponse(
        id=lesson.id,
        course_id=lesson.course_id,
        title=lesson.title,
        sort_order=lesson.sort_order,
        content_type=lesson.content_type,
        content_body=lesson.content_body,
        media_url=lesson.media_url,
        is_completed=False,
        linked_skill_item_id=lesson.linked_skill_item_id,
        has_quiz=q_sum.get("has_quiz", False),
        quiz_is_required=q_sum.get("quiz_is_required", False),
        quiz_passed=False,
        quiz_best_score=None,
        quiz_attempts_count=0,
        quiz_question_count=q_sum.get("quiz_question_count", 0),
        quiz_passing_percentage=q_sum.get("quiz_passing_percentage"),
        quiz_title=q_sum.get("quiz_title"),
    )


def create_cms_lesson_with_audit(
    db: Session, course_id: int, viewer: models.User, data: schemas.LessonCreate
) -> schemas.LessonDetailResponse:
    lesson = create_cms_lesson(db, course_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_CREATE_LESSON",
        target_entity="lesson",
        target_id=lesson.id,
        details=f"Created lesson '{lesson.title}' in course {course_id}",
    )
    return _build_cms_lesson_detail_response(db, lesson)


def update_cms_lesson_with_audit(
    db: Session, lesson_id: int, viewer: models.User, data: schemas.LessonUpdate
) -> schemas.LessonDetailResponse:
    lesson = update_cms_lesson(db, lesson_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPDATE_LESSON",
        target_entity="lesson",
        target_id=lesson.id,
        details=f"Updated lesson '{lesson.title}'",
    )
    return _build_cms_lesson_detail_response(db, lesson)


def delete_cms_lesson_with_audit(db: Session, lesson_id: int, viewer: models.User) -> dict:
    delete_cms_lesson(db, lesson_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_LESSON",
        target_entity="lesson",
        target_id=lesson_id,
        details=f"Deleted lesson {lesson_id}",
    )
    return {"message": "単元を削除しました"}


def upsert_cms_quiz_with_audit(
    db: Session, course_id: int, viewer: models.User, data: schemas.QuizAdminUpsert
) -> Optional[schemas.QuizAdminUpsert]:
    quiz = upsert_cms_quiz(db, course_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_QUIZ",
        target_entity="course_quiz",
        target_id=course_id,
        details=f"Upserted quiz with {len(data.questions)} questions for course {course_id}",
    )
    return quiz


def delete_cms_quiz_with_audit(db: Session, course_id: int, viewer: models.User) -> dict:
    delete_cms_quiz(db, course_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_QUIZ",
        target_entity="course_quiz",
        target_id=course_id,
        details=f"Deleted course quiz for course {course_id}",
    )
    return {"message": "修了テストを削除しました"}


def upsert_cms_lesson_quiz_with_audit(
    db: Session, lesson_id: int, viewer: models.User, data: schemas.LessonQuizAdminUpsert
) -> schemas.LessonQuizAdminUpsert:
    quiz = upsert_cms_lesson_quiz(db, lesson_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_LESSON_QUIZ",
        target_entity="lesson_quiz",
        target_id=lesson_id,
        details=f"Upserted lesson quiz with {len(data.questions)} questions (is_required={data.is_required}) for lesson {lesson_id}",
    )
    return quiz


def delete_cms_lesson_quiz_with_audit(db: Session, lesson_id: int, viewer: models.User) -> dict:
    delete_cms_lesson_quiz(db, lesson_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_LESSON_QUIZ",
        target_entity="lesson_quiz",
        target_id=lesson_id,
        details=f"Deleted lesson quiz for lesson {lesson_id}",
    )
    return {"message": "単元確認テストを削除しました"}


def upsert_cms_badge_with_audit(
    db: Session, course_id: int, viewer: models.User, data: schemas.BadgeAdminUpsert
) -> schemas.BadgeResponse:
    badge = upsert_cms_badge(db, course_id, viewer, data)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_UPSERT_BADGE",
        target_entity="badge",
        target_id=badge.id,
        details=f"Configured badge '{badge.name}' ({badge.badge_tier}) for course {course_id}",
    )
    return schemas.BadgeResponse.model_validate(badge)


def delete_cms_badge_with_audit(db: Session, course_id: int, viewer: models.User) -> dict:
    delete_cms_badge(db, course_id, viewer)
    record_audit_log(
        db,
        operator_id=viewer.id,
        action="CMS_DELETE_BADGE",
        target_entity="badge",
        target_id=course_id,
        details=f"Removed badge for course {course_id}",
    )
    return {"message": "バッジ設定を解除しました"}
