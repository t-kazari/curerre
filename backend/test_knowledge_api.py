import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.seed import seed_database
from app.database import SessionLocal
from app import models, auth

client = TestClient(app)


def _h(user_id: int = 1) -> dict:
    return {"Authorization": f"Bearer {auth.create_access_token(data={'sub': str(user_id)})}"}


@pytest.fixture(scope='module', autouse=True)
def setup_db():
    seed_database()

def test_articles_list():
    resp = client.get('/api/articles?sort_by=latest', headers=_h(1))
    assert resp.status_code == 200
    articles = resp.json()
    assert len(articles) >= 3
    assert 'title' in articles[0]
    assert 'excerpt' in articles[0]
    assert 'author_name' in articles[0]

def test_article_detail_and_views():
    resp1 = client.get('/api/articles/1', headers=_h(1))
    assert resp1.status_code == 200
    data1 = resp1.json()
    initial_views = data1['views_count']

    resp2 = client.get('/api/articles/1', headers=_h(1))
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2['views_count'] == initial_views + 1

def test_article_like_toggle():
    resp = client.post('/api/articles/1/like?viewer_id=1', headers=_h(1))
    assert resp.status_code == 200
    result = resp.json()
    first_liked = result['has_liked']

    resp2 = client.post('/api/articles/1/like?viewer_id=1', headers=_h(1))
    assert resp2.status_code == 200
    result2 = resp2.json()
    assert result2['has_liked'] == (not first_liked)


def test_article_crud_flow():
    create_payload = {
        'title': 'テスト用技術記事タイトル',
        'content': '# テスト記事\n\nこれは自動テスト用の本文です。',
        'skill_id': 1,
        'is_published': True,
    }
    create_resp = client.post('/api/articles?viewer_id=1', json=create_payload, headers=_h(1))
    assert create_resp.status_code == 200
    created = create_resp.json()
    article_id = created['id']
    assert created['title'] == create_payload['title']

    update_payload = {
        'title': '更新されたテスト用技術記事タイトル',
        'is_published': False,
    }
    update_resp = client.put(f'/api/articles/{article_id}?viewer_id=1', json=update_payload, headers=_h(1))
    assert update_resp.status_code == 200
    updated = update_resp.json()
    assert updated['title'] == update_payload['title']

    delete_resp = client.delete(f'/api/articles/{article_id}?viewer_id=1', headers=_h(1))
    assert delete_resp.status_code == 200

def test_snippets_crud_flow():
    list_resp = client.get('/api/snippets', headers=_h(1))
    assert list_resp.status_code == 200
    snippets = list_resp.json()
    assert len(snippets) >= 4

    create_payload = {
        'title': 'テスト用スニペット',
        'description': 'テスト用説明文',
        'filename': 'test_script.sh',
        'language': 'bash',
        'code_content': '#!/bin/bash\necho test',
        'is_public': True,
    }
    create_resp = client.post('/api/snippets?viewer_id=1', json=create_payload, headers=_h(1))
    assert create_resp.status_code == 200
    created = create_resp.json()
    snippet_id = created['id']
    assert created['title'] == create_payload['title']

    delete_resp = client.delete(f'/api/snippets/{snippet_id}?viewer_id=1', headers=_h(1))
    assert delete_resp.status_code == 200


def test_article_tags_and_ranking_and_contributor_badge():
    # 1. ランキング取得
    ranking_resp = client.get('/api/articles/ranking?limit=5', headers=_h(1))
    assert ranking_resp.status_code == 200
    ranking = ranking_resp.json()
    assert len(ranking) > 0
    assert 'score' in ranking[0]
    assert 'title' in ranking[0]
    assert ranking[0]['score'] >= (ranking[1]['score'] if len(ranking) > 1 else 0)

    # 2. タグ集計取得
    tags_resp = client.get('/api/articles/tags', headers=_h(1))
    assert tags_resp.status_code == 200
    tags_data = tags_resp.json()
    assert len(tags_data) > 0
    assert 'tag' in tags_data[0]
    assert 'count' in tags_data[0]

    # 3. タグ絞り込み検索
    first_tag = tags_data[0]['tag']
    filter_resp = client.get(f'/api/articles?tag={first_tag}', headers=_h(1))
    assert filter_resp.status_code == 200
    filtered_articles = filter_resp.json()
    assert len(filtered_articles) > 0
    for a in filtered_articles:
        assert first_tag in a['tags']

    # 4. 執筆者貢献度バッジ
    badge_resp = client.get('/api/articles/badge/1', headers=_h(1))
    assert badge_resp.status_code == 200
    badge_data = badge_resp.json()
    assert 'tier' in badge_data
    assert 'label' in badge_data
    assert badge_data['tier'] in ['rookie', 'specialist', 'evangelist', 'none']

    # 5. 複数タグ付き記事作成・更新
    article_with_tags_payload = {
        'title': 'テストタグ付き記事',
        'content': '本文コンテンツです。',
        'skill_id': 1,
        'tags': ['React', 'Next.js', 'TypeScript'],
        'is_published': True,
    }
    create_resp = client.post('/api/articles?viewer_id=1', json=article_with_tags_payload, headers=_h(1))
    assert create_resp.status_code == 200
    created = create_resp.json()
    assert 'React' in created['tags']
    assert 'TypeScript' in created['tags']
    art_id = created['id']

    # 更新
    update_tags_payload = {
        'tags': ['Vue', 'Vite'],
    }
    update_resp = client.put(f'/api/articles/{art_id}?viewer_id=1', json=update_tags_payload, headers=_h(1))
    assert update_resp.status_code == 200
    updated = update_resp.json()
    assert 'Vue' in updated['tags']
    assert 'React' not in updated['tags']

    # クリーンアップ
    client.delete(f'/api/articles/{art_id}?viewer_id=1', headers=_h(1))


def test_study_event_completion_workflow():
    # イベント作成（skill_id=1 を指定）
    from datetime import timedelta
    from app.core.time import utc_now
    start = (utc_now() + timedelta(days=1)).isoformat()
    end = (utc_now() + timedelta(days=1, hours=2)).isoformat()
    event_payload = {
        'title': 'スキル加点テスト勉強会',
        'description': '登壇+2pt/参加+1ptの検証勉強会',
        'event_type': 'study',
        'start_time': start,
        'end_time': end,
        'location_type': 'online',
        'skill_id': 1,
    }
    ev_resp = client.post('/api/study-events?viewer_id=1', json=event_payload, headers=_h(1))
    assert ev_resp.status_code == 200
    event_data = ev_resp.json()
    event_id = event_data['id']
    assert event_data['status'] == 'upcoming'

    # ユーザー2（佐藤 次郎）が参加登録
    part_resp = client.post(f'/api/study-events/{event_id}/participate?viewer_id=2', headers=_h(2))
    assert part_resp.status_code == 200
    assert part_resp.json()['is_participating'] is True

    # 主催者（ユーザー1）が開催完了を実行
    complete_resp = client.post(f'/api/study-events/{event_id}/complete?viewer_id=1', headers=_h(1))
    assert complete_resp.status_code == 200
    comp_result = complete_resp.json()
    assert comp_result['status'] == 'completed'
    assert comp_result['organizer_points_added'] == 2
    assert comp_result['participant_points_added'] == 1
    assert comp_result['badge_awarded_to_organizer'] == '勉強会スピーカー'

    # 重複完了はエラー(400)になること
    dupe_resp = client.post(f'/api/study-events/{event_id}/complete?viewer_id=1', headers=_h(1))
    assert dupe_resp.status_code == 400

    # イベント詳細でステータスが completed になっていること
    detail_resp = client.get(f'/api/study-events/{event_id}', headers=_h(1))
    assert detail_resp.status_code == 200
    assert detail_resp.json()['status'] == 'completed'

