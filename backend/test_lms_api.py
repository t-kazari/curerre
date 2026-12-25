from fastapi.testclient import TestClient
from app.main import app
from app.seed import seed_database
from app.database import SessionLocal
from app import models, auth

client = TestClient(app)


def _h(user_id: int) -> dict:
    return {"Authorization": f"Bearer {auth.create_access_token(data={'sub': str(user_id)})}"}


def test_lms_flow():
    print("\n--- 1. データベースシード実行 ---")
    seed_database()
    h1 = _h(1)

    # テストの再現性のため、ユーザー1のLMS進捗・バッジデータをクリーンアップ
    db_clean = SessionLocal()
    db_clean.query(models.UserLessonProgress).filter(models.UserLessonProgress.user_id == 1).delete()
    db_clean.query(models.UserCourseProgress).filter(models.UserCourseProgress.user_id == 1).delete()
    db_clean.query(models.UserQuizAttempt).filter(models.UserQuizAttempt.user_id == 1).delete()
    db_clean.query(models.UserLessonQuizAttempt).filter(models.UserLessonQuizAttempt.user_id == 1).delete()
    db_clean.query(models.UserBadge).filter(models.UserBadge.user_id == 1).delete()
    db_clean.commit()
    db_clean.close()

    # 1. 大コース一覧取得テスト
    print("\n--- 2. 大コース（ラーニングトラック）一覧取得テスト ---")
    res = client.get("/api/tracks?viewer_id=1", headers=h1)
    assert res.status_code == 200
    tracks = res.json()
    assert len(tracks) >= 2
    track_web = next(t for t in tracks if "フルスタックWeb" in t["title"])
    print(f"Track: {track_web['title']}, Courses count: {len(track_web['courses'])}")
    assert len(track_web["courses"]) >= 3

    # コース1（TypeScript）の初期状態確認
    course_ts = next(c for c in track_web["courses"] if "TypeScript" in c["title"])
    course_id = course_ts["id"]
    assert course_ts["has_quiz"] is True
    assert course_ts["badge"] is not None
    print(f"Course 1: {course_ts['title']}, Status: {course_ts['user_status']}, Badge: {course_ts['badge']['name']}")

    # 2. コース詳細取得テスト
    print("\n--- 3. コース詳細取得テスト ---")
    res = client.get(f"/api/courses/{course_id}?viewer_id=1", headers=h1)
    assert res.status_code == 200
    course_detail = res.json()
    assert len(course_detail["lessons"]) == 3
    first_lesson = course_detail["lessons"][0]
    lesson_id = first_lesson["id"]
    print(f"Course detail fetched. Lessons: {len(course_detail['lessons'])}, First lesson ID: {lesson_id}")

    # 3. 単元詳細取得テスト
    print("\n--- 4. 単元詳細（Markdown本文）取得テスト ---")
    res = client.get(f"/api/lessons/{lesson_id}?viewer_id=1", headers=h1)
    assert res.status_code == 200
    lesson_detail = res.json()
    assert lesson_detail["content_type"] == "markdown"
    assert "TypeScript" in lesson_detail["content_body"]
    assert lesson_detail["is_completed"] is False
    print(f"Lesson title: {lesson_detail['title']}, is_completed: {lesson_detail['is_completed']}")

    # 4. 単元読了完了 ＆ スキル自動連動テスト
    print("\n--- 5. 単元読了完了 ＆ スキル自動連動テスト ---")
    res = client.post(f"/api/lessons/{lesson_id}/complete?viewer_id=1", headers=h1)
    assert res.status_code == 200
    complete_res = res.json()
    assert complete_res["is_completed"] is True
    print(f"Lesson completed: {complete_res['is_completed']}, Skill updates count: {len(complete_res['skill_updates'])}")
    if complete_res["skill_updates"]:
        su = complete_res["skill_updates"][0]
        print(f"Skill Linked! [{su['skill_name']}] Pt: {su['previous_point']} -> {su['new_point']}, Lv: {su['previous_level']} -> {su['new_level']}")

    # 4-2. 【回帰検証】1つ目の単元完了後、2つ目の単元は「未完了」であることを厳密に検証
    second_lesson_id = course_detail["lessons"][1]["id"]
    res = client.get(f"/api/lessons/{second_lesson_id}?viewer_id=1", headers=h1)
    assert res.status_code == 200
    second_detail = res.json()
    assert second_detail["is_completed"] is False, "単元1完了後に単元2が誤って完了になっていてはいけません！"
    print(f"Regression Test PASSED: Second lesson ({second_detail['title']}) is_completed = {second_detail['is_completed']} (False expected)")

    # コース全体の単元一覧でも 1つ目=True, 2つ目=False, 3つ目=False を検証
    res = client.get(f"/api/courses/{course_id}?viewer_id=1", headers=h1)
    assert res.status_code == 200
    c_updated = res.json()
    assert c_updated["lessons"][0]["is_completed"] is True
    assert c_updated["lessons"][1]["is_completed"] is False
    assert c_updated["lessons"][2]["is_completed"] is False
    assert c_updated["completed_lessons_count"] == 1
    assert c_updated["progress_percentage"] == 33
    print("Course lessons state isolation check PASSED: [True, False, False]")

    # 5. クイズ取得テスト（正解非開示チェック）
    print("\n--- 6. クイズ設問・選択肢取得テスト ---")
    res = client.get(f"/api/courses/{course_id}/quiz", headers=h1)
    assert res.status_code == 200
    quiz = res.json()
    assert len(quiz["questions"]) == 3
    # 選択肢に is_correct が露出していないことを確認
    first_choice = quiz["questions"][0]["choices"][0]
    assert "is_correct" not in first_choice
    print(f"Quiz Title: {quiz['title']}, Questions: {len(quiz['questions'])}, Choices per Q: {len(quiz['questions'][0]['choices'])}")

    # 6. クイズ不合格テスト（全問間違い）
    print("\n--- 7. クイズ不合格シナリオテスト ---")
    wrong_answers = [{"question_id": q["id"], "choice_id": 999999} for q in quiz["questions"]]
    res = client.post(f"/api/courses/{course_id}/quiz/submit?viewer_id=1", json={"answers": wrong_answers}, headers=h1)
    assert res.status_code == 200
    fail_res = res.json()
    assert fail_res["is_passed"] is False
    assert fail_res["score_percentage"] == 0
    assert fail_res["badge_earned"] is None
    print(f"Quiz Failed Test PASSED: is_passed={fail_res['is_passed']}, score={fail_res['score_percentage']}%")

    # 7. クイズ合格シナリオテスト（正解を取得して提出）
    print("\n--- 8. クイズ合格シナリオテスト（バッジ付与 ＆ スキル連動） ---")
    db = SessionLocal()
    # 正解のchoice_idをDBから直接参照して模範解答を作成
    correct_answers = []
    for q in quiz["questions"]:
        correct_c = db.query(models.QuizChoice).filter(models.QuizChoice.question_id == q["id"], models.QuizChoice.is_correct == True).first()
        correct_answers.append({"question_id": q["id"], "choice_id": correct_c.id})
    db.close()

    res = client.post(f"/api/courses/{course_id}/quiz/submit?viewer_id=1", json={"answers": correct_answers}, headers=h1)
    assert res.status_code == 200
    pass_res = res.json()
    assert pass_res["is_passed"] is True
    assert pass_res["score_percentage"] == 100
    assert pass_res["badge_earned"] is not None
    assert pass_res["badge_earned"]["name"] == "TypeScript Certified Associate"
    print(f"Quiz Passed! Score: {pass_res['score_percentage']}%, Badge Earned: {pass_res['badge_earned']['name']}")

    if pass_res["skill_updates"]:
        su = pass_res["skill_updates"][0]
        print(f"Skill Linked via Quiz! [{su['skill_name']}] Pt: {su['previous_point']} -> {su['new_point']}, Lv: {su['previous_level']} -> {su['new_level']}")

    # 8. 獲得バッジ一覧APIテスト
    print("\n--- 9. ユーザー獲得バッジ一覧APIテスト ---")
    res = client.get("/api/users/1/badges", headers=h1)
    assert res.status_code == 200
    user_badges = res.json()
    assert len(user_badges) >= 1
    assert any(b["badge"]["name"] == "TypeScript Certified Associate" for b in user_badges)
    print(f"User 1 Earned Badges count: {len(user_badges)}, First Badge: {user_badges[0]['badge']['name']}")

    # 9. プロフィールAPIでのバッジ反映テスト
    print("\n--- 10. プロフィールAPIでのバッジ反映テスト ---")
    res = client.get("/api/users/1?viewer_id=1", headers=h1)
    assert res.status_code == 200
    profile = res.json()
    assert len(profile["earned_badges"]) >= 1
    print(f"Profile earned_badges count: {len(profile['earned_badges'])}, Name: {profile['earned_badges'][0]['badge']['name']}")

    # 10. コースステータス完了確認テスト
    print("\n--- 11. コースステータス完了確認テスト ---")
    res = client.get(f"/api/courses/{course_id}?viewer_id=1", headers=h1)
    assert res.status_code == 200
    updated_course = res.json()
    assert updated_course["user_status"] == "completed"
    assert updated_course["progress_percentage"] == 100
    print(f"Course user_status: {updated_course['user_status']}, progress: {updated_course['progress_percentage']}%")

    print("\n==========================================")
    print("ALL PHASE 2 BACKEND LMS TESTS PASSED!")
    print("==========================================")


def test_cms_flow():
    print("\n==========================================")
    print("STARTING PHASE 3 CMS BACKEND TESTS")
    print("==========================================")

    db = SessionLocal()
    general_user = db.query(models.User).filter(models.User.email == "sato@example.com").first()
    mentor_user = db.query(models.User).filter(models.User.email == "suzuki@example.com").first()
    manager_user = db.query(models.User).filter(models.User.email == "yamada@example.com").first()
    admin_user = db.query(models.User).filter(models.User.email == "admin@example.com").first()
    creator_user = db.query(models.User).filter(models.User.email == "creator@example.com").first()

    assert general_user is not None
    assert mentor_user is not None
    assert manager_user is not None
    assert admin_user is not None
    assert creator_user is not None

    general_h = _h(general_user.id)
    mentor_h = _h(mentor_user.id)
    manager_h = _h(manager_user.id)
    creator_h = _h(creator_user.id)

    # 1. 権限制御テスト: 一般社員 (general かつ not mentor) は 403 Forbidden
    print("\n--- 1. CMS 権限制御テスト (一般社員拒絶) ---")
    res = client.get(f"/api/cms/dashboard?viewer_id={general_user.id}", headers=general_h)
    assert res.status_code == 403
    print("General user correctly rejected with 403 Forbidden.")

    # 2. 権限制御テスト: creator / mentor / manager / admin はアクセス許可
    print("\n--- 2. CMS 権限制御テスト (creator/mentor/manager/admin許可) ---")
    res_creator = client.get(f"/api/cms/dashboard?viewer_id={creator_user.id}", headers=creator_h)
    assert res_creator.status_code == 200
    res_mentor = client.get(f"/api/cms/dashboard?viewer_id={mentor_user.id}", headers=mentor_h)
    assert res_mentor.status_code == 200
    res_manager = client.get(f"/api/cms/dashboard?viewer_id={manager_user.id}", headers=manager_h)
    assert res_manager.status_code == 200
    dashboard = res_creator.json()
    print(f"CMS Dashboard fetched. Total courses: {dashboard['total_courses']}, Published: {dashboard['published_courses']}, Draft: {dashboard['draft_courses']}")

    # 3. 新規コース作成 (Creator作成)
    print("\n--- 3. コース新規作成テスト (Creator作成) ---")
    course_payload = {
        "title": "Next.js 16 App Router 完全マスター",
        "description": "Next.js 16とReact 19によるモダンフロントエンド開発の実践ノウハウ",
        "difficulty_level": "intermediate",
        "estimated_minutes": 60,
        "is_published": False,  # 下書きとして作成
        "sort_order": 99,
    }
    res_create = client.post(f"/api/cms/courses?viewer_id={creator_user.id}", json=course_payload, headers=creator_h)
    assert res_create.status_code == 200
    created_course = res_create.json()
    course_id = created_course["id"]
    assert created_course["title"] == "Next.js 16 App Router 完全マスター"
    assert created_course["author_id"] == creator_user.id
    assert created_course["is_published"] is False
    print(f"Course created successfully: ID={course_id}, Title={created_course['title']}")

    # 4. 作成者所有権チェック: 別の一般メンター(mentor_user)が編集しようとすると 403
    print("\n--- 4. コース所有権制御テスト (別作成者による編集拒絶) ---")
    res_forbidden = client.put(
        f"/api/cms/courses/{course_id}?viewer_id={mentor_user.id}",
        json={"title": "乗っ取りタイトル"},
        headers=mentor_h,
    )
    assert res_forbidden.status_code == 403
    print("Unauthorized author correctly rejected with 403 Forbidden.")

    # 5. 管理職(manager_user)または管理者(admin_user)は全コース編集可能
    print("\n--- 5. 管理職による全コース編集テスト ---")
    res_manager_edit = client.put(
        f"/api/cms/courses/{course_id}?viewer_id={manager_user.id}",
        json={"title": "Next.js 16 App Router 完全マスター (承認版)"},
        headers=manager_h,
    )
    assert res_manager_edit.status_code == 200
    assert res_manager_edit.json()["title"] == "Next.js 16 App Router 完全マスター (承認版)"
    print("Manager successfully updated course.")

    # 6. 単元の追加・並び替え・削除
    print("\n--- 6. 単元 (Lesson) CRUD & 並び替えテスト ---")
    res_l1 = client.post(
        f"/api/cms/courses/{course_id}/lessons?viewer_id={creator_user.id}",
        json={"title": "第1回: Server ComponentsとClient Components", "content_type": "markdown", "content_body": "# RSCの解説"},
        headers=creator_h,
    )
    assert res_l1.status_code == 200
    l1_id = res_l1.json()["id"]

    res_l2 = client.post(
        f"/api/cms/courses/{course_id}/lessons?viewer_id={creator_user.id}",
        json={"title": "第2回: Server Actionsの実装動画", "content_type": "video", "media_url": "https://www.youtube.com/embed/sample"},
        headers=creator_h,
    )
    assert res_l2.status_code == 200
    l2_id = res_l2.json()["id"]

    # 並び替え実行 (2 -> 1 に逆転)
    res_reorder = client.put(
        f"/api/cms/courses/{course_id}/lessons/reorder?viewer_id={creator_user.id}",
        json={"lesson_ids": [l2_id, l1_id]},
        headers=creator_h,
    )
    assert res_reorder.status_code == 200

    course_detail = client.get(f"/api/cms/courses/{course_id}?viewer_id={creator_user.id}", headers=creator_h).json()
    assert len(course_detail["lessons"]) == 2
    assert course_detail["lessons"][0]["id"] == l2_id
    print("Lessons created and reordered successfully.")

    # 7. クイズ設問・正解選択肢の保存
    print("\n--- 7. クイズ設問・正解設定テスト ---")
    quiz_payload = {
        "title": "Next.js 16 理解度テスト",
        "passing_percentage": 80,
        "questions": [
            {
                "question_text": "React Server Component (RSC) の利点はどれか？",
                "explanation": "バンドルサイズを削減し初期表示を高速化できます",
                "sort_order": 1,
                "choices": [
                    {"choice_text": "クライアント側JSバンドルサイズを大幅削減できる", "is_correct": True, "sort_order": 1},
                    {"choice_text": "ブラウザのCookieを直接操作できる", "is_correct": False, "sort_order": 2},
                ],
            }
        ],
    }
    res_quiz = client.put(f"/api/cms/courses/{course_id}/quiz?viewer_id={creator_user.id}", json=quiz_payload, headers=creator_h)
    assert res_quiz.status_code == 200
    quiz_res = res_quiz.json()
    assert quiz_res["title"] == "Next.js 16 理解度テスト"
    assert quiz_res["questions"][0]["choices"][0]["is_correct"] is True
    print("Quiz and correct choices configured successfully.")

    # 8. 認定バッジ設定
    print("\n--- 8. 認定バッジ設定テスト ---")
    badge_payload = {
        "name": "Next.js 16 Certified Pro",
        "badge_tier": "gold",
        "icon_type": "code",
        "description": "Next.js 16による本格的なWebアプリケーション構築能力を認定します。",
    }
    res_badge = client.put(f"/api/cms/courses/{course_id}/badge?viewer_id={creator_user.id}", json=badge_payload, headers=creator_h)
    assert res_badge.status_code == 200
    badge_res = res_badge.json()
    assert badge_res["name"] == "Next.js 16 Certified Pro"
    assert badge_res["badge_tier"] == "gold"
    print("Badge configured successfully.")

    # 9. 公開ステータス切替と受講者側への露出境界テスト
    print("\n--- 9. 公開切替 ＆ 一般受講者への露出境界テスト ---")
    # まだ下書きなので一般受講者のトラック一覧に出ないことを確認
    tracks_res = client.get("/api/tracks", headers=general_h)
    all_course_ids = [c["id"] for t in tracks_res.json() for c in t["courses"]]
    assert course_id not in all_course_ids
    print("Draft course is properly hidden from learners.")

    # 公開切り替え
    res_pub = client.patch(f"/api/cms/courses/{course_id}/publish?viewer_id={creator_user.id}", headers=creator_h)
    assert res_pub.status_code == 200
    assert res_pub.json()["is_published"] is True
    print("Course published successfully.")

    # 10. コースアーカイブテスト（受講履歴保護のため物理削除せず非公開化）
    print("\n--- 10. コースアーカイブ（非公開化）テスト ---")
    res_archive = client.delete(f"/api/cms/courses/{course_id}?viewer_id={creator_user.id}", headers=creator_h)
    assert res_archive.status_code == 200

    cms_after = client.get(f"/api/cms/dashboard?viewer_id={creator_user.id}", headers=creator_h).json()
    archived_item = next(c for c in cms_after["courses"] if c["id"] == course_id)
    assert archived_item["is_archived"] is True
    assert archived_item["is_published"] is False
    print("Course properly archived without physical deletion.")

    # 11. アーカイブ解除（復元）テスト
    print("\n--- 11. アーカイブ解除（復元）テスト ---")
    res_unarchive = client.post(f"/api/cms/courses/{course_id}/unarchive?viewer_id={creator_user.id}", headers=creator_h)
    assert res_unarchive.status_code == 200
    assert res_unarchive.json()["is_archived"] is False
    assert res_unarchive.json()["is_published"] is False
    print("Course unarchived successfully.")

    # 12. テスト終了時のクリーンアップ（テスト用コースを削除し、DB蓄積を防止）
    db_cleanup = SessionLocal()
    test_course = db_cleanup.query(models.Course).filter(models.Course.id == course_id).first()
    if test_course:
        db_cleanup.delete(test_course)
        db_cleanup.commit()
    db_cleanup.close()
    print("Test course cleaned up successfully from database.")

    db.close()
    print("\n==========================================")
    print("ALL PHASE 3 CMS BACKEND TESTS PASSED!")
    print("==========================================")


if __name__ == "__main__":
    test_lms_flow()
    test_cms_flow()

