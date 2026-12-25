"""クイズ（修了テスト・単元確認テスト）共通バリデーション・採点・サマリ集計ヘルパー"""

from typing import Any, Dict, List, Optional, Sequence, Tuple
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app import models, schemas


def validate_quiz_payload(
    title: str,
    passing_percentage: int,
    questions: Sequence[Any],
) -> str:
    """CMS / MCP 共通クイズ保存時バリデーション。正規化済みタイトルを返す。"""
    clean_title = (title or "").strip()
    if not clean_title:
        raise HTTPException(status_code=400, detail="テストタイトルを入力してください。")

    if passing_percentage is None or passing_percentage < 1 or passing_percentage > 100:
        raise HTTPException(status_code=400, detail="合格基準（passing_percentage）は1〜100の範囲で指定してください。")

    if not questions:
        raise HTTPException(status_code=400, detail="クイズには1問以上の設問を指定してください。")

    for idx, q in enumerate(questions, start=1):
        q_text = (getattr(q, "question_text", "") or "").strip()
        if not q_text:
            raise HTTPException(status_code=400, detail=f"設問{idx}の設問文を入力してください。")

        q_type = getattr(q, "question_type", "single") or "single"
        if q_type not in ("single", "multiple"):
            raise HTTPException(status_code=400, detail=f"設問{idx}の形式（question_type）は single または multiple を指定してください。")

        choices = getattr(q, "choices", None) or []
        if len(choices) < 2:
            raise HTTPException(status_code=400, detail=f"設問{idx}には2つ以上の選択肢を指定してください。")

        correct_count = 0
        for c_idx, ch in enumerate(choices, start=1):
            c_text = (getattr(ch, "choice_text", "") or "").strip()
            if not c_text:
                raise HTTPException(status_code=400, detail=f"設問{idx}の選択肢{c_idx}のテキストを入力してください。")
            if getattr(ch, "is_correct", False):
                correct_count += 1

        if q_type == "single" and correct_count != 1:
            raise HTTPException(status_code=400, detail=f"設問{idx}（単一選択）には正解選択肢をちょうど1つ指定してください。")
        if q_type == "multiple" and correct_count < 1:
            raise HTTPException(status_code=400, detail=f"設問{idx}（複数選択）には1つ以上の正解選択肢を指定してください。")

    return clean_title


def evaluate_quiz_submission(
    questions: Sequence[Any],
    answers: Sequence[Any],
) -> Tuple[int, List[schemas.QuizEvaluationItem]]:
    """単元確認テスト・コース修了テスト共通の完全一致採点ヘルパー。"""
    answers_dict: Dict[int, List[int]] = {}
    for a in answers:
        raw_ids = getattr(a, "choice_ids", None)
        if raw_ids is not None:
            normalized = list(dict.fromkeys(raw_ids))
        elif getattr(a, "choice_id", None) is not None:
            normalized = [a.choice_id]
        else:
            normalized = []
        answers_dict[a.question_id] = normalized

    correct_count = 0
    total_questions = len(questions)
    evaluations: List[schemas.QuizEvaluationItem] = []

    for q in questions:
        q_type = getattr(q, "question_type", None) or "single"
        user_choice_ids = answers_dict.get(q.id, [])
        correct_choice_ids = [c.id for c in q.choices if c.is_correct]
        correct_set = set(correct_choice_ids)
        is_correct = bool(correct_set) and (set(user_choice_ids) == correct_set)

        if is_correct:
            correct_count += 1

        evaluations.append(
            schemas.QuizEvaluationItem(
                question_id=q.id,
                question_text=q.question_text,
                question_type=q_type,
                user_choice_id=user_choice_ids[0] if user_choice_ids else -1,
                correct_choice_id=correct_choice_ids[0] if correct_choice_ids else -1,
                user_choice_ids=user_choice_ids,
                correct_choice_ids=correct_choice_ids,
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    score_pct = int((correct_count / total_questions * 100)) if total_questions > 0 else 0
    return score_pct, evaluations


def build_lesson_quiz_summary_map(
    db: Session,
    lessons: Sequence[models.Lesson],
    user_id: Optional[int] = None,
) -> Dict[int, Dict[str, Any]]:
    """単元一覧の確認テストメタ情報およびユーザー受験履歴を一括集計（N+1回避）。"""
    quiz_by_lesson_id: Dict[int, models.LessonQuiz] = {}
    quiz_ids: List[int] = []
    for l in lessons:
        q = getattr(l, "quiz", None)
        if q is not None:
            quiz_by_lesson_id[l.id] = q
            quiz_ids.append(q.id)

    attempts_stats: Dict[int, Dict[str, Any]] = {}
    if user_id and quiz_ids:
        attempts = (
            db.query(models.UserLessonQuizAttempt)
            .filter(
                models.UserLessonQuizAttempt.user_id == user_id,
                models.UserLessonQuizAttempt.quiz_id.in_(quiz_ids),
            )
            .all()
        )
        for att in attempts:
            st = attempts_stats.get(att.quiz_id)
            if st is None:
                attempts_stats[att.quiz_id] = {
                    "passed": bool(att.is_passed),
                    "best_score": att.score_percentage,
                    "attempts_count": 1,
                }
            else:
                st["attempts_count"] += 1
                if att.is_passed:
                    st["passed"] = True
                if att.score_percentage > st["best_score"]:
                    st["best_score"] = att.score_percentage

    result: Dict[int, Dict[str, Any]] = {}
    for l in lessons:
        q = quiz_by_lesson_id.get(l.id)
        if q is None:
            result[l.id] = {
                "has_quiz": False,
                "quiz_is_required": False,
                "quiz_passed": False,
                "quiz_best_score": None,
                "quiz_attempts_count": 0,
                "quiz_question_count": 0,
                "quiz_passing_percentage": None,
                "quiz_title": None,
            }
        else:
            st = attempts_stats.get(q.id)
            result[l.id] = {
                "has_quiz": True,
                "quiz_is_required": bool(q.is_required),
                "quiz_passed": bool(st["passed"]) if st else False,
                "quiz_best_score": st["best_score"] if st else None,
                "quiz_attempts_count": st["attempts_count"] if st else 0,
                "quiz_question_count": len(q.questions),
                "quiz_passing_percentage": q.passing_percentage,
                "quiz_title": q.title,
            }
    return result
