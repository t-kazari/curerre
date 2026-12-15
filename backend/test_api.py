from fastapi.testclient import TestClient
from app.main import app
from app import auth

client = TestClient(app)


def _auth_headers(user_id: int) -> dict:
    token = auth.create_access_token(data={"sub": str(user_id)})
    return {"Authorization": f"Bearer {token}"}


def test_api():
    h1 = _auth_headers(1)
    h4 = _auth_headers(4)

    # 1. ユーザー一覧取得
    res = client.get("/api/users", headers=h1)
    assert res.status_code == 200
    users = res.json()
    assert len(users) >= 5
    print(f"Users count: {len(users)}")

    # 2. 佐藤さん (ID: 1) のプロフィール取得 (self view)
    res = client.get("/api/users/1?viewer_id=1", headers=h1)
    assert res.status_code == 200
    p1 = res.json()
    assert p1["has_full_access"] is True
    print(f"User 1 profile: has_full_access={p1['has_full_access']}, skills_count={len(p1['skills'])}")

    # 3. 鈴木さん (ID: 2, メンター) の感謝バッジ確認
    res = client.get("/api/users/2?viewer_id=1", headers=h1)
    assert res.status_code == 200
    p2 = res.json()
    assert len(p2["received_gratitudes"]) >= 1
    print(f"Mentor (ID: 2) received gratitudes: {len(p2['received_gratitudes'])}, first={p2['received_gratitudes'][0]['badge_type']}")

    # 4. メンターへのピアボーナス送信テスト
    gratitude_payload = {
        "mentor_id": 2,
        "badge_type": "kind",
        "message": "いつも質問に優しく答えていただきありがとうございます！",
    }
    res = client.post("/api/mentors/gratitude?sender_id=1", json=gratitude_payload, headers=h1)
    assert res.status_code == 200
    g_res = res.json()
    assert g_res["badge_type"] == "kind"
    print("Mentor gratitude creation PASSED")

    # 5. 全社アナリティクス取得テスト (管理職: 4 で取得)
    res = client.get("/api/analytics/summary?viewer_id=4", headers=h4)
    assert res.status_code == 200
    analytics = res.json()
    assert analytics["total_employees"] >= 5
    assert len(analytics["skill_distributions"]) >= 8
    assert len(analytics["job_capabilities"]) >= 3
    print(f"Analytics summary: total_emp={analytics['total_employees']}, mentors={analytics['total_mentors']}, badges={analytics['total_gratitude_badges']}")

    # 6. 一般社員 (1) がアナリティクスにアクセス -> 403 Forbidden
    res = client.get("/api/analytics/summary?viewer_id=1", headers=h1)
    assert res.status_code == 403
    print("Analytics 403 Forbidden check for general employee PASSED")

    # 7. スキルチェック更新 & 変動履歴記録テスト
    check_payload = {
        "skill_id": 1,  # Java
        "checked_item_ids": [1, 2, 3, 4, 5, 6],  # 6個チェック
    }
    res = client.post("/api/users/1/skills/check?viewer_id=1", json=check_payload, headers=h1)
    assert res.status_code == 200

    # 履歴エンドポイント確認
    res = client.get("/api/users/1/history?viewer_id=1", headers=h1)
    assert res.status_code == 200
    history = res.json()
    assert len(history) >= 1
    print(f"Skill history count: {len(history)}, latest_change: {history[0]['skill_name']} Lv.{history[0]['previous_level']} -> Lv.{history[0]['new_level']}")

    print("ALL BACKEND STEP 1 TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_api()
