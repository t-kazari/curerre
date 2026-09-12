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


def test_matrix_permission_denied_for_general(general_headers):
    # 一般社員は 403 Forbidden で遮断されること
    res1 = client.get("/api/matrix/skills", headers=general_headers)
    assert res1.status_code == 403
    assert "権限がありません" in res1.json()["detail"]

    res2 = client.get("/api/matrix/department-heatmap", headers=general_headers)
    assert res2.status_code == 403

    res3 = client.get("/api/matrix/export-csv", headers=general_headers)
    assert res3.status_code == 403


def test_get_skill_matrix_success(admin_headers, manager_headers):
    # 管理者・管理職で正常取得
    res = client.get("/api/matrix/skills", headers=admin_headers)
    assert res.status_code == 200
    data = res.json()

    assert "skills" in data
    assert "categories" in data
    assert "rows" in data
    assert "departments" in data
    assert "job_types" in data
    assert len(data["skills"]) > 0
    assert len(data["rows"]) > 0

    first_row = data["rows"][0]
    assert "user_id" in first_row
    assert "user_name" in first_row
    assert "department" in first_row
    assert "cells" in first_row
    assert "avg_level" in first_row

    # 各セルに level, target_level, gap が存在すること
    first_skill_id = str(data["skills"][0]["id"])
    assert first_skill_id in first_row["cells"]
    cell = first_row["cells"][first_skill_id]
    assert "level" in cell
    assert 1 <= cell["level"] <= 5

    # 管理職でも同様にアクセス可能
    res_mgr = client.get("/api/matrix/skills", headers=manager_headers)
    assert res_mgr.status_code == 200


def test_skill_matrix_filters(admin_headers):
    # 1. 部署フィルター
    res_all = client.get("/api/matrix/skills", headers=admin_headers)
    assert res_all.status_code == 200
    depts = res_all.json()["departments"]
    assert len(depts) > 0
    target_dept = depts[0]

    res_dept = client.get(f"/api/matrix/skills?department={target_dept}", headers=admin_headers)
    assert res_dept.status_code == 200
    dept_rows = res_dept.json()["rows"]
    for r in dept_rows:
        assert r["department"] == target_dept

    # 2. 職種フィルター
    jts = res_all.json()["job_types"]
    assert len(jts) > 0
    target_jt = jts[0]

    res_jt = client.get(f"/api/matrix/skills?job_type_id={target_jt['id']}", headers=admin_headers)
    assert res_jt.status_code == 200
    jt_rows = res_jt.json()["rows"]
    for r in jt_rows:
        assert r["target_job_type_id"] == target_jt["id"]


def test_get_department_heatmap(admin_headers):
    res = client.get("/api/matrix/department-heatmap", headers=admin_headers)
    assert res.status_code == 200
    data = res.json()

    assert "departments" in data
    assert "skills" in data
    assert "cells" in data
    assert len(data["departments"]) > 0
    assert len(data["skills"]) > 0
    assert len(data["cells"]) > 0

    first_cell = data["cells"][0]
    assert "department" in first_cell
    assert "skill_id" in first_cell
    assert "avg_level" in first_cell
    assert 1.0 <= first_cell["avg_level"] <= 5.0


def test_export_csv(admin_headers):
    res = client.get("/api/matrix/export-csv", headers=admin_headers)
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    assert "attachment; filename=skill_matrix_export.csv" in res.headers["content-disposition"]

    # BOMチェック
    content = res.content.decode("utf-8")
    assert content.startswith("\ufeff")
    assert "社員ID" in content
    assert "氏名" in content
    assert "平均レベル" in content
