import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app import models

client = TestClient(app)


@pytest.fixture(scope="module")
def auth_headers():
    login_res = client.post('/api/auth/login', json={'email': 'yamada@example.com', 'password': 'password123'})
    assert login_res.status_code == 200
    token = login_res.json()['access_token']
    user_id = login_res.json()['user']['id']

    # テスト開始前にユーザーのブックマークをクリーンアップ
    db = SessionLocal()
    db.query(models.UserBookmark).filter(models.UserBookmark.user_id == user_id).delete()
    db.commit()
    db.close()

    yield {'Authorization': f'Bearer {token}'}

    # テスト終了後にもクリーンアップ
    db = SessionLocal()
    db.query(models.UserBookmark).filter(models.UserBookmark.user_id == user_id).delete()
    db.commit()
    db.close()


def test_toggle_article_bookmark(auth_headers):
    articles_res = client.get('/api/articles', headers=auth_headers)
    assert articles_res.status_code == 200
    articles = articles_res.json()
    assert len(articles) > 0
    article_id = articles[0]['id']

    # 1. ブックマーク登録
    res1 = client.post('/api/bookmarks/toggle', json={'target_type': 'article', 'target_id': article_id}, headers=auth_headers)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1['target_type'] == 'article'
    assert data1['target_id'] == article_id
    assert data1['has_bookmarked'] is True

    # 記事一覧で has_bookmarked が True
    articles_after = client.get('/api/articles', headers=auth_headers).json()
    target_art = next(a for a in articles_after if a['id'] == article_id)
    assert target_art['has_bookmarked'] is True

    # 記事詳細で has_bookmarked が True
    detail_res = client.get(f'/api/articles/{article_id}', headers=auth_headers)
    assert detail_res.status_code == 200
    assert detail_res.json()['has_bookmarked'] is True

    # 2. ブックマーク解除
    res2 = client.post('/api/bookmarks/toggle', json={'target_type': 'article', 'target_id': article_id}, headers=auth_headers)
    assert res2.status_code == 200
    assert res2.json()['has_bookmarked'] is False

    # 記事詳細で has_bookmarked が False
    detail_res2 = client.get(f'/api/articles/{article_id}', headers=auth_headers)
    assert detail_res2.status_code == 200
    assert detail_res2.json()['has_bookmarked'] is False


def test_toggle_snippet_bookmark(auth_headers):
    snippets_res = client.get('/api/snippets', headers=auth_headers)
    assert snippets_res.status_code == 200
    snippets = snippets_res.json()
    assert len(snippets) > 0
    snippet_id = snippets[0]['id']

    # 1. ブックマーク登録
    res1 = client.post('/api/bookmarks/toggle', json={'target_type': 'snippet', 'target_id': snippet_id}, headers=auth_headers)
    assert res1.status_code == 200
    assert res1.json()['has_bookmarked'] is True

    snippets_after = client.get('/api/snippets', headers=auth_headers).json()
    target_snip = next(s for s in snippets_after if s['id'] == snippet_id)
    assert target_snip['has_bookmarked'] is True

    res2 = client.post('/api/bookmarks/toggle', json={'target_type': 'snippet', 'target_id': snippet_id}, headers=auth_headers)
    assert res2.status_code == 200
    assert res2.json()['has_bookmarked'] is False


def test_get_bookmarks_list_and_filter(auth_headers):
    articles = client.get('/api/articles', headers=auth_headers).json()
    snippets = client.get('/api/snippets', headers=auth_headers).json()
    assert len(articles) > 0
    assert len(snippets) > 0

    art_id = articles[0]['id']
    snip_id = snippets[0]['id']

    # 登録確認（すでに登録されていた場合は再度toggleしてTrueにする）
    all_bms = client.get('/api/bookmarks', headers=auth_headers).json()
    has_art = any(b['target_type'] == 'article' and b['target_id'] == art_id for b in all_bms['bookmarks'])
    has_snip = any(b['target_type'] == 'snippet' and b['target_id'] == snip_id for b in all_bms['bookmarks'])

    if not has_art:
        client.post('/api/bookmarks/toggle', json={'target_type': 'article', 'target_id': art_id}, headers=auth_headers)
    if not has_snip:
        client.post('/api/bookmarks/toggle', json={'target_type': 'snippet', 'target_id': snip_id}, headers=auth_headers)

    # 全体取得
    bms_res = client.get('/api/bookmarks', headers=auth_headers)
    assert bms_res.status_code == 200
    data = bms_res.json()
    assert data['total_count'] >= 2
    types = [b['target_type'] for b in data['bookmarks']]
    assert 'article' in types
    assert 'snippet' in types

    # 記事フィルタ
    art_filter_res = client.get('/api/bookmarks?target_type=article', headers=auth_headers)
    assert art_filter_res.status_code == 200
    art_bms = art_filter_res.json()['bookmarks']
    assert all(b['target_type'] == 'article' for b in art_bms)
    assert any(b['target_id'] == art_id for b in art_bms)

    # スニペットフィルタ
    snip_filter_res = client.get('/api/bookmarks?target_type=snippet', headers=auth_headers)
    assert snip_filter_res.status_code == 200
    snip_bms = snip_filter_res.json()['bookmarks']
    assert all(b['target_type'] == 'snippet' for b in snip_bms)
    assert any(b['target_id'] == snip_id for b in snip_bms)


def test_invalid_bookmark_requests(auth_headers):
    bad_type_res = client.post('/api/bookmarks/toggle', json={'target_type': 'unknown', 'target_id': 1}, headers=auth_headers)
    assert bad_type_res.status_code == 400

    not_found_res = client.post('/api/bookmarks/toggle', json={'target_type': 'article', 'target_id': 999999}, headers=auth_headers)
    assert not_found_res.status_code == 404
