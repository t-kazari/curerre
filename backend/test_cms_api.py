import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.main import app, get_db
from app.database import Base
from app import models, auth

# テスト用インメモリDB (StaticPool で同一接続を維持)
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

@pytest.fixture(scope="function")
def test_data():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()

    # 職種
    job = models.JobType(name="エンジニア")
    db.add(job)
    db.commit()

    # スキル
    cat = models.SkillCategory(name="技術")
    db.add(cat)
    db.commit()
    skill = models.Skill(category_id=cat.id, name="Python")
    db.add(skill)
    db.commit()
    item1 = models.SkillItem(skill_id=skill.id, title="文法基礎", point=2)
    item2 = models.SkillItem(skill_id=skill.id, title="実践応用", point=5)
    db.add_all([item1, item2])
    db.commit()

    # ユーザー
    admin_user = models.User(name="管理者", email="admin@example.com", role="admin")
    manager_user = models.User(name="山田マネージャー", email="manager@example.com", role="manager")
    creator_1 = models.User(name="作成者A", email="creator1@example.com", role="creator")
    creator_2 = models.User(name="作成者B", email="creator2@example.com", role="creator")
    general_user = models.User(name="一般社員", email="general@example.com", role="general", is_mentor=False)
    mentor_user = models.User(name="一般メンター", email="mentor@example.com", role="general", is_mentor=True)
    db.add_all([admin_user, manager_user, creator_1, creator_2, general_user, mentor_user])
    db.commit()

    # トラック
    track = models.LearningTrack(title="Webトラック", is_published=True, sort_order=1)
    db.add(track)
    db.commit()

    data = {
        "admin_id": admin_user.id,
        "manager_id": manager_user.id,
        "creator1_id": creator_1.id,
        "creator2_id": creator_2.id,
        "general_id": general_user.id,
        "mentor_id": mentor_user.id,
        "skill_id": skill.id,
        "item1_id": item1.id,
        "item2_id": item2.id,
        "track_id": track.id,
    }
    db.close()
    yield data

    # クリーンアップ: dependency override をリセット
    app.dependency_overrides.pop(get_db, None)

client = TestClient(app)


def _h(user_id: int) -> dict:
    return {"Authorization": f"Bearer {auth.create_access_token(data={'sub': str(user_id)})}"}


def test_cms_permission_general_forbidden(test_data):
    """一般社員 (general かつ not mentor) は CMS API にアクセスすると 403 Forbidden になること"""
    res = client.get(f"/api/cms/dashboard?viewer_id={test_data['general_id']}", headers=_h(test_data["general_id"]))
    assert res.status_code == 403
    assert "権限がありません" in res.json()["detail"]

def test_cms_permission_creator_and_mentor_allowed(test_data):
    """creator および メンター認定者は CMS ダッシュボードを取得できること"""
    res_creator = client.get(f"/api/cms/dashboard?viewer_id={test_data['creator1_id']}", headers=_h(test_data["creator1_id"]))
    assert res_creator.status_code == 200

    res_mentor = client.get(f"/api/cms/dashboard?viewer_id={test_data['mentor_id']}", headers=_h(test_data["mentor_id"]))
    assert res_mentor.status_code == 200

def test_cms_course_creation_and_ownership(test_data):
    """
    1. creator1 がコースを新規作成できること
    2. 他の creator2 がそれを編集しようとすると 403 Forbidden になること
    3. manager または admin は編集できること
    """
    course_payload = {
        "title": "FastAPI実践マスター",
        "description": "FastAPIによるハイパフォーマンスWebAPI構築",
        "skill_id": test_data["skill_id"],
        "difficulty_level": "intermediate",
        "estimated_minutes": 60,
        "sort_order": 1,
        "is_published": False,
        "linked_skill_item_id": test_data["item2_id"],
        "track_id": test_data["track_id"],
    }
    # 1. creator1 が作成
    res_create = client.post(f"/api/cms/courses?viewer_id={test_data['creator1_id']}", json=course_payload, headers=_h(test_data["creator1_id"]))
    assert res_create.status_code == 200
    created = res_create.json()
    course_id = created["id"]
    assert created["title"] == "FastAPI実践マスター"
    assert created["author_id"] == test_data["creator1_id"]
    assert created["is_published"] is False

    # 2. creator2 が編集しようとすると 403
    res_forbidden = client.put(
        f"/api/cms/courses/{course_id}?viewer_id={test_data['creator2_id']}",
        json={"title": "乗っ取りタイトル"},
        headers=_h(test_data["creator2_id"]),
    )
    assert res_forbidden.status_code == 403
    assert "他の作成者" in res_forbidden.json()["detail"]

    # 3. manager は全コース編集可能
    res_manager = client.put(
        f"/api/cms/courses/{course_id}?viewer_id={test_data['manager_id']}",
        json={"title": "FastAPI実践マスター (課長承認版)"},
        headers=_h(test_data["manager_id"]),
    )
    assert res_manager.status_code == 200
    assert res_manager.json()["title"] == "FastAPI実践マスター (課長承認版)"

def test_cms_lesson_crud_and_reorder(test_data):
    """単元の追加、更新、並び替え、削除が正常に動作すること"""
    c1_h = _h(test_data["creator1_id"])
    res_c = client.post(
        f"/api/cms/courses?viewer_id={test_data['creator1_id']}",
        json={"title": "単元テスト用コース", "skill_id": test_data["skill_id"]},
        headers=c1_h,
    )
    course_id = res_c.json()["id"]

    # 単元1 追加
    res_l1 = client.post(
        f"/api/cms/courses/{course_id}/lessons?viewer_id={test_data['creator1_id']}",
        json={"title": "第1回: 導入", "sort_order": 1, "content_type": "markdown", "content_body": "# 導入"},
        headers=c1_h,
    )
    assert res_l1.status_code == 200
    l1_id = res_l1.json()["id"]

    # 単元2 追加
    res_l2 = client.post(
        f"/api/cms/courses/{course_id}/lessons?viewer_id={test_data['creator1_id']}",
        json={"title": "第2回: 実践", "sort_order": 2, "content_type": "video", "media_url": "https://youtube.com/..."},
        headers=c1_h,
    )
    assert res_l2.status_code == 200
    l2_id = res_l2.json()["id"]

    # 並び替え（2 -> 1 に逆転）
    res_reorder = client.put(
        f"/api/cms/courses/{course_id}/lessons/reorder?viewer_id={test_data['creator1_id']}",
        json={"lesson_ids": [l2_id, l1_id]},
        headers=c1_h,
    )
    assert res_reorder.status_code == 200

    # 詳細取得して確認
    res_detail = client.get(f"/api/cms/courses/{course_id}?viewer_id={test_data['creator1_id']}", headers=c1_h)
    lessons = res_detail.json()["lessons"]
    assert len(lessons) == 2
    assert lessons[0]["id"] == l2_id
    assert lessons[0]["sort_order"] == 1
    assert lessons[1]["id"] == l1_id
    assert lessons[1]["sort_order"] == 2

    # 単元削除
    res_del = client.delete(f"/api/cms/lessons/{l2_id}?viewer_id={test_data['creator1_id']}", headers=c1_h)
    assert res_del.status_code == 200

    res_detail2 = client.get(f"/api/cms/courses/{course_id}?viewer_id={test_data['creator1_id']}", headers=c1_h)
    assert len(res_detail2.json()["lessons"]) == 1

def test_cms_quiz_and_badge_upsert(test_data):
    """クイズ（正解選択肢付き）および認定バッジの設定・更新が正常に動作すること"""
    c1_h = _h(test_data["creator1_id"])
    res_c = client.post(
        f"/api/cms/courses?viewer_id={test_data['creator1_id']}",
        json={"title": "クイズ・バッジテストコース"},
        headers=c1_h,
    )
    course_id = res_c.json()["id"]

    # クイズ設定
    quiz_payload = {
        "title": "修了テスト",
        "passing_percentage": 80,
        "questions": [
            {
                "question_text": "FastAPIの特徴は？",
                "explanation": "型安全かつ非同期処理が得意です",
                "sort_order": 1,
                "choices": [
                    {"choice_text": "型安全で高速", "is_correct": True, "sort_order": 1},
                    {"choice_text": "同期処理のみ", "is_correct": False, "sort_order": 2},
                ],
            }
        ],
    }
    res_quiz = client.put(
        f"/api/cms/courses/{course_id}/quiz?viewer_id={test_data['creator1_id']}",
        json=quiz_payload,
        headers=c1_h,
    )
    assert res_quiz.status_code == 200
    quiz = res_quiz.json()
    assert quiz["title"] == "修了テスト"
    assert len(quiz["questions"]) == 1
    assert quiz["questions"][0]["choices"][0]["is_correct"] is True

    # バッジ設定
    badge_payload = {
        "name": "FastAPI Certified Specialist",
        "badge_tier": "silver",
        "icon_type": "zap",
        "description": "FastAPIの開発スキルを証明",
    }
    res_badge = client.put(
        f"/api/cms/courses/{course_id}/badge?viewer_id={test_data['creator1_id']}",
        json=badge_payload,
        headers=c1_h,
    )
    assert res_badge.status_code == 200
    badge = res_badge.json()
    assert badge["name"] == "FastAPI Certified Specialist"
    assert badge["badge_tier"] == "silver"

def test_cms_publish_and_archive_boundary(test_data):
    """
    公開ステータス（下書き / 公開）およびアーカイブ（非公開化）が受講者向けAPIと正しく連動すること
    """
    c1_h = _h(test_data["creator1_id"])
    gen_h = _h(test_data["general_id"])

    # 1. 下書きコースを作成
    res_c = client.post(
        f"/api/cms/courses?viewer_id={test_data['creator1_id']}",
        json={"title": "非公開の秘密コース", "is_published": False, "track_id": test_data["track_id"]},
        headers=c1_h,
    )
    course_id = res_c.json()["id"]

    # 受講者向けAPI (/api/tracks) で確認 -> 表示されないこと
    res_tracks = client.get("/api/tracks", headers=gen_h)
    courses_in_track = res_tracks.json()[0]["courses"]
    assert all(c["id"] != course_id for c in courses_in_track)

    # 2. 公開トグルを実行
    res_pub = client.patch(f"/api/cms/courses/{course_id}/publish?viewer_id={test_data['creator1_id']}", headers=c1_h)
    assert res_pub.status_code == 200
    assert res_pub.json()["is_published"] is True

    # 受講者向けAPIで確認 -> 表示されること
    res_tracks2 = client.get("/api/tracks", headers=gen_h)
    courses_in_track2 = res_tracks2.json()[0]["courses"]
    assert any(c["id"] == course_id for c in courses_in_track2)

    # 3. アーカイブを実行（物理削除せず非公開化）
    res_archive = client.delete(f"/api/cms/courses/{course_id}?viewer_id={test_data['creator1_id']}", headers=c1_h)
    assert res_archive.status_code == 200

    # 受講者向けAPIで確認 -> 再び除外されること
    res_tracks3 = client.get("/api/tracks", headers=gen_h)
    courses_in_track3 = res_tracks3.json()[0]["courses"]
    assert all(c["id"] != course_id for c in courses_in_track3)

    # CMSダッシュボード側では確認可能で is_archived == True であること
    res_cms = client.get(f"/api/cms/dashboard?viewer_id={test_data['creator1_id']}", headers=c1_h)
    archived_course = next(c for c in res_cms.json()["courses"] if c["id"] == course_id)
    assert archived_course["is_archived"] is True
    assert archived_course["is_published"] is False
