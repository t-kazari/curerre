from datetime import datetime
from typing import Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.core.time import utc_now
from app.services.shared.badges import award_badge
from app.services.shared.quiz import (
    build_lesson_quiz_summary_map,
    evaluate_quiz_submission,
)
from app.services.skills import apply_skill_linkage



def get_learning_tracks(
    db: Session,
    user_id: Optional[int] = None,
    skill_id: Optional[int] = None,
) -> List[schemas.LearningTrackResponse]:
    tracks = (
        db.query(models.LearningTrack)
        .filter(models.LearningTrack.is_published == True)
        .order_by(models.LearningTrack.sort_order.asc())
        .options(
            joinedload(models.LearningTrack.target_job_type),
            selectinload(models.LearningTrack.track_courses).joinedload(models.LearningTrackCourse.course).options(
                joinedload(models.Course.skill),
                joinedload(models.Course.badge),
                joinedload(models.Course.quiz),
                selectinload(models.Course.lessons)
                .joinedload(models.Lesson.quiz)
                .selectinload(models.LessonQuiz.questions),
            )
        )
        .all()
    )

    # トラックに所属していない独立コース（単体・トピック別コース）の収集も先に取得し、一括集計する
    assigned_course_ids = {
        tc.course_id for tc in db.query(models.LearningTrackCourse.course_id).all()
    }
    unassigned_query = db.query(models.Course).filter(
        models.Course.is_published == True,
        models.Course.is_archived == False,
    )
    if skill_id is not None:
        unassigned_query = unassigned_query.filter(models.Course.skill_id == skill_id)
    if assigned_course_ids:
        unassigned_query = unassigned_query.filter(models.Course.id.notin_(assigned_course_ids))

    unassigned_courses = (
        unassigned_query.options(
            joinedload(models.Course.skill),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons)
            .joinedload(models.Lesson.quiz)
            .selectinload(models.LessonQuiz.questions),
        )
        .order_by(models.Course.sort_order.asc(), models.Course.id.desc())
        .all()
    )

    all_lessons_for_summary: List[models.Lesson] = []
    for t in tracks:
        for tc in t.track_courses:
            if tc.course and tc.course.is_published and not tc.course.is_archived:
                if skill_id is None or tc.course.skill_id == skill_id:
                    all_lessons_for_summary.extend(tc.course.lessons)
    for c in unassigned_courses:
        all_lessons_for_summary.extend(c.lessons)
    quiz_summary_map = build_lesson_quiz_summary_map(db, all_lessons_for_summary, user_id=user_id)

    # ユーザーの単元進捗セット
    user_completed_lessons = set()
    user_course_statuses = {}
    if user_id:
        completed_records = (
            db.query(models.UserLessonProgress.lesson_id)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.is_completed == True)
            .all()
        )
        user_completed_lessons = {r[0] for r in completed_records}

        course_prog_records = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id)
            .all()
        )
        user_course_statuses = {cp.course_id: cp.status for cp in course_prog_records}

    result = []
    for t in tracks:
        course_responses = []
        track_completed_courses = 0

        for tc in t.track_courses:
            c = tc.course
            if not c or not c.is_published or c.is_archived:
                continue
            if skill_id is not None and c.skill_id != skill_id:
                continue

            lesson_summaries = []
            comp_count = 0
            for l in c.lessons:
                is_comp = l.id in user_completed_lessons
                if is_comp:
                    comp_count += 1
                q_sum = quiz_summary_map.get(l.id, {})
                lesson_summaries.append(
                    schemas.LessonSummaryResponse(
                        id=l.id,
                        course_id=l.course_id,
                        title=l.title,
                        sort_order=l.sort_order,
                        content_type=l.content_type,
                        is_completed=is_comp,
                        has_quiz=q_sum.get("has_quiz", False),
                        quiz_is_required=q_sum.get("quiz_is_required", False),
                        quiz_passed=q_sum.get("quiz_passed", False),
                        quiz_best_score=q_sum.get("quiz_best_score"),
                        quiz_attempts_count=q_sum.get("quiz_attempts_count", 0),
                        quiz_question_count=q_sum.get("quiz_question_count", 0),
                        quiz_passing_percentage=q_sum.get("quiz_passing_percentage"),
                    )
                )

            total_lessons = len(c.lessons)
            status = user_course_statuses.get(c.id, "not_started")
            if status == "completed":
                track_completed_courses += 1
            elif comp_count > 0:
                status = "in_progress"

            progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
            if status == "completed":
                progress_pct = 100

            course_responses.append(
                schemas.CourseDetailResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    sort_order=tc.sort_order,
                    lessons=lesson_summaries,
                    has_quiz=c.quiz is not None,
                    passing_percentage=c.quiz.passing_percentage if c.quiz else None,
                    badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
                    user_status=status,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                )
            )

        total_courses = len(course_responses)
        if skill_id is not None and total_courses == 0:
            continue
        track_progress_pct = int((track_completed_courses / total_courses * 100)) if total_courses > 0 else 0

        result.append(
            schemas.LearningTrackResponse(
                id=t.id,
                title=t.title,
                description=t.description,
                icon_name=t.icon_name or "code",
                target_job_type_id=t.target_job_type_id,
                target_job_type_name=t.target_job_type.name if t.target_job_type else None,
                sort_order=t.sort_order,
                courses=course_responses,
                total_courses_count=total_courses,
                completed_courses_count=track_completed_courses,
                progress_percentage=track_progress_pct,
            )
        )

    if unassigned_courses:
        unassigned_course_responses = []
        unassigned_completed_count = 0
        for c in unassigned_courses:
            lesson_summaries = []
            comp_count = 0
            for l in c.lessons:
                is_comp = l.id in user_completed_lessons
                if is_comp:
                    comp_count += 1
                q_sum = quiz_summary_map.get(l.id, {})
                lesson_summaries.append(
                    schemas.LessonSummaryResponse(
                        id=l.id,
                        course_id=l.course_id,
                        title=l.title,
                        sort_order=l.sort_order,
                        content_type=l.content_type,
                        is_completed=is_comp,
                        has_quiz=q_sum.get("has_quiz", False),
                        quiz_is_required=q_sum.get("quiz_is_required", False),
                        quiz_passed=q_sum.get("quiz_passed", False),
                        quiz_best_score=q_sum.get("quiz_best_score"),
                        quiz_attempts_count=q_sum.get("quiz_attempts_count", 0),
                        quiz_question_count=q_sum.get("quiz_question_count", 0),
                        quiz_passing_percentage=q_sum.get("quiz_passing_percentage"),
                    )
                )
            total_lessons = len(c.lessons)
            status = user_course_statuses.get(c.id, "not_started")
            if status == "completed":
                unassigned_completed_count += 1
            elif comp_count > 0:
                status = "in_progress"

            progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
            if status == "completed":
                progress_pct = 100

            unassigned_course_responses.append(
                schemas.CourseDetailResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    skill_id=c.skill_id,
                    skill_name=c.skill.name if c.skill else None,
                    difficulty_level=c.difficulty_level,
                    estimated_minutes=c.estimated_minutes,
                    sort_order=c.sort_order,
                    lessons=lesson_summaries,
                    has_quiz=c.quiz is not None,
                    passing_percentage=c.quiz.passing_percentage if c.quiz else None,
                    badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
                    user_status=status,
                    completed_lessons_count=comp_count,
                    total_lessons_count=total_lessons,
                    progress_percentage=progress_pct,
                )
            )

        total_unassigned = len(unassigned_course_responses)
        unassigned_pct = int((unassigned_completed_count / total_unassigned * 100)) if total_unassigned > 0 else 0

        result.append(
            schemas.LearningTrackResponse(
                id=9999,
                title="単体・トピック別スキルアップコース",
                description="特定の職種トラックに限定されない、汎用的なスキルアップや新着の個別コースです。",
                icon_name="sparkles",
                target_job_type_id=None,
                target_job_type_name="全職種共通",
                sort_order=999,
                courses=unassigned_course_responses,
                total_courses_count=total_unassigned,
                completed_courses_count=unassigned_completed_count,
                progress_percentage=unassigned_pct,
            )
        )

    return result


def get_course_detail(db: Session, course_id: int, user_id: Optional[int] = None) -> Optional[schemas.CourseDetailResponse]:
    c = (
        db.query(models.Course)
        .filter(models.Course.id == course_id)
        .options(
            joinedload(models.Course.skill),
            joinedload(models.Course.badge),
            joinedload(models.Course.quiz),
            selectinload(models.Course.lessons)
            .joinedload(models.Lesson.quiz)
            .selectinload(models.LessonQuiz.questions),
        )
        .first()
    )
    if not c:
        return None

    quiz_summary_map = build_lesson_quiz_summary_map(db, c.lessons, user_id=user_id)

    user_completed_lessons = set()
    user_status = "not_started"
    if user_id:
        completed_records = (
            db.query(models.UserLessonProgress.lesson_id)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.is_completed == True)
            .all()
        )
        user_completed_lessons = {r[0] for r in completed_records}

        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == course_id)
            .first()
        )
        if course_prog:
            user_status = course_prog.status

    lesson_summaries = []
    comp_count = 0
    for l in c.lessons:
        is_comp = l.id in user_completed_lessons
        if is_comp:
            comp_count += 1
        q_sum = quiz_summary_map.get(l.id, {})
        lesson_summaries.append(
            schemas.LessonSummaryResponse(
                id=l.id,
                course_id=l.course_id,
                title=l.title,
                sort_order=l.sort_order,
                content_type=l.content_type,
                is_completed=is_comp,
                has_quiz=q_sum.get("has_quiz", False),
                quiz_is_required=q_sum.get("quiz_is_required", False),
                quiz_passed=q_sum.get("quiz_passed", False),
                quiz_best_score=q_sum.get("quiz_best_score"),
                quiz_attempts_count=q_sum.get("quiz_attempts_count", 0),
                quiz_question_count=q_sum.get("quiz_question_count", 0),
                quiz_passing_percentage=q_sum.get("quiz_passing_percentage"),
            )
        )

    total_lessons = len(c.lessons)
    if user_status != "completed" and comp_count > 0:
        user_status = "in_progress"

    progress_pct = int((comp_count / total_lessons * 100)) if total_lessons > 0 else 0
    if user_status == "completed":
        progress_pct = 100

    return schemas.CourseDetailResponse(
        id=c.id,
        title=c.title,
        description=c.description,
        skill_id=c.skill_id,
        skill_name=c.skill.name if c.skill else None,
        difficulty_level=c.difficulty_level,
        estimated_minutes=c.estimated_minutes,
        sort_order=c.sort_order,
        lessons=lesson_summaries,
        has_quiz=c.quiz is not None,
        passing_percentage=c.quiz.passing_percentage if c.quiz else None,
        badge=schemas.BadgeResponse.model_validate(c.badge) if c.badge else None,
        user_status=user_status,
        completed_lessons_count=comp_count,
        total_lessons_count=total_lessons,
        progress_percentage=progress_pct,
    )


def get_lesson_detail(db: Session, lesson_id: int, user_id: Optional[int] = None) -> Optional[schemas.LessonDetailResponse]:
    l = (
        db.query(models.Lesson)
        .filter(models.Lesson.id == lesson_id)
        .options(
            joinedload(models.Lesson.quiz).selectinload(models.LessonQuiz.questions)
        )
        .first()
    )
    if not l:
        return None

    is_completed = False
    if user_id:
        p = (
            db.query(models.UserLessonProgress)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson_id)
            .first()
        )
        if p and p.is_completed:
            is_completed = True

    q_sum = build_lesson_quiz_summary_map(db, [l], user_id=user_id).get(l.id, {})

    return schemas.LessonDetailResponse(
        id=l.id,
        course_id=l.course_id,
        title=l.title,
        sort_order=l.sort_order,
        content_type=l.content_type,
        content_body=l.content_body,
        media_url=l.media_url,
        is_completed=is_completed,
        linked_skill_item_id=l.linked_skill_item_id,
        has_quiz=q_sum.get("has_quiz", False),
        quiz_is_required=q_sum.get("quiz_is_required", False),
        quiz_passed=q_sum.get("quiz_passed", False),
        quiz_best_score=q_sum.get("quiz_best_score"),
        quiz_attempts_count=q_sum.get("quiz_attempts_count", 0),
        quiz_question_count=q_sum.get("quiz_question_count", 0),
        quiz_passing_percentage=q_sum.get("quiz_passing_percentage"),
        quiz_title=q_sum.get("quiz_title"),
    )


def _mark_lesson_completed_and_check_course(
    db: Session,
    user_id: int,
    lesson: models.Lesson,
) -> tuple[bool, Optional[schemas.BadgeResponse], List[schemas.SkillLevelChangeReport]]:
    """単元を完了状態にし、スキル連動および修了テストなしコースの自動修了・バッジ付与を行う共通処理。"""
    prog = (
        db.query(models.UserLessonProgress)
        .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson.id)
        .first()
    )
    if not prog:
        prog = models.UserLessonProgress(
            user_id=user_id,
            lesson_id=lesson.id,
            is_completed=True,
            completed_at=utc_now(),
        )
        db.add(prog)
    elif not prog.is_completed:
        prog.is_completed = True
        prog.completed_at = utc_now()
    db.flush()

    # コース受講ステータスを in_progress に
    course_prog = (
        db.query(models.UserCourseProgress)
        .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == lesson.course_id)
        .first()
    )
    if not course_prog:
        course_prog = models.UserCourseProgress(
            user_id=user_id,
            course_id=lesson.course_id,
            status="in_progress",
        )
        db.add(course_prog)
        db.flush()

    # スキル自動連動（単元に紐づくスキル項目）
    skill_updates: List[schemas.SkillLevelChangeReport] = []
    if lesson.linked_skill_item_id:
        update_report = apply_skill_linkage(db, user_id, lesson.linked_skill_item_id)
        if update_report:
            skill_updates.append(update_report)

    # コース内の全単元が完了しているか確認
    all_lessons = db.query(models.Lesson).filter(models.Lesson.course_id == lesson.course_id).all()
    completed_lessons = (
        db.query(models.UserLessonProgress)
        .filter(
            models.UserLessonProgress.user_id == user_id,
            models.UserLessonProgress.lesson_id.in_([ls.id for ls in all_lessons]),
            models.UserLessonProgress.is_completed == True,
        )
        .count()
    )

    course_completed = course_prog.status == "completed"
    badge_earned = None

    # もしクイズが無いコースで、全単元完了した場合は即コース修了
    course = db.query(models.Course).filter(models.Course.id == lesson.course_id).first()
    if course and not course.quiz and completed_lessons >= len(all_lessons):
        course_completed = True
        if course_prog.status != "completed":
            course_prog.status = "completed"
            course_prog.completed_at = utc_now()

        # コース紐づけのスキル項目もあれば連動
        if course.linked_skill_item_id:
            c_report = apply_skill_linkage(db, user_id, course.linked_skill_item_id)
            if c_report:
                skill_updates.append(c_report)

        # バッジ付与
        if course.badge:
            badge_earned = award_badge(db, user_id, course.badge.id)

    return course_completed, badge_earned, skill_updates


def complete_lesson(db: Session, user_id: int, lesson_id: int) -> schemas.LessonCompleteResponse:
    l = (
        db.query(models.Lesson)
        .filter(models.Lesson.id == lesson_id)
        .options(joinedload(models.Lesson.quiz))
        .first()
    )
    if not l:
        raise ValueError("単元が見つかりません")

    # 必須確認テストが設定されており、単元が未完了かつ未合格なら 409 Conflict
    prog = (
        db.query(models.UserLessonProgress)
        .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson_id)
        .first()
    )
    already_completed = bool(prog and prog.is_completed)
    if l.quiz and l.quiz.is_required and not already_completed:
        has_passed = (
            db.query(models.UserLessonQuizAttempt.id)
            .filter(
                models.UserLessonQuizAttempt.user_id == user_id,
                models.UserLessonQuizAttempt.quiz_id == l.quiz.id,
                models.UserLessonQuizAttempt.is_passed == True,
            )
            .first()
            is not None
        )
        if not has_passed:
            raise HTTPException(
                status_code=409,
                detail="この単元を完了するには、必須の確認テストに合格してください。",
            )

    course_completed, badge_earned, skill_updates = _mark_lesson_completed_and_check_course(
        db, user_id, l
    )
    db.commit()

    return schemas.LessonCompleteResponse(
        lesson_id=lesson_id,
        is_completed=True,
        course_completed=course_completed,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )


def get_lesson_quiz(db: Session, lesson_id: int) -> Optional[schemas.LessonQuizResponse]:
    q = (
        db.query(models.LessonQuiz)
        .filter(models.LessonQuiz.lesson_id == lesson_id)
        .options(
            selectinload(models.LessonQuiz.questions).selectinload(models.LessonQuizQuestion.choices)
        )
        .first()
    )
    if not q:
        return None

    question_responses = []
    for q_item in q.questions:
        choice_responses = [
            schemas.QuizChoiceResponse(
                id=c.id,
                question_id=c.question_id,
                choice_text=c.choice_text,
                sort_order=c.sort_order,
            )
            for c in q_item.choices
        ]
        question_responses.append(
            schemas.QuizQuestionResponse(
                id=q_item.id,
                quiz_id=q_item.quiz_id,
                question_text=q_item.question_text,
                question_type=q_item.question_type or "single",
                sort_order=q_item.sort_order,
                choices=choice_responses,
            )
        )

    return schemas.LessonQuizResponse(
        id=q.id,
        lesson_id=q.lesson_id,
        title=q.title,
        passing_percentage=q.passing_percentage,
        is_required=bool(q.is_required),
        questions=question_responses,
    )


def submit_lesson_quiz(
    db: Session,
    user_id: int,
    lesson_id: int,
    submission: schemas.QuizSubmissionRequest,
) -> schemas.LessonQuizSubmissionResponse:
    lesson = (
        db.query(models.Lesson)
        .filter(models.Lesson.id == lesson_id)
        .options(
            joinedload(models.Lesson.quiz)
            .selectinload(models.LessonQuiz.questions)
            .selectinload(models.LessonQuizQuestion.choices)
        )
        .first()
    )
    if not lesson or not lesson.quiz:
        raise ValueError("この単元には確認テストが存在しません")

    quiz = lesson.quiz
    score_pct, evaluations = evaluate_quiz_submission(quiz.questions, submission.answers)
    is_passed = score_pct >= quiz.passing_percentage

    # 受験ログ保存
    attempt = models.UserLessonQuizAttempt(
        user_id=user_id,
        quiz_id=quiz.id,
        score_percentage=score_pct,
        is_passed=is_passed,
        attempted_at=utc_now(),
    )
    db.add(attempt)
    db.flush()

    badge_earned = None
    skill_updates: List[schemas.SkillLevelChangeReport] = []

    if is_passed:
        # 必須・任意に関わらず合格時は単元を自動完了
        lesson_completed = True
        course_completed, badge_earned, skill_updates = _mark_lesson_completed_and_check_course(
            db, user_id, lesson
        )
    else:
        prog = (
            db.query(models.UserLessonProgress)
            .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == lesson.id)
            .first()
        )
        lesson_completed = bool(prog and prog.is_completed)
        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == lesson.course_id)
            .first()
        )
        course_completed = bool(course_prog and course_prog.status == "completed")

    db.commit()

    return schemas.LessonQuizSubmissionResponse(
        quiz_id=quiz.id,
        lesson_id=lesson.id,
        course_id=lesson.course_id,
        score_percentage=score_pct,
        passing_percentage=quiz.passing_percentage,
        is_passed=is_passed,
        is_required=bool(quiz.is_required),
        lesson_completed=lesson_completed,
        course_completed=course_completed,
        evaluations=evaluations,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )


def get_course_quiz(db: Session, course_id: int) -> Optional[schemas.CourseQuizResponse]:
    q = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not q:
        return None

    question_responses = []
    for q_item in q.questions:
        choice_responses = []
        for c in q_item.choices:
            choice_responses.append(
                schemas.QuizChoiceResponse(
                    id=c.id,
                    question_id=c.question_id,
                    choice_text=c.choice_text,
                    sort_order=c.sort_order,
                )
            )
        question_responses.append(
            schemas.QuizQuestionResponse(
                id=q_item.id,
                quiz_id=q_item.quiz_id,
                question_text=q_item.question_text,
                question_type=q_item.question_type or "single",
                sort_order=q_item.sort_order,
                choices=choice_responses,
            )
        )

    return schemas.CourseQuizResponse(
        id=q.id,
        course_id=q.course_id,
        title=q.title,
        passing_percentage=q.passing_percentage,
        questions=question_responses,
    )


def submit_quiz(
    db: Session,
    user_id: int,
    course_id: int,
    submission: schemas.QuizSubmissionRequest,
) -> schemas.QuizSubmissionResponse:
    quiz = (
        db.query(models.CourseQuiz)
        .filter(models.CourseQuiz.course_id == course_id)
        .options(
            selectinload(models.CourseQuiz.questions).selectinload(models.QuizQuestion.choices)
        )
        .first()
    )
    if not quiz:
        raise ValueError("クイズが見つかりません")

    course = db.query(models.Course).filter(models.Course.id == course_id).first()

    # 単一/複数選択共通の完全一致採点
    score_pct, evaluations = evaluate_quiz_submission(quiz.questions, submission.answers)
    is_passed = score_pct >= quiz.passing_percentage

    # 受験ログ保存
    attempt = models.UserQuizAttempt(
        user_id=user_id,
        quiz_id=quiz.id,
        score_percentage=score_pct,
        is_passed=is_passed,
        attempted_at=utc_now(),
    )
    db.add(attempt)

    badge_earned = None
    skill_updates: List[schemas.SkillLevelChangeReport] = []

    # 合格時の処理
    if is_passed:
        # コース受講ステータスを completed に
        course_prog = (
            db.query(models.UserCourseProgress)
            .filter(models.UserCourseProgress.user_id == user_id, models.UserCourseProgress.course_id == course_id)
            .first()
        )
        if not course_prog:
            course_prog = models.UserCourseProgress(
                user_id=user_id,
                course_id=course_id,
                status="completed",
                completed_at=utc_now(),
            )
            db.add(course_prog)
        else:
            course_prog.status = "completed"
            course_prog.completed_at = utc_now()

        # コース配下の全単元を完了済みに更新（整合性担保）
        all_course_lessons = db.query(models.Lesson).filter(models.Lesson.course_id == course_id).all()
        for cl in all_course_lessons:
            lp = (
                db.query(models.UserLessonProgress)
                .filter(models.UserLessonProgress.user_id == user_id, models.UserLessonProgress.lesson_id == cl.id)
                .first()
            )
            if not lp:
                lp = models.UserLessonProgress(
                    user_id=user_id,
                    lesson_id=cl.id,
                    is_completed=True,
                    completed_at=utc_now(),
                )
                db.add(lp)
            elif not lp.is_completed:
                lp.is_completed = True
                lp.completed_at = utc_now()

            # 単元に紐づくスキル項目も未取得なら自動連動
            if cl.linked_skill_item_id:
                l_report = apply_skill_linkage(db, user_id, cl.linked_skill_item_id)
                if l_report:
                    skill_updates.append(l_report)

        # スキル自動連動（コースに紐づくスキル項目）
        if course and course.linked_skill_item_id:
            c_report = apply_skill_linkage(db, user_id, course.linked_skill_item_id)
            if c_report:
                skill_updates.append(c_report)

        # 認定バッジ自動付与
        if course and course.badge:
            badge_earned = award_badge(db, user_id, course.badge.id)

    db.commit()

    return schemas.QuizSubmissionResponse(
        quiz_id=quiz.id,
        course_id=course_id,
        score_percentage=score_pct,
        passing_percentage=quiz.passing_percentage,
        is_passed=is_passed,
        evaluations=evaluations,
        badge_earned=badge_earned,
        skill_updates=skill_updates,
    )
