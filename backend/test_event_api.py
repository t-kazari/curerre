import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app import models

client = TestClient(app)


@pytest.fixture(scope="module")
def user1():
    res = client.post('/api/auth/login', json={'email': 'yamada@example.com', 'password': 'password123'})
    assert res.status_code == 200
    data = res.json()
    return {'headers': {'Authorization': f'Bearer {data["access_token"]}'}, 'id': data['user']['id']}


@pytest.fixture(scope="module")
def user2():
    res = client.post('/api/auth/login', json={'email': 'sato@example.com', 'password': 'password123'})
    assert res.status_code == 200
    data = res.json()
    return {'headers': {'Authorization': f'Bearer {data["access_token"]}'}, 'id': data['user']['id']}


def test_get_study_groups(user1):
    # チーム一覧取得
    res = client.get('/api/study-groups', headers=user1['headers'])
    assert res.status_code == 200
    groups = res.json()
    assert isinstance(groups, list)
    assert len(groups) >= 3  # シードデータで3グループ登録済み
    first = groups[0]
    assert "id" in first
    assert "name" in first
    assert "member_count" in first
    assert "is_member" in first


def test_study_group_create_and_join_leave(user1, user2):
    # 1. チーム作成
    create_payload = {
        "name": "テスト自動化ギルド",
        "description": "E2Eテストや単体テスト自動化の知見を共有するグループです。",
        "category": "qa",
        "icon": "🧪",
        "activity_summary": "毎週金曜日のテストレビュー会",
        "chat_channel_url": "https://teams.microsoft.com/l/test"
    }
    create_res = client.post('/api/study-groups', json=create_payload, headers=user1['headers'])
    assert create_res.status_code == 200
    group = create_res.json()
    group_id = group["id"]
    assert group["name"] == create_payload["name"]
    assert group["is_member"] is True  # 作成者は自動的にメンバー
    assert group["member_count"] >= 1

    # 2. 詳細取得
    detail_res = client.get(f'/api/study-groups/{group_id}', headers=user2['headers'])
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["is_member"] is False  # user2はまだ参加していない
    assert len(detail["members"]) >= 1

    # 3. user2 が参加
    join_res = client.post(f'/api/study-groups/{group_id}/join', headers=user2['headers'])
    assert join_res.status_code == 200
    assert join_res.json()["is_member"] is True

    # 参加後の詳細確認
    detail_res2 = client.get(f'/api/study-groups/{group_id}', headers=user2['headers'])
    assert detail_res2.status_code == 200
    assert detail_res2.json()["is_member"] is True
    assert detail_res2.json()["member_count"] == 2

    # 4. user2 が脱退
    leave_res = client.post(f'/api/study-groups/{group_id}/leave', headers=user2['headers'])
    assert leave_res.status_code == 200
    assert leave_res.json()["is_member"] is False

    # 脱退後の詳細確認
    detail_res3 = client.get(f'/api/study-groups/{group_id}', headers=user2['headers'])
    assert detail_res3.status_code == 200
    assert detail_res3.json()["is_member"] is False
    assert detail_res3.json()["member_count"] == 1


def test_study_event_flow_and_capacity(user1, user2):
    # 1. user1 が定員2名のペアプログラミング集中ワークショップを作成（主催者1名＋参加者1名）
    start_time = (datetime.now() + timedelta(days=7)).isoformat()
    end_time = (datetime.now() + timedelta(days=7, hours=2)).isoformat()

    event_payload = {
        "title": "ペアプログラミング集中ワークショップ",
        "description": "2名限定の密度の高いペアプロ実践会です。",
        "event_type": "handson",
        "location_type": "online",
        "location_detail": "https://teams.microsoft.com/l/pairpro",
        "start_time": start_time,
        "end_time": end_time,
        "capacity": 2,  # 主催者含めて総定員2名
        "skill_id": 1,
        "group_id": None
    }
    create_res = client.post('/api/study-events', json=event_payload, headers=user1['headers'])
    assert create_res.status_code == 200
    event = create_res.json()
    event_id = event["id"]
    assert event["title"] == event_payload["title"]
    assert event["capacity"] == 2
    assert event["participant_count"] == 1  # 主催者が自動参加
    assert event["is_participating"] is True  # 主催者視点
    assert event["is_organizer"] is True

    # 単一詳細取得の確認
    single_res = client.get(f'/api/study-events/{event_id}', headers=user2['headers'])
    assert single_res.status_code == 200
    assert single_res.json()["is_participating"] is False

    # 2. user2 が参加登録（2名になり満席へ）
    part_res1 = client.post(f'/api/study-events/{event_id}/participate', headers=user2['headers'])
    assert part_res1.status_code == 200
    pdata1 = part_res1.json()
    assert pdata1["is_participating"] is True
    assert pdata1["participant_count"] == 2
    assert pdata1["is_full"] is True

    # user1（主催者）宛に通知が来ているか検証
    db = SessionLocal()
    notif = db.query(models.UserNotification).filter(
        models.UserNotification.user_id == user1['id'],
        models.UserNotification.notification_type == "study_event_registered"
    ).order_by(models.UserNotification.id.desc()).first()
    assert notif is not None
    assert "ペアプログラミング集中ワークショップ" in notif.title
    db.close()

    # 3. 満席状態で別のユーザー（user3）が参加しようとするとエラーになるか
    res_tanaka = client.post('/api/auth/login', json={'email': 'tanaka@example.com', 'password': 'password123'})
    tanaka_headers = {'Authorization': f'Bearer {res_tanaka.json()["access_token"]}'}

    part_res_full = client.post(f'/api/study-events/{event_id}/participate', headers=tanaka_headers)
    assert part_res_full.status_code == 400
    assert "定員に達したため" in part_res_full.json()["detail"]

    # 4. user2 が参加キャンセル
    part_res_cancel = client.post(f'/api/study-events/{event_id}/participate', headers=user2['headers'])
    assert part_res_cancel.status_code == 200
    pdata_cancel = part_res_cancel.json()
    assert pdata_cancel["is_participating"] is False
    assert pdata_cancel["participant_count"] == 1
    assert pdata_cancel["is_full"] is False

    # 5. キャンセル後なら user3 が参加可能
    part_res_tanaka = client.post(f'/api/study-events/{event_id}/participate', headers=tanaka_headers)
    assert part_res_tanaka.status_code == 200
    assert part_res_tanaka.json()["is_participating"] is True
    assert part_res_tanaka.json()["participant_count"] == 2


def test_get_study_events_filter(user1):
    # 月別フィルタやグループ別フィルタが動作するか検証
    now = datetime.now()
    res = client.get(f'/api/study-events?year={now.year}&month={now.month}', headers=user1['headers'])
    assert res.status_code == 200
    events = res.json()
    assert isinstance(events, list)
    assert len(events) >= 1
