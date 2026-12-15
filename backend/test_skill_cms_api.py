import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app import models

client = TestClient(app)


@pytest.fixture(scope="module")
def admin_headers():
    res = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "password123"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def manager_headers():
    res = client.post("/api/auth/login", json={"email": "yamada@example.com", "password": "password123"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def general_headers():
    res = client.post("/api/auth/login", json={"email": "sato@example.com", "password": "password123"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_cms_permission_denied_for_general(general_headers):
    # 一般社員（general）によるカテゴリ作成試行 -> 403 Forbidden
    res = client.post("/api/cms/skill-categories", json={"name": "不正カテゴリ", "sort_order": 99}, headers=general_headers)
    assert res.status_code == 403
    assert "権限がありません" in res.json()["detail"]

    # 一般社員による職種作成試行 -> 403 Forbidden
    res2 = client.post("/api/cms/job-types", json={"name": "不正職種", "description": "xxx"}, headers=general_headers)
    assert res2.status_code == 403


def test_skill_category_crud(admin_headers, manager_headers):
    db = SessionLocal()
    db.query(models.SkillCategory).filter(models.SkillCategory.name.in_(["テスト新技術カテゴリ", "更新後カテゴリ"])).delete()
    db.commit()
    db.close()

    # 1. 管理者によるカテゴリ作成
    res1 = client.post("/api/cms/skill-categories", json={"name": "テスト新技術カテゴリ", "sort_order": 10}, headers=admin_headers)
    assert res1.status_code == 200
    cat_data = res1.json()
    assert cat_data["name"] == "テスト新技術カテゴリ"
    cat_id = cat_data["id"]

    # 重複カテゴリ作成試行 -> 400
    res_dup = client.post("/api/cms/skill-categories", json={"name": "テスト新技術カテゴリ", "sort_order": 11}, headers=admin_headers)
    assert res_dup.status_code == 400

    # 2. 管理職によるカテゴリ更新
    res2 = client.put(f"/api/cms/skill-categories/{cat_id}", json={"name": "更新後カテゴリ", "sort_order": 12}, headers=manager_headers)
    assert res2.status_code == 200
    assert res2.json()["name"] == "更新後カテゴリ"

    # 3. カテゴリ削除
    res3 = client.delete(f"/api/cms/skill-categories/{cat_id}", headers=admin_headers)
    assert res3.status_code == 200

    # 削除後の確認
    res4 = client.delete(f"/api/cms/skill-categories/{cat_id}", headers=admin_headers)
    assert res4.status_code == 404


def test_skill_and_items_crud(admin_headers, manager_headers):
    db = SessionLocal()
    db.query(models.Skill).filter(models.Skill.name.in_(["Rust言語", "Rust"])).delete()
    db.query(models.SkillCategory).filter(models.SkillCategory.name == "スキルCRUD用カテゴリ").delete()
    db.commit()
    db.close()

    # まず親カテゴリを作成
    res_cat = client.post("/api/cms/skill-categories", json={"name": "スキルCRUD用カテゴリ", "sort_order": 20}, headers=admin_headers)
    assert res_cat.status_code == 200
    cat_id = res_cat.json()["id"]

    try:
        # 1. スキル作成（初期閾値 1~5 が自動生成されること）
        res_skill = client.post(
            "/api/cms/skills",
            json={"category_id": cat_id, "name": "Rust言語", "description": "メモリ安全なシステムプログラミング言語"},
            headers=admin_headers,
        )
        assert res_skill.status_code == 200
        skill_data = res_skill.json()
        assert skill_data["name"] == "Rust言語"
        skill_id = skill_data["id"]

        # 閾値が1~5まで作成されているか
        assert len(skill_data["thresholds"]) == 5

        # 2. スキル情報更新
        res_update = client.put(
            f"/api/cms/skills/{skill_id}",
            json={"name": "Rust", "description": "更新後の説明文"},
            headers=manager_headers,
        )
        assert res_update.status_code == 200
        assert res_update.json()["name"] == "Rust"

        # 3. チェック項目追加
        res_item1 = client.post(
            f"/api/cms/skills/{skill_id}/items",
            json={"title": "所有権システムを理解している", "point": 3},
            headers=manager_headers,
        )
        assert res_item1.status_code == 200
        item1_data = res_item1.json()
        assert item1_data["point"] == 3
        item1_id = item1_data["id"]

        res_item2 = client.post(
            f"/api/cms/skills/{skill_id}/items",
            json={"title": "並行処理とasync/awaitを実装できる", "point": 5},
            headers=admin_headers,
        )
        assert res_item2.status_code == 200
        item2_id = res_item2.json()["id"]

        # 4. チェック項目更新
        res_item_edit = client.put(
            f"/api/cms/skill-items/{item1_id}",
            json={"title": "所有権と借用の概念を完全に理解している", "point": 4},
            headers=admin_headers,
        )
        assert res_item_edit.status_code == 200
        assert res_item_edit.json()["point"] == 4

        # 5. 閾値一括更新
        res_th = client.put(
            f"/api/cms/skills/{skill_id}/thresholds",
            json={
                "thresholds": [
                    {"level": 1, "min_point": 0, "max_point": 2},
                    {"level": 2, "min_point": 3, "max_point": 4},
                    {"level": 3, "min_point": 5, "max_point": 6},
                    {"level": 4, "min_point": 7, "max_point": 8},
                    {"level": 5, "min_point": 9, "max_point": 10},
                ]
            },
            headers=manager_headers,
        )
        assert res_th.status_code == 200
        ths = res_th.json()
        assert len(ths) == 5
        assert ths[4]["max_point"] == 10

        # 6. チェック項目削除
        res_del_item = client.delete(f"/api/cms/skill-items/{item2_id}", headers=admin_headers)
        assert res_del_item.status_code == 200

        # 7. スキル削除
        res_del_skill = client.delete(f"/api/cms/skills/{skill_id}", headers=admin_headers)
        assert res_del_skill.status_code == 200

    finally:
        # カテゴリお片付け
        client.delete(f"/api/cms/skill-categories/{cat_id}", headers=admin_headers)


def test_job_type_and_benchmarks_crud(admin_headers, manager_headers):
    db = SessionLocal()
    db.query(models.JobType).filter(models.JobType.name.in_(["AI/MLエンジニア_TEST", "機械学習/AIエンジニア_TEST"])).delete()
    db.commit()
    db.close()

    # 1. 職種作成
    res_jt = client.post(
        "/api/cms/job-types",
        json={"name": "AI/MLエンジニア_TEST", "description": "LLMや機械学習モデルの開発・運用を担当"},
        headers=admin_headers,
    )
    assert res_jt.status_code == 200
    jt_data = res_jt.json()
    assert jt_data["name"] == "AI/MLエンジニア_TEST"
    jt_id = jt_data["id"]

    # 重複職種作成試行 -> 400
    res_dup = client.post(
        "/api/cms/job-types",
        json={"name": "AI/MLエンジニア_TEST", "description": "重複"},
        headers=admin_headers,
    )
    assert res_dup.status_code == 400

    # 2. 職種更新
    res_update = client.put(
        f"/api/cms/job-types/{jt_id}",
        json={"name": "機械学習/AIエンジニア_TEST", "description": "最先端生成AIアプリケーション開発"},
        headers=manager_headers,
    )
    assert res_update.status_code == 200
    assert res_update.json()["name"] == "機械学習/AIエンジニア_TEST"

    # 3. ベンチマーク目標レベル一括設定
    skills_res = client.get("/api/skills", headers=admin_headers)
    assert skills_res.status_code == 200
    all_skills = skills_res.json()
    skill_ids = [s["id"] for s in all_skills[:2]]
    assert len(skill_ids) >= 2

    res_bm = client.put(
        f"/api/cms/job-types/{jt_id}/benchmarks",
        json={
            "benchmarks": [
                {"skill_id": skill_ids[0], "target_level": 4},
                {"skill_id": skill_ids[1], "target_level": 3},
            ]
        },
        headers=admin_headers,
    )
    assert res_bm.status_code == 200
    bms = res_bm.json()
    assert len(bms) == 2
    assert bms[0]["target_level"] in [3, 4]

    # 4. 監査ログが記録されていることを確認
    db = SessionLocal()
    logs = db.query(models.AuditLog).filter(models.AuditLog.action.like("CMS_%")).all()
    assert len(logs) > 0
    db.close()

    # 5. 職種削除
    res_del = client.delete(f"/api/cms/job-types/{jt_id}", headers=admin_headers)
    assert res_del.status_code == 200
