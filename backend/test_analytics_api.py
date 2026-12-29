import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import auth

client = TestClient(app)


def _auth_headers(user_id: int) -> dict:
    token = auth.create_access_token(data={"sub": str(user_id)})
    return {"Authorization": f"Bearer {token}"}


def test_analytics_dashboard_forbidden_for_general_user():
    # 一般社員 (id=1) からのアクセスは 403 Forbidden になること
    res = client.get("/api/analytics/dashboard?viewer_id=1", headers=_auth_headers(1))
    assert res.status_code == 403
    assert "アナリティクス閲覧権限がありません" in res.json()["detail"]

def test_analytics_dashboard_allowed_for_manager():
    # 管理職 (id=4) からのアクセスは 200 OK になること
    res = client.get("/api/analytics/dashboard?viewer_id=4", headers=_auth_headers(4))
    assert res.status_code == 200
    data = res.json()

    # 1. 組織・スキル分析
    org = data.get("organization")
    assert org is not None
    assert org["total_employees"] >= 5
    assert len(org["skill_distributions"]) >= 8
    assert len(org["job_capabilities"]) >= 3
    assert len(org["department_readiness"]) >= 1

    # 2. 学習・LMS分析
    learning = data.get("learning")
    assert learning is not None
    assert "total_enrollments" in learning
    assert "total_completions" in learning
    assert "overall_completion_rate_pct" in learning
    assert "total_badges_earned" in learning
    assert isinstance(learning["course_rankings"], list)
    assert isinstance(learning["track_analytics"], list)

    # 3. ナレッジ・表彰分析
    knowledge = data.get("knowledge")
    assert knowledge is not None
    assert "total_articles" in knowledge
    assert "total_snippets" in knowledge
    assert "total_likes" in knowledge
    assert "total_views" in knowledge
    assert isinstance(knowledge["top_contributors"], list)
    assert len(knowledge["top_contributors"]) >= 1

    # ランキング順位が正しく 1位から昇順に振られていること
    ranks = [c["rank"] for c in knowledge["top_contributors"]]
    assert ranks == list(range(1, len(ranks) + 1))

    # スコアが降順になっていること
    scores = [c["contribution_score"] for c in knowledge["top_contributors"]]
    assert scores == sorted(scores, reverse=True)

    # いいね数集計と人気記事・MVPの整合性が取れていること
    assert knowledge["total_likes"] == sum(
        c["likes_received"] for c in knowledge["top_contributors"]
    )
    assert (
        sum(a["likes_count"] for a in knowledge["popular_articles"])
        <= knowledge["total_likes"]
    )
    if any(a["likes_count"] > 0 for a in knowledge["popular_articles"]):
        assert knowledge["total_likes"] > 0
        assert knowledge["mvp_likes_name"] is not None

    print("\n[SUCCESS] Analytics Dashboard API integration test passed successfully!")
    print(f"- Total employees: {org['total_employees']}")
    print(f"- Enrollments: {learning['total_enrollments']}, Completions: {learning['total_completions']}")
    print(f"- Published articles: {knowledge['total_articles']}, Snippets: {knowledge['total_snippets']}")
    print(f"- Top Contributor: {knowledge['top_contributors'][0]['name']} (Score: {knowledge['top_contributors'][0]['contribution_score']})")
    if knowledge.get("mvp_author_name"):
        print(f"- MVP Author: {knowledge['mvp_author_name']}")
