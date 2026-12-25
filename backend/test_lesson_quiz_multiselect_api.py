"""Phase 1: 単元確認テスト＆複数選択クイズ API 網羅テスト"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import auth, models
from app.core.migrations import run_schema_migrations
from app.database import Base
from app.main import app, get_db

SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


client = TestClient(app)


def _h(user_id: int) -> dict:
    return {"Authorization": f"Bearer {auth.create_access_token(data={'sub': str(user_id)})}"}


@pytest.fixture(scope="function")
def ctx():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()

    cat = models.SkillCategory(name="Backend")
    db.add(cat)
    db.flush()
    skill = models.Skill(category_id=cat.id, name="FastAPI")
    db.add(skill)
    db.flush()
    item_lesson = models.SkillItem(skill_id=skill.id, title="単元スキル", point=3)
    item_course = models.SkillItem(skill_id=skill.id, title="コーススキル", point=5)
    db.add_all([item_lesson, item_course])

    creator1 = models.User(name="作成者1", email="c1@example.com", role="creator")
    creator2 = models.User(name="作成者2", email="c2@example.com", role="creator")
    learner = models.User(name="受講者", email="l1@example.com", role="general")
    manager = models.User(name="管理職", email="m1@example.com", role="manager")
    db.add_all([creator1, creator2, learner, manager])
    db.flush()

    track = models.LearningTrack(title="テストトラック", is_published=True, sort_order=1)
    db.add(track)
    db.flush()

    course = models.Course(
        title="単元確認テスト検証コース",
        skill_id=skill.id,
        is_published=True,
        author_id=creator1.id,
        linked_skill_item_id=item_course.id,
    )
    db.add(course)
    db.flush()
    db.add(models.LearningTrackCourse(track_id=track.id, course_id=course.id, sort_order=1))

    badge = models.Badge(
        course_id=course.id,
        name="FastAPI Quiz Master",
        badge_tier="gold",
        icon_type="award",
    )
    db.add(badge)

    l1 = models.Lesson(
        course_id=course.id,
        title="単元1: 必須テストあり",
        sort_order=1,
        content_type="markdown",
        content_body="# Lesson 1",
        linked_skill_item_id=item_lesson.id,
    )
    l2 = models.Lesson(
        course_id=course.id,
        title="単元2: 任意テストあり",
        sort_order=2,
        content_type="markdown",
        content_body="# Lesson 2",
    )
    db.add_all([l1, l2])
    db.commit()

    data = {
        "creator1_id": creator1.id,
        "creator2_id": creator2.id,
        "learner_id": learner.id,
        "manager_id": manager.id,
        "course_id": course.id,
        "l1_id": l1.id,
        "l2_id": l2.id,
        "badge_id": badge.id,
    }
    db.close()
    yield data
    app.dependency_overrides.pop(get_db, None)


def _sample_quiz_payload(is_required: bool = True, passing_percentage: int = 100):
    return {
        "title": "確認テスト",
        "passing_percentage": passing_percentage,
        "is_required": is_required,
        "questions": [
            {
                "question_text": "単一選択の設問",
                "question_type": "single",
                "explanation": "単一選択の解説",
                "sort_order": 1,
                "choices": [
                    {"choice_text": "正解A", "is_correct": True, "sort_order": 1},
                    {"choice_text": "不正解B", "is_correct": False, "sort_order": 2},
                ],
            },
            {
                "question_text": "複数選択の設問（すべて選択）",
                "question_type": "multiple",
                "explanation": "複数選択の解説",
                "sort_order": 2,
                "choices": [
                    {"choice_text": "正解1", "is_correct": True, "sort_order": 1},
                    {"choice_text": "正解2", "is_correct": True, "sort_order": 2},
                    {"choice_text": "不正解3", "is_correct": False, "sort_order": 3},
                ],
            },
        ],
    }


def _get_lesson_quiz_correct_map(lesson_id: int) -> dict:
    db = TestingSessionLocal()
    quiz = db.query(models.LessonQuiz).filter(models.LessonQuiz.lesson_id == lesson_id).first()
    res = {}
    for q in quiz.questions:
        res[q.id] = {
            "type": q.question_type,
            "correct": [c.id for c in q.choices if c.is_correct],
            "wrong": [c.id for c in q.choices if not c.is_correct],
        }
    db.close()
    return res


def test_lesson_quiz_crud_rbac_and_orphan_cleanup(ctx):
    c1_h = _h(ctx["creator1_id"])
    c2_h = _h(ctx["creator2_id"])
    gen_h = _h(ctx["learner_id"])
    l1_id = ctx["l1_id"]

    # 未認証 -> 401
    assert client.get(f"/api/cms/lessons/{l1_id}/quiz").status_code == 401
    assert client.get(f"/api/lessons/{l1_id}/quiz").status_code == 401

    # 一般社員 -> CMS 403
    assert client.get(f"/api/cms/lessons/{l1_id}/quiz", headers=gen_h).status_code == 403
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=_sample_quiz_payload(), headers=gen_h).status_code == 403
    assert client.delete(f"/api/cms/lessons/{l1_id}/quiz", headers=gen_h).status_code == 403

    # 別作成者 -> 403
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=_sample_quiz_payload(), headers=c2_h).status_code == 403

    # 作成前は None / 受講側404
    res_empty = client.get(f"/api/cms/lessons/{l1_id}/quiz", headers=c1_h)
    assert res_empty.status_code == 200 and res_empty.json() is None
    assert client.get(f"/api/lessons/{l1_id}/quiz", headers=gen_h).status_code == 404

    # 作成
    res_put = client.put(f"/api/cms/lessons/{l1_id}/quiz", json=_sample_quiz_payload(is_required=True), headers=c1_h)
    assert res_put.status_code == 200
    body = res_put.json()
    assert body["is_required"] is True
    assert body["questions"][0]["question_type"] == "single"
    assert body["questions"][1]["question_type"] == "multiple"

    # 受講側取得（正解非開示）
    res_learner = client.get(f"/api/lessons/{l1_id}/quiz", headers=gen_h)
    assert res_learner.status_code == 200
    lq = res_learner.json()
    assert lq["is_required"] is True
    assert all("is_correct" not in c for q in lq["questions"] for c in q["choices"])

    # CMS コース詳細＆単元更新レスポンスにもメタ情報付与
    cms_detail = client.get(f"/api/cms/courses/{ctx['course_id']}", headers=c1_h).json()
    l1_cms = next(l for l in cms_detail["lessons"] if l["id"] == l1_id)
    assert l1_cms["has_quiz"] is True
    assert l1_cms["quiz_is_required"] is True
    assert l1_cms["quiz_question_count"] == 2
    assert l1_cms["quiz_passing_percentage"] == 100
    assert l1_cms["quiz_title"] == "確認テスト"

    # 設問差し替え時のSQLite孤児化防止（LessonQuiz.id 維持・設問/選択肢数一致）
    db = TestingSessionLocal()
    orig_quiz_id = db.query(models.LessonQuiz.id).filter(models.LessonQuiz.lesson_id == l1_id).scalar()
    db.close()

    new_payload = {
        "title": "更新後確認テスト",
        "passing_percentage": 80,
        "is_required": True,
        "questions": [
            {
                "question_text": "新設問1",
                "question_type": "single",
                "choices": [
                    {"choice_text": "新A", "is_correct": True},
                    {"choice_text": "新B", "is_correct": False},
                ],
            }
        ],
    }
    res_upd = client.put(f"/api/cms/lessons/{l1_id}/quiz", json=new_payload, headers=c1_h)
    assert res_upd.status_code == 200

    db = TestingSessionLocal()
    after_quiz_id = db.query(models.LessonQuiz.id).filter(models.LessonQuiz.lesson_id == l1_id).scalar()
    q_count = db.query(models.LessonQuizQuestion).count()
    c_count = db.query(models.LessonQuizChoice).count()
    audit_actions = [a.action for a in db.query(models.AuditLog).all()]
    db.close()
    assert after_quiz_id == orig_quiz_id
    assert q_count == 1
    assert c_count == 2
    assert "CMS_UPSERT_LESSON_QUIZ" in audit_actions

    # 削除時も子レコードが孤児化しないこと
    res_del = client.delete(f"/api/cms/lessons/{l1_id}/quiz", headers=c1_h)
    assert res_del.status_code == 200
    db = TestingSessionLocal()
    assert db.query(models.LessonQuiz).count() == 0
    assert db.query(models.LessonQuizQuestion).count() == 0
    assert db.query(models.LessonQuizChoice).count() == 0
    assert any(a.action == "CMS_DELETE_LESSON_QUIZ" for a in db.query(models.AuditLog).all())
    db.close()


def test_required_409_optional_auto_complete_and_course_auto_completion(ctx):
    c1_h = _h(ctx["creator1_id"])
    gen_h = _h(ctx["learner_id"])
    l1_id, l2_id, course_id = ctx["l1_id"], ctx["l2_id"], ctx["course_id"]

    # 単元1=必須テスト、単元2=任意テスト（コース修了テストなし）
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=_sample_quiz_payload(True, 100), headers=c1_h).status_code == 200
    assert client.put(f"/api/cms/lessons/{l2_id}/quiz", json=_sample_quiz_payload(False, 100), headers=c1_h).status_code == 200

    # 必須テスト未合格で手動完了 -> 409 Conflict
    res_block = client.post(f"/api/lessons/{l1_id}/complete", headers=gen_h)
    assert res_block.status_code == 409

    # 複数選択の一部のみ選択 / 余分な選択肢 / 無効ID混入 -> すべて不正解
    cmap = _get_lesson_quiz_correct_map(l1_id)
    single_q = next(qid for qid, v in cmap.items() if v["type"] == "single")
    multi_q = next(qid for qid, v in cmap.items() if v["type"] == "multiple")

    # 部分選択
    res_partial = client.post(
        f"/api/lessons/{l1_id}/quiz/submit",
        json={
            "answers": [
                {"question_id": single_q, "choice_id": cmap[single_q]["correct"][0]},
                {"question_id": multi_q, "choice_ids": [cmap[multi_q]["correct"][0]]},
            ]
        },
        headers=gen_h,
    )
    assert res_partial.status_code == 200
    p_body = res_partial.json()
    assert p_body["is_passed"] is False
    assert p_body["score_percentage"] == 50
    assert p_body["lesson_completed"] is False

    # 正解＋不正解を両方選択
    res_extra = client.post(
        f"/api/lessons/{l1_id}/quiz/submit",
        json={
            "answers": [
                {"question_id": single_q, "choice_ids": cmap[single_q]["correct"]},
                {"question_id": multi_q, "choice_ids": cmap[multi_q]["correct"] + cmap[multi_q]["wrong"]},
            ]
        },
        headers=gen_h,
    )
    assert res_extra.json()["is_passed"] is False

    # 正解＋無効ID混入
    res_invalid_id = client.post(
        f"/api/lessons/{l1_id}/quiz/submit",
        json={
            "answers": [
                {"question_id": single_q, "choice_ids": cmap[single_q]["correct"] + [999999]},
                {"question_id": multi_q, "choice_ids": cmap[multi_q]["correct"]},
            ]
        },
        headers=gen_h,
    )
    assert res_invalid_id.json()["score_percentage"] == 50
    assert res_invalid_id.json()["is_passed"] is False

    # 依然409
    assert client.post(f"/api/lessons/{l1_id}/complete", headers=gen_h).status_code == 409

    # 重複IDを含む完全一致正解 -> 合格＆自動完了＆スキル連動
    res_pass1 = client.post(
        f"/api/lessons/{l1_id}/quiz/submit",
        json={
            "answers": [
                {"question_id": single_q, "choice_id": cmap[single_q]["correct"][0]},
                {"question_id": multi_q, "choice_ids": cmap[multi_q]["correct"] + [cmap[multi_q]["correct"][0]]},
            ]
        },
        headers=gen_h,
    )
    assert res_pass1.status_code == 200
    body1 = res_pass1.json()
    assert body1["is_passed"] is True
    assert body1["score_percentage"] == 100
    assert body1["lesson_completed"] is True
    assert body1["course_completed"] is False
    assert len(body1["skill_updates"]) == 1
    ev_multi = next(e for e in body1["evaluations"] if e["question_id"] == multi_q)
    assert ev_multi["question_type"] == "multiple"
    assert set(ev_multi["user_choice_ids"]) == set(cmap[multi_q]["correct"])
    assert set(ev_multi["correct_choice_ids"]) == set(cmap[multi_q]["correct"])

    # サマリ集計検証（courses/{id}, tracks, lessons/{id}）
    cd = client.get(f"/api/courses/{course_id}", headers=gen_h).json()
    l1_sum = next(l for l in cd["lessons"] if l["id"] == l1_id)
    assert l1_sum["has_quiz"] is True
    assert l1_sum["quiz_is_required"] is True
    assert l1_sum["quiz_passed"] is True
    assert l1_sum["quiz_best_score"] == 100
    assert l1_sum["quiz_attempts_count"] == 4
    assert l1_sum["quiz_question_count"] == 2
    assert l1_sum["quiz_passing_percentage"] == 100

    tracks = client.get("/api/tracks", headers=gen_h).json()
    l1_track = next(
        l for t in tracks for c in t["courses"] if c["id"] == course_id for l in c["lessons"] if l["id"] == l1_id
    )
    assert l1_track["quiz_attempts_count"] == 4
    assert l1_track["quiz_passed"] is True

    ld1 = client.get(f"/api/lessons/{l1_id}", headers=gen_h).json()
    assert ld1["quiz_title"] == "確認テスト"
    assert ld1["quiz_best_score"] == 100

    # 単元2（任意テスト）合格 -> 自動完了＆修了テストなしコースの自動修了＆バッジ付与
    cmap2 = _get_lesson_quiz_correct_map(l2_id)
    ans2 = [{"question_id": qid, "choice_ids": v["correct"]} for qid, v in cmap2.items()]
    res_pass2 = client.post(f"/api/lessons/{l2_id}/quiz/submit", json={"answers": ans2}, headers=gen_h)
    assert res_pass2.status_code == 200
    b2 = res_pass2.json()
    assert b2["is_passed"] is True
    assert b2["is_required"] is False
    assert b2["lesson_completed"] is True
    assert b2["course_completed"] is True
    assert b2["badge_earned"] is not None
    assert b2["badge_earned"]["id"] == ctx["badge_id"]

    # 設問差し替えしても過去履歴・合格状態は保持される
    updated_quiz = _sample_quiz_payload(True, 80)
    updated_quiz["title"] = "改訂確認テスト"
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=updated_quiz, headers=c1_h).status_code == 200
    ld1_after = client.get(f"/api/lessons/{l1_id}", headers=gen_h).json()
    assert ld1_after["quiz_passed"] is True
    assert ld1_after["quiz_attempts_count"] == 4
    assert ld1_after["is_completed"] is True

    # 単元テスト・コース修了テストを削除しても既完了状態・バッジは巻き戻さない
    assert client.delete(f"/api/cms/lessons/{l1_id}/quiz", headers=c1_h).status_code == 200
    ld1_del = client.get(f"/api/lessons/{l1_id}", headers=gen_h).json()
    assert ld1_del["has_quiz"] is False
    assert ld1_del["is_completed"] is True
    cd_del = client.get(f"/api/courses/{course_id}", headers=gen_h).json()
    assert cd_del["user_status"] == "completed"


def test_optional_quiz_allows_manual_complete_and_skip_ahead_course_quiz(ctx):
    c1_h = _h(ctx["creator1_id"])
    gen_h = _h(ctx["learner_id"])
    course_id, l1_id, l2_id = ctx["course_id"], ctx["l1_id"], ctx["l2_id"]

    # 単元1=必須テスト、単元2=任意テスト、コース修了テストあり（複数選択含む）
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=_sample_quiz_payload(True, 100), headers=c1_h).status_code == 200
    assert client.put(f"/api/cms/lessons/{l2_id}/quiz", json=_sample_quiz_payload(False, 100), headers=c1_h).status_code == 200

    course_quiz_payload = {
        "title": "コース修了テスト",
        "passing_percentage": 100,
        "questions": _sample_quiz_payload(True, 100)["questions"],
    }
    assert client.put(f"/api/cms/courses/{course_id}/quiz", json=course_quiz_payload, headers=c1_h).status_code == 200

    # 任意テスト未合格でも単元2は手動完了可能
    assert client.post(f"/api/lessons/{l2_id}/complete", headers=gen_h).status_code == 200

    # 修了テストの飛び級合格 -> 全単元完了・コース修了・バッジ付与、偽の UserLessonQuizAttempt は作らない
    db = TestingSessionLocal()
    cq = db.query(models.CourseQuiz).filter(models.CourseQuiz.course_id == course_id).first()
    ans = [
        {"question_id": q.id, "choice_ids": [c.id for c in q.choices if c.is_correct]}
        for q in cq.questions
    ]
    db.close()

    res_cq = client.post(f"/api/courses/{course_id}/quiz/submit", json={"answers": ans}, headers=gen_h)
    assert res_cq.status_code == 200
    cq_body = res_cq.json()
    assert cq_body["is_passed"] is True
    assert cq_body["badge_earned"] is not None

    db = TestingSessionLocal()
    fake_attempts = (
        db.query(models.UserLessonQuizAttempt)
        .filter(models.UserLessonQuizAttempt.user_id == ctx["learner_id"])
        .count()
    )
    db.close()
    assert fake_attempts == 0

    l1_after = client.get(f"/api/lessons/{l1_id}", headers=gen_h).json()
    assert l1_after["is_completed"] is True
    assert l1_after["quiz_passed"] is False

    # 既完了単元に対して必須テスト未合格でも complete 呼び出しは 409 にしない
    assert client.post(f"/api/lessons/{l1_id}/complete", headers=gen_h).status_code == 200

    # 修了テスト削除 API（RBAC + ORMカスケード + 既完了非巻戻し + AuditLog）
    assert client.delete(f"/api/cms/courses/{course_id}/quiz", headers=gen_h).status_code == 403
    assert client.delete(f"/api/cms/courses/{course_id}/quiz", headers=c1_h).status_code == 200

    db = TestingSessionLocal()
    assert db.query(models.CourseQuiz).count() == 0
    assert db.query(models.QuizQuestion).count() == 0
    assert db.query(models.QuizChoice).count() == 0
    assert db.query(models.UserQuizAttempt).count() == 0
    assert any(a.action == "CMS_DELETE_QUIZ" for a in db.query(models.AuditLog).all())
    db.close()

    cd_after = client.get(f"/api/courses/{course_id}", headers=gen_h).json()
    assert cd_after["has_quiz"] is False
    assert cd_after["user_status"] == "completed"


def test_quiz_validation_errors(ctx):
    c1_h = _h(ctx["creator1_id"])
    course_id, l1_id = ctx["course_id"], ctx["l1_id"]

    # 合格基準 0 / 101
    bad_pct = _sample_quiz_payload(True, 0)
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=bad_pct, headers=c1_h).status_code == 422
    assert client.put(f"/api/cms/courses/{course_id}/quiz", json=bad_pct, headers=c1_h).status_code == 400
    bad_pct_high = _sample_quiz_payload(True, 101)
    assert client.put(f"/api/cms/lessons/{l1_id}/quiz", json=bad_pct_high, headers=c1_h).status_code == 422
    assert client.put(f"/api/cms/courses/{course_id}/quiz", json=bad_pct_high, headers=c1_h).status_code == 400

    # 設問0件
    assert client.put(
        f"/api/cms/lessons/{l1_id}/quiz",
        json={"title": "空", "passing_percentage": 80, "questions": []},
        headers=c1_h,
    ).status_code == 400

    # 設問文空
    assert client.put(
        f"/api/cms/lessons/{l1_id}/quiz",
        json={
            "title": "テスト",
            "passing_percentage": 80,
            "questions": [
                {
                    "question_text": "   ",
                    "question_type": "single",
                    "choices": [
                        {"choice_text": "A", "is_correct": True},
                        {"choice_text": "B", "is_correct": False},
                    ],
                }
            ],
        },
        headers=c1_h,
    ).status_code == 400

    # 選択肢1件のみ
    assert client.put(
        f"/api/cms/lessons/{l1_id}/quiz",
        json={
            "title": "テスト",
            "passing_percentage": 80,
            "questions": [
                {
                    "question_text": "Q1",
                    "question_type": "single",
                    "choices": [{"choice_text": "A", "is_correct": True}],
                }
            ],
        },
        headers=c1_h,
    ).status_code == 400

    # 選択肢テキスト空
    assert client.put(
        f"/api/cms/lessons/{l1_id}/quiz",
        json={
            "title": "テスト",
            "passing_percentage": 80,
            "questions": [
                {
                    "question_text": "Q1",
                    "question_type": "single",
                    "choices": [
                        {"choice_text": "", "is_correct": True},
                        {"choice_text": "B", "is_correct": False},
                    ],
                }
            ],
        },
        headers=c1_h,
    ).status_code == 400

    # single で正解0件 / 2件
    for corrects in ([False, False], [True, True]):
        assert client.put(
            f"/api/cms/lessons/{l1_id}/quiz",
            json={
                "title": "テスト",
                "passing_percentage": 80,
                "questions": [
                    {
                        "question_text": "Q1",
                        "question_type": "single",
                        "choices": [
                            {"choice_text": "A", "is_correct": corrects[0]},
                            {"choice_text": "B", "is_correct": corrects[1]},
                        ],
                    }
                ],
            },
            headers=c1_h,
        ).status_code == 400

    # multiple で正解0件
    assert client.put(
        f"/api/cms/courses/{course_id}/quiz",
        json={
            "title": "テスト",
            "passing_percentage": 80,
            "questions": [
                {
                    "question_text": "Q1",
                    "question_type": "multiple",
                    "choices": [
                        {"choice_text": "A", "is_correct": False},
                        {"choice_text": "B", "is_correct": False},
                    ],
                }
            ],
        },
        headers=c1_h,
    ).status_code == 400


def test_migration_adds_question_type_idempotently():
    mig_engine = create_engine("sqlite:///:memory:", poolclass=StaticPool)
    with mig_engine.begin() as conn:
        conn.execute(text("CREATE TABLE quiz_question (id INTEGER PRIMARY KEY, question_text TEXT)"))
        conn.execute(text("INSERT INTO quiz_question (id, question_text) VALUES (1, 'old q')"))

    run_schema_migrations(mig_engine)
    run_schema_migrations(mig_engine)  # 2回目も冪等

    cols = {c["name"] for c in inspect(mig_engine).get_columns("quiz_question")}
    assert "question_type" in cols
    with mig_engine.connect() as conn:
        val = conn.execute(text("SELECT question_type FROM quiz_question WHERE id = 1")).scalar()
    assert val == "single"
