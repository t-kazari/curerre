from datetime import timedelta
from fastapi.testclient import TestClient

from app import auth, models
from app.core.time import utc_now
from app.database import SessionLocal
from app.main import app

client = TestClient(app)


def _login(email: str) -> tuple[dict, dict]:
    res = client.post("/api/auth/login", json={"email": email, "password": "password123"})
    assert res.status_code == 200, res.text
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


def test_pat_lifecycle_limits_and_security():
    """PAT の発行・1〜365日バリデーション・平文1回表示・5本上限・失効・期限切れを検証"""
    sato_headers, sato = _login("sato@example.com")
    created_ids = []

    try:
        # 1. 無期限(0日) / 366日超は拒否されること
        bad_zero = client.post(
            "/api/mcp/tokens",
            headers=sato_headers,
            json={"name": "Invalid Zero", "expires_in_days": 0},
        )
        assert bad_zero.status_code == 400

        bad_over = client.post(
            "/api/mcp/tokens",
            headers=sato_headers,
            json={"name": "Invalid Over", "expires_in_days": 366},
        )
        assert bad_over.status_code == 400

        # 2. 5本まで発行可能（6本目は 400）
        plain_tokens = []
        for idx in range(5):
            r = client.post(
                "/api/mcp/tokens",
                headers=sato_headers,
                json={"name": f"Pytest Token {idx}", "expires_in_days": 90},
            )
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["plain_token"].startswith("currere_pat_")
            assert body["token"]["is_active"] is True
            assert body["token"]["token_prefix"] == body["plain_token"][:20]
            created_ids.append(body["token"]["id"])
            plain_tokens.append(body["plain_token"])

        r_limit = client.post(
            "/api/mcp/tokens",
            headers=sato_headers,
            json={"name": "Token 6th", "expires_in_days": 30},
        )
        assert r_limit.status_code == 400

        # 3. 一覧取得では平文が含まれず、接続先URLが返ること
        list_res = client.get("/api/mcp/tokens", headers=sato_headers)
        assert list_res.status_code == 200
        list_body = list_res.json()
        assert list_body["mcp_endpoint_url"].endswith("/mcp")
        assert all("plain_token" not in t for t in list_body["tokens"])

        # 4. 有効PATで verify 成功
        pat_headers = {"Authorization": f"Bearer {plain_tokens[0]}"}
        verify_ok = client.get("/api/mcp/tools/verify", headers=pat_headers)
        assert verify_ok.status_code == 200
        assert verify_ok.json()["user_id"] == sato["id"]

        # 5. 失効後は 401
        rev_res = client.delete(f"/api/mcp/tokens/{created_ids[0]}", headers=sato_headers)
        assert rev_res.status_code == 200
        verify_revoked = client.get("/api/mcp/tools/verify", headers=pat_headers)
        assert verify_revoked.status_code == 401

        # 6. 期限切れトークンは 401
        db = SessionLocal()
        try:
            row = db.query(models.UserApiToken).filter(models.UserApiToken.id == created_ids[1]).first()
            row.expires_at = utc_now() - timedelta(minutes=5)
            db.commit()
        finally:
            db.close()

        verify_expired = client.get(
            "/api/mcp/tools/verify",
            headers={"Authorization": f"Bearer {plain_tokens[1]}"},
        )
        assert verify_expired.status_code == 401

        # 7. 無効・形式外トークンは 401
        assert client.get("/api/mcp/tools/verify").status_code == 401
        assert (
            client.get("/api/mcp/tools/verify", headers={"Authorization": "Bearer invalid_xyz"}).status_code
            == 401
        )
    finally:
        db = SessionLocal()
        try:
            if created_ids:
                db.query(models.UserApiToken).filter(models.UserApiToken.id.in_(created_ids)).delete(
                    synchronize_session=False
                )
                db.commit()
        finally:
            db.close()


def test_mcp_draft_guards_rbac_and_admin_review_flow():
    """MCP 下書き強制・他者/公開済保護・CMS権限・承認者統合レビュー・公開通知を検証"""
    sato_headers, sato = _login("sato@example.com")  # general
    creator_headers, creator = _login("creator@example.com")  # creator
    yamada_headers, yamada = _login("yamada@example.com")  # manager

    created_token_ids = []
    created_article_ids = []
    created_snippet_ids = []
    created_course_ids = []

    try:
        t_sato = client.post(
            "/api/mcp/tokens",
            headers=sato_headers,
            json={"name": "Sato PAT", "expires_in_days": 30},
        ).json()
        created_token_ids.append(t_sato["token"]["id"])
        sato_pat = {"Authorization": f"Bearer {t_sato['plain_token']}"}

        t_creator = client.post(
            "/api/mcp/tokens",
            headers=creator_headers,
            json={"name": "Creator PAT", "expires_in_days": 30},
        ).json()
        created_token_ids.append(t_creator["token"]["id"])
        creator_pat = {"Authorization": f"Bearer {t_creator['plain_token']}"}

        # 1. 記事下書き作成（is_published=True を混ぜても無視され必ず False になる）
        art_res = client.post(
            "/api/mcp/tools/articles/draft",
            headers=sato_pat,
            json={
                "title": "MCPテスト下書き記事",
                "content": "テスト本文",
                "tags": ["FastMCP"],
                "is_published": True,
            },
        )
        assert art_res.status_code == 200, art_res.text
        art_data = art_res.json()
        assert art_data["is_published"] is False
        article_id = art_data["id"]
        created_article_ids.append(article_id)

        # 下書き記事は mcp_search_articles に露出しない
        search_art = client.get("/api/mcp/tools/articles?query=MCPテスト下書き記事", headers=creator_pat)
        assert search_art.status_code == 200
        assert all(a["id"] != article_id for a in search_art.json())

        # 他者 (creator) は sato の下書き記事を MCP 経由で閲覧も更新も 403
        assert client.get(f"/api/mcp/tools/articles/{article_id}", headers=creator_pat).status_code == 403
        assert (
            client.put(
                f"/api/mcp/tools/articles/{article_id}/draft",
                headers=creator_pat,
                json={"title": "乗っ取り更新"},
            ).status_code
            == 403
        )

        # 本人 (sato) は自分の下書きを更新できる（更新後も is_published=False）
        upd_art = client.put(
            f"/api/mcp/tools/articles/{article_id}/draft",
            headers=sato_pat,
            json={"title": "MCPテスト下書き記事v2"},
        )
        assert upd_art.status_code == 200
        assert upd_art.json()["is_published"] is False

        # 2. スニペット下書き作成（is_public=False 強制）＆隙間修正検証
        snp_res = client.post(
            "/api/mcp/tools/snippets/draft",
            headers=sato_pat,
            json={
                "title": "MCP非公開スニペット",
                "filename": "sample.py",
                "language": "python",
                "code_content": "print('hello')",
                "is_public": True,
            },
        )
        assert snp_res.status_code == 200
        snippet_id = snp_res.json()["id"]
        assert snp_res.json()["is_public"] is False
        created_snippet_ids.append(snippet_id)

        # 他者 (creator) が Web API で author_id=sato を指定しても非公開スニペットが見えないこと
        web_snp = client.get(f"/api/snippets?author_id={sato['id']}&viewer_id={creator['id']}", headers=creator_headers)
        assert web_snp.status_code == 200
        assert all(s["id"] != snippet_id for s in web_snp.json())

        # 3. コース作成権限（general は 403、creator は 200 で下書き＋単元＋クイズ作成可）
        general_course = client.post(
            "/api/mcp/tools/courses/draft",
            headers=sato_pat,
            json={"title": "General Denied Course"},
        )
        assert general_course.status_code == 403

        crs_res = client.post(
            "/api/mcp/tools/courses/draft",
            headers=creator_pat,
            json={"title": "MCPテスト下書きコース", "description": "FastMCP連携で作った案"},
        )
        assert crs_res.status_code == 200, crs_res.text
        course_id = crs_res.json()["id"]
        assert crs_res.json()["is_published"] is False
        created_course_ids.append(course_id)

        les_res = client.post(
            f"/api/mcp/tools/courses/{course_id}/lessons/draft",
            headers=creator_pat,
            json={"title": "単元1", "content_body": "# はじめに"},
        )
        assert les_res.status_code == 200
        assert les_res.json()["course_is_published"] is False
        lesson_id = les_res.json()["id"]

        # 単元確認テスト下書き（単一 + 複数選択、必須）の作成
        lquiz_res = client.put(
            f"/api/mcp/tools/lessons/{lesson_id}/quiz/draft",
            headers=creator_pat,
            json={
                "title": "単元1確認テスト",
                "passing_percentage": 80,
                "is_required": True,
                "questions": [
                    {
                        "question_text": "単一選択テスト",
                        "question_type": "single",
                        "choices": [
                            {"choice_text": "正解A", "is_correct": True},
                            {"choice_text": "不正解B", "is_correct": False},
                        ],
                    },
                    {
                        "question_text": "複数選択テスト",
                        "question_type": "multiple",
                        "choices": [
                            {"choice_text": "正解1", "is_correct": True},
                            {"choice_text": "正解2", "is_correct": True},
                            {"choice_text": "不正解3", "is_correct": False},
                        ],
                    },
                ],
            },
        )
        assert lquiz_res.status_code == 200, lquiz_res.text
        lquiz_json = lquiz_res.json()
        assert lquiz_json["course_is_published"] is False
        assert lquiz_json["is_required"] is True
        assert lquiz_json["questions_count"] == 2
        created_quiz_id = lquiz_json["quiz_id"]

        # 更新時に親 quiz_id が維持され、is_required を任意へ変更できること
        lquiz_upd = client.put(
            f"/api/mcp/tools/lessons/{lesson_id}/quiz/draft",
            headers=creator_pat,
            json={
                "title": "単元1確認テスト（更新）",
                "passing_percentage": 100,
                "is_required": False,
                "questions": [
                    {
                        "question_text": "更新後設問",
                        "question_type": "multiple",
                        "choices": [
                            {"choice_text": "A", "is_correct": True},
                            {"choice_text": "B", "is_correct": True},
                        ],
                    }
                ],
            },
        )
        assert lquiz_upd.status_code == 200
        assert lquiz_upd.json()["quiz_id"] == created_quiz_id
        assert lquiz_upd.json()["is_required"] is False

        # 本人の下書きコース詳細には lesson_quiz の設問・正解が含まれること
        own_course_detail = client.get(
            f"/api/mcp/tools/courses/{course_id}",
            headers=creator_pat,
        )
        assert own_course_detail.status_code == 200
        own_lesson = own_course_detail.json()["lessons"][0]
        assert own_lesson["has_quiz"] is True
        assert own_lesson["quiz_is_required"] is False
        assert own_lesson["quiz_question_count"] == 1
        assert "lesson_quiz" in own_lesson
        assert own_lesson["lesson_quiz"]["questions"][0]["question_type"] == "multiple"

        # 権限なし（一般社員・非メンター）からの単元確認テスト作成は 403
        assert (
            client.put(
                f"/api/mcp/tools/lessons/{lesson_id}/quiz/draft",
                headers=sato_pat,
                json={
                    "title": "不正作成",
                    "questions": [
                        {
                            "question_text": "Q",
                            "choices": [
                                {"choice_text": "A", "is_correct": True},
                                {"choice_text": "B", "is_correct": False},
                            ],
                        }
                    ],
                },
            ).status_code
            == 403
        )

        # 公開済みコースの単元に対する編集は 403、詳細取得でも正解漏洩なし
        db_pub = SessionLocal()
        try:
            pub_course = (
                db_pub.query(models.Course)
                .filter(models.Course.is_published == True, models.Course.is_archived == False)
                .first()
            )
            pub_lesson = (
                db_pub.query(models.Lesson)
                .filter(models.Lesson.course_id == pub_course.id)
                .first()
            )
            pub_course_id = pub_course.id
            pub_lesson_id = pub_lesson.id
        finally:
            db_pub.close()

        assert (
            client.put(
                f"/api/mcp/tools/lessons/{pub_lesson_id}/quiz/draft",
                headers=creator_pat,
                json={
                    "title": "公開済み改変試み",
                    "questions": [
                        {
                            "question_text": "Q",
                            "choices": [
                                {"choice_text": "A", "is_correct": True},
                                {"choice_text": "B", "is_correct": False},
                            ],
                        }
                    ],
                },
            ).status_code
            == 403
        )

        pub_detail = client.get(
            f"/api/mcp/tools/courses/{pub_course_id}",
            headers=sato_pat,
        )
        assert pub_detail.status_code == 200
        for ls in pub_detail.json()["lessons"]:
            assert "lesson_quiz" not in ls

        # 他者（creator以外でCMS権限あり）が他人の下書きコース単元を編集しようとすると 403
        yamada_tok = client.post("/api/mcp/tokens", headers=yamada_headers, json={"name": "yamada-mcp"})
        assert yamada_tok.status_code == 200
        created_token_ids.append(yamada_tok.json()["token"]["id"])
        yamada_pat = {"Authorization": f"Bearer {yamada_tok.json()['plain_token']}"}
        assert (
            client.put(
                f"/api/mcp/tools/lessons/{lesson_id}/quiz/draft",
                headers=yamada_pat,
                json={
                    "title": "他者編集試み",
                    "questions": [
                        {
                            "question_text": "Q",
                            "choices": [
                                {"choice_text": "A", "is_correct": True},
                                {"choice_text": "B", "is_correct": False},
                            ],
                        }
                    ],
                },
            ).status_code
            == 403
        )

        quiz_res = client.put(
            f"/api/mcp/tools/courses/{course_id}/quiz/draft",
            headers=creator_pat,
            json={
                "title": "修了クイズ",
                "passing_percentage": 80,
                "questions": [
                    {
                        "question_text": "FastMCPの役割は？",
                        "choices": [
                            {"choice_text": "MCPサーバ構築", "is_correct": True},
                            {"choice_text": "画像圧縮のみ", "is_correct": False},
                        ],
                    }
                ],
            },
        )
        assert quiz_res.status_code == 200
        assert quiz_res.json()["course_is_published"] is False

        # list_my_drafts に自分が作ったものが含まれること
        my_drafts = client.get("/api/mcp/tools/my-drafts", headers=sato_pat).json()
        assert any(a["id"] == article_id for a in my_drafts["articles"])
        assert any(s["id"] == snippet_id for s in my_drafts["snippets"])

        # 4. 承認者（manager: yamada）向け統合レビュー & 公開フロー
        # general は 403
        assert client.get("/api/admin/drafts", headers=sato_headers).status_code == 403

        admin_drafts = client.get("/api/admin/drafts", headers=yamada_headers).json()
        assert any(a["id"] == article_id for a in admin_drafts["articles"])
        assert any(s["id"] == snippet_id for s in admin_drafts["snippets"])
        assert any(c["id"] == course_id for c in admin_drafts["courses"])

        # yamada の next-actions にも pending_drafts_count が含まれること
        na = client.get("/api/users/me/next-actions", headers=yamada_headers).json()
        assert na["role_summary"]["pending_drafts_count"] >= 3

        # 承認者 (yamada) は下書き記事詳細を閲覧でき、閲覧数は増えないこと
        prev_art = client.get(f"/api/articles/{article_id}", headers=yamada_headers)
        assert prev_art.status_code == 200
        assert prev_art.json()["views_count"] == 0

        # 承認者 (yamada) が記事＆スニペットを本公開
        pub_art = client.patch(
            f"/api/articles/{article_id}/publish",
            headers=yamada_headers,
            json={"is_published": True},
        )
        assert pub_art.status_code == 200
        assert pub_art.json()["is_published"] is True

        pub_snp = client.patch(
            f"/api/snippets/{snippet_id}/publish",
            headers=yamada_headers,
            json={"is_public": True},
        )
        assert pub_snp.status_code == 200
        assert pub_snp.json()["is_public"] is True

        # 公開済みになった記事・スニペットは作成者本人でも MCP 経由では更新不可 (403)
        assert (
            client.put(
                f"/api/mcp/tools/articles/{article_id}/draft",
                headers=sato_pat,
                json={"title": "公開後変更試み"},
            ).status_code
            == 403
        )
        assert (
            client.put(
                f"/api/mcp/tools/snippets/{snippet_id}/draft",
                headers=sato_pat,
                json={"title": "公開後変更試み"},
            ).status_code
            == 403
        )

        # 監査ログと作成者通知が記録されていること
        db = SessionLocal()
        try:
            mcp_logs = (
                db.query(models.AuditLog)
                .filter(models.AuditLog.action.in_(["MCP_CREATE_ARTICLE_DRAFT", "APPROVE_PUBLISH_ARTICLE"]))
                .all()
            )
            assert len(mcp_logs) >= 2
            notif = (
                db.query(models.UserNotification)
                .filter(
                    models.UserNotification.user_id == sato["id"],
                    models.UserNotification.notification_type == "article_published",
                )
                .first()
            )
            assert notif is not None
        finally:
            db.close()
    finally:
        db = SessionLocal()
        try:
            if created_article_ids:
                db.query(models.Article).filter(models.Article.id.in_(created_article_ids)).delete(
                    synchronize_session=False
                )
            if created_snippet_ids:
                db.query(models.CodeSnippet).filter(models.CodeSnippet.id.in_(created_snippet_ids)).delete(
                    synchronize_session=False
                )
            for cid in created_course_ids:
                c_obj = db.query(models.Course).filter(models.Course.id == cid).first()
                if c_obj:
                    db.delete(c_obj)
            if created_token_ids:
                db.query(models.UserApiToken).filter(models.UserApiToken.id.in_(created_token_ids)).delete(
                    synchronize_session=False
                )
            db.query(models.UserNotification).filter(
                models.UserNotification.user_id == sato["id"],
                models.UserNotification.notification_type.in_(["article_published", "snippet_published"]),
            ).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


def test_mcp_track_draft_rbac_ordering_and_guards():
    """MCP ラーニングトラック下書きの権限(manager/adminのみ)・順序編成・公開済遮断・重複/404・list_my_drafts連携を検証"""
    sato_headers, _ = _login("sato@example.com")  # general
    creator_headers, _ = _login("creator@example.com")  # creator
    yamada_headers, _ = _login("yamada@example.com")  # manager

    created_token_ids = []
    created_track_ids = []
    created_course_ids = []

    try:
        t_sato = client.post(
            "/api/mcp/tokens",
            headers=sato_headers,
            json={"name": "Sato Track PAT", "expires_in_days": 30},
        ).json()
        created_token_ids.append(t_sato["token"]["id"])
        sato_pat = {"Authorization": f"Bearer {t_sato['plain_token']}"}

        t_creator = client.post(
            "/api/mcp/tokens",
            headers=creator_headers,
            json={"name": "Creator Track PAT", "expires_in_days": 30},
        ).json()
        created_token_ids.append(t_creator["token"]["id"])
        creator_pat = {"Authorization": f"Bearer {t_creator['plain_token']}"}

        t_yamada = client.post(
            "/api/mcp/tokens",
            headers=yamada_headers,
            json={"name": "Yamada Track PAT", "expires_in_days": 30},
        ).json()
        created_token_ids.append(t_yamada["token"]["id"])
        yamada_pat = {"Authorization": f"Bearer {t_yamada['plain_token']}"}

        # テスト用コースを2件作成（順序編成・重複除去・置換検証用）
        c1 = client.post(
            "/api/mcp/tools/courses/draft",
            headers=yamada_pat,
            json={"title": "MCPトラック検証コースA"},
        )
        assert c1.status_code == 200, c1.text
        c1_id = c1.json()["id"]
        created_course_ids.append(c1_id)

        c2 = client.post(
            "/api/mcp/tools/courses/draft",
            headers=yamada_pat,
            json={"title": "MCPトラック検証コースB"},
        )
        assert c2.status_code == 200, c2.text
        c2_id = c2.json()["id"]
        created_course_ids.append(c2_id)

        # 1. general / creator は作成・更新とも 403
        assert (
            client.post(
                "/api/mcp/tools/tracks/draft",
                headers=sato_pat,
                json={"title": "General Denied Track"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/mcp/tools/tracks/draft",
                headers=creator_pat,
                json={"title": "Creator Denied Track"},
            ).status_code
            == 403
        )

        # 2. バリデーション（空タイトル 400、存在しない target_job_type_id 404、存在しない course_id 404）
        assert (
            client.post(
                "/api/mcp/tools/tracks/draft",
                headers=yamada_pat,
                json={"title": "   "},
            ).status_code
            == 400
        )
        assert (
            client.post(
                "/api/mcp/tools/tracks/draft",
                headers=yamada_pat,
                json={"title": "不正職種トラック", "target_job_type_id": 999999},
            ).status_code
            == 404
        )
        assert (
            client.post(
                "/api/mcp/tools/tracks/draft",
                headers=yamada_pat,
                json={"title": "不正コーストラック", "course_ids": [c1_id, 999999]},
            ).status_code
            == 404
        )

        # 3. 正常系: manager が作成（is_published=True 混入時も False 強制・course_ids 重複除去＆順序保持）
        create_res = client.post(
            "/api/mcp/tools/tracks/draft",
            headers=yamada_pat,
            json={
                "title": "MCPテスト下書きトラック1",
                "description": "トラック説明",
                "icon_name": "cloud",
                "sort_order": 5,
                "course_ids": [c2_id, c1_id, c2_id],
                "is_published": True,
            },
        )
        assert create_res.status_code == 200, create_res.text
        created = create_res.json()
        track_id = created["id"]
        created_track_ids.append(track_id)
        assert created["is_published"] is False
        assert created["status"] == "draft"
        assert created["courses_count"] == 2
        assert created["course_ids"] == [c2_id, c1_id]
        assert created["review_path"] == "/admin/courses?tab=tracks"

        # 公開検索には露出しない
        pub_search = client.get("/api/mcp/tools/courses", headers=yamada_pat).json()
        assert all(t["id"] != track_id for t in pub_search["tracks"])

        # 重複タイトルは 409
        dup_res = client.post(
            "/api/mcp/tools/tracks/draft",
            headers=yamada_pat,
            json={"title": "MCPテスト下書きトラック1"},
        )
        assert dup_res.status_code == 409

        # 2件目の下書きトラック（更新時の重複タイトルチェック用）
        create_res2 = client.post(
            "/api/mcp/tools/tracks/draft",
            headers=yamada_pat,
            json={"title": "MCPテスト下書きトラック2"},
        )
        assert create_res2.status_code == 200
        track2_id = create_res2.json()["id"]
        created_track_ids.append(track2_id)

        # 4. list_my_drafts の tracks 返却（manager は含む、creator/general は空配列）
        yamada_drafts = client.get("/api/mcp/tools/my-drafts", headers=yamada_pat).json()
        assert "tracks" in yamada_drafts
        matched = [t for t in yamada_drafts["tracks"] if t["id"] == track_id]
        assert len(matched) == 1
        assert matched[0]["is_published"] is False
        assert matched[0]["courses_count"] == 2
        assert matched[0]["review_path"] == "/admin/courses?tab=tracks"

        creator_drafts = client.get("/api/mcp/tools/my-drafts", headers=creator_pat).json()
        assert creator_drafts["tracks"] == []
        sato_drafts = client.get("/api/mcp/tools/my-drafts", headers=sato_pat).json()
        assert sato_drafts["tracks"] == []

        # 5. 更新権限・異常系（general/creator 403、未存在 404、重複タイトル 409、不正 course_id 404）
        assert (
            client.put(
                f"/api/mcp/tools/tracks/{track_id}/draft",
                headers=creator_pat,
                json={"title": "乗っ取り"},
            ).status_code
            == 403
        )
        assert (
            client.put(
                f"/api/mcp/tools/tracks/{track_id}/draft",
                headers=sato_pat,
                json={"title": "乗っ取り"},
            ).status_code
            == 403
        )
        assert (
            client.put(
                "/api/mcp/tools/tracks/999999/draft",
                headers=yamada_pat,
                json={"title": "未存在"},
            ).status_code
            == 404
        )
        assert (
            client.put(
                f"/api/mcp/tools/tracks/{track2_id}/draft",
                headers=yamada_pat,
                json={"title": "MCPテスト下書きトラック1"},
            ).status_code
            == 409
        )
        assert (
            client.put(
                f"/api/mcp/tools/tracks/{track_id}/draft",
                headers=yamada_pat,
                json={"course_ids": [999999]},
            ).status_code
            == 404
        )

        # 6. 正常系: 更新（course_ids を順序置換＆重複除去・is_published=True 混入時も False 強制）
        upd_res = client.put(
            f"/api/mcp/tools/tracks/{track_id}/draft",
            headers=yamada_pat,
            json={
                "title": "MCPテスト下書きトラック1改",
                "course_ids": [c1_id, c2_id, c1_id],
                "is_published": True,
            },
        )
        assert upd_res.status_code == 200, upd_res.text
        upd_json = upd_res.json()
        assert upd_json["title"] == "MCPテスト下書きトラック1改"
        assert upd_json["is_published"] is False
        assert upd_json["courses_count"] == 2
        assert upd_json["course_ids"] == [c1_id, c2_id]
        assert upd_json["review_path"] == "/admin/courses?tab=tracks"

        # DB上の sort_order が 1, 2 で保存され、孤児レコードが残っていないこと
        db = SessionLocal()
        try:
            assocs = (
                db.query(models.LearningTrackCourse)
                .filter(models.LearningTrackCourse.track_id == track_id)
                .order_by(models.LearningTrackCourse.sort_order.asc())
                .all()
            )
            assert [(a.course_id, a.sort_order) for a in assocs] == [(c1_id, 1), (c2_id, 2)]

            logs = (
                db.query(models.AuditLog)
                .filter(
                    models.AuditLog.action.in_(["MCP_CREATE_TRACK_DRAFT", "MCP_UPDATE_TRACK_DRAFT"]),
                    models.AuditLog.target_id == track_id,
                )
                .all()
            )
            assert {lg.action for lg in logs} == {"MCP_CREATE_TRACK_DRAFT", "MCP_UPDATE_TRACK_DRAFT"}
        finally:
            db.close()

        # 7. 公開済みトラックへの更新は 403 で遮断
        db_pub = SessionLocal()
        try:
            pub_track = (
                db_pub.query(models.LearningTrack)
                .filter(models.LearningTrack.is_published == True)
                .first()
            )
            pub_track_id = pub_track.id
        finally:
            db_pub.close()

        assert (
            client.put(
                f"/api/mcp/tools/tracks/{pub_track_id}/draft",
                headers=yamada_pat,
                json={"title": "公開済み改変試み"},
            ).status_code
            == 403
        )
    finally:
        db = SessionLocal()
        try:
            for tid in created_track_ids:
                t_obj = db.query(models.LearningTrack).filter(models.LearningTrack.id == tid).first()
                if t_obj:
                    db.delete(t_obj)
            for cid in created_course_ids:
                c_obj = db.query(models.Course).filter(models.Course.id == cid).first()
                if c_obj:
                    db.delete(c_obj)
            if created_token_ids:
                db.query(models.UserApiToken).filter(models.UserApiToken.id.in_(created_token_ids)).delete(
                    synchronize_session=False
                )
            db.commit()
        finally:
            db.close()
