import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app import models, crud

client = TestClient(app)

def test_get_notifications_with_token():
    login_res = client.post('/api/auth/login', json={'email': 'yamada@example.com', 'password': 'password123'})
    assert login_res.status_code == 200
    token = login_res.json()['access_token']

    headers = {'Authorization': f'Bearer {token}'}
    res = client.get('/api/notifications', headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert 'notifications' in data
    assert 'unread_count' in data
    assert len(data['notifications']) >= 1
    assert data['unread_count'] >= 1
    print(f"\n[SUCCESS] Retrieved {len(data['notifications'])} notifications, unread_count={data['unread_count']}")

def test_mark_single_notification_read():
    login_res = client.post('/api/auth/login', json={'email': 'yamada@example.com', 'password': 'password123'})
    token = login_res.json()['access_token']
    headers = {'Authorization': f'Bearer {token}'}

    res = client.get('/api/notifications', headers=headers)
    assert res.status_code == 200
    unread_notifs = [n for n in res.json()['notifications'] if not n['is_read']]
    if not unread_notifs:
        db = SessionLocal()
        n = crud.create_notification(
            db,
            user_id=login_res.json()['user']['id'],
            sender_id=None,
            notification_type='badge_earned',
            title='テストバッジ獲得',
            message='テスト通知です',
            link_url='/',
        )
        target_id = n.id
        db.close()
    else:
        target_id = unread_notifs[0]['id']

    read_res = client.post(f'/api/notifications/{target_id}/read', headers=headers)
    assert read_res.status_code == 200
    assert read_res.json()['success'] is True

    res_after = client.get('/api/notifications', headers=headers)
    updated = next(n for n in res_after.json()['notifications'] if n['id'] == target_id)
    assert updated['is_read'] is True
    print(f"\n[SUCCESS] Notification {target_id} marked as read.")

def test_mark_all_notifications_read():
    login_res = client.post('/api/auth/login', json={'email': 'suzuki@example.com', 'password': 'password123'})
    token = login_res.json()['access_token']
    headers = {'Authorization': f'Bearer {token}'}

    res = client.post('/api/notifications/read-all', headers=headers)
    assert res.status_code == 200
    assert res.json()['success'] is True

    after_res = client.get('/api/notifications', headers=headers)
    assert after_res.json()['unread_count'] == 0
    print(f"\n[SUCCESS] All notifications marked as read. Unread count: {after_res.json()['unread_count']}")

def test_trigger_article_like_notification():
    db = SessionLocal()
    yamada = db.query(models.User).filter(models.User.email == 'yamada@example.com').first()
    suzuki = db.query(models.User).filter(models.User.email == 'suzuki@example.com').first()
    article = db.query(models.Article).filter(models.Article.author_id == yamada.id).first()
    assert yamada and suzuki and article
    target_article_id = article.id
    yamada_id = yamada.id
    suzuki_id = suzuki.id

    existing = db.query(models.ArticleLike).filter(
        models.ArticleLike.article_id == target_article_id,
        models.ArticleLike.user_id == suzuki_id
    ).first()
    if existing:
        db.delete(existing)
        db.commit()
    db.close()

    like_res = client.post(
        f'/api/articles/{target_article_id}/like?viewer_id={suzuki_id}',
        headers={'Authorization': f'Bearer {client.post("/api/auth/login", json={"email": "suzuki@example.com", "password": "password123"}).json()["access_token"]}'},
    )
    assert like_res.status_code == 200
    assert like_res.json()['has_liked'] is True

    yamada_notifs = client.get(
        f'/api/notifications?viewer_id={yamada_id}',
        headers={'Authorization': f'Bearer {client.post("/api/auth/login", json={"email": "yamada@example.com", "password": "password123"}).json()["access_token"]}'},
    ).json()
    like_notif = next(
        (n for n in yamada_notifs['notifications'] if n['notification_type'] == 'article_like' and n['sender_id'] == suzuki_id),
        None
    )
    assert like_notif is not None
    assert 'いいね！' in like_notif['title']
    print(f"\n[SUCCESS] Article like triggered notification: {like_notif['message']}")

def test_trigger_mentor_gratitude_notification():
    db = SessionLocal()
    yamada = db.query(models.User).filter(models.User.email == 'yamada@example.com').first()
    suzuki = db.query(models.User).filter(models.User.email == 'suzuki@example.com').first()
    db.close()

    payload = {
        'mentor_id': suzuki.id,
        'badge_type': 'gold_mentor',
        'message': 'いつも的確なコードレビューありがとうございます！',
    }
    yamada_tok = client.post('/api/auth/login', json={'email': 'yamada@example.com', 'password': 'password123'}).json()['access_token']
    suzuki_tok = client.post('/api/auth/login', json={'email': 'suzuki@example.com', 'password': 'password123'}).json()['access_token']
    res = client.post(
        f'/api/mentors/gratitude?sender_id={yamada.id}',
        json=payload,
        headers={'Authorization': f'Bearer {yamada_tok}'},
    )
    assert res.status_code == 200

    suzuki_notifs = client.get(
        f'/api/notifications?viewer_id={suzuki.id}',
        headers={'Authorization': f'Bearer {suzuki_tok}'},
    ).json()
    g_notif = next(
        (n for n in suzuki_notifs['notifications'] if n['notification_type'] == 'mentor_gratitude' and n['sender_id'] == yamada.id),
        None
    )
    assert g_notif is not None
    assert 'メンター感謝バッジ' in g_notif['title']
    assert 'ゴールドメンター' in g_notif['message']
    print(f"\n[SUCCESS] Mentor gratitude triggered notification: {g_notif['message']}")
