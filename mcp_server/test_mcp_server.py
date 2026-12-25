import json
import sys
from pathlib import Path

import httpx
import pytest
from starlette.testclient import TestClient

# mcp_server/ をインポートパスに追加
MCP_DIR = Path(__file__).resolve().parent
if str(MCP_DIR) not in sys.path:
    sys.path.insert(0, str(MCP_DIR))

import app as mcp_app_module  # noqa: E402


EXPECTED_TOOLS = {
    "list_skills",
    "search_articles",
    "get_article",
    "search_snippets",
    "get_snippet",
    "search_courses",
    "get_course_detail",
    "list_my_drafts",
    "create_article_draft",
    "update_article_draft",
    "create_snippet_draft",
    "update_snippet_draft",
    "create_course_draft",
    "add_lesson_to_course_draft",
    "upsert_quiz_for_course_draft",
    "upsert_lesson_quiz_draft",
    "create_track_draft",
    "update_track_draft",
}


class MockBackendTransport(httpx.AsyncBaseTransport):
    """Currere バックエンド API を模擬するモックトランスポート"""

    def __init__(self, valid_token: str = "currere_pat_valid_test_token"):
        self.valid_token = valid_token
        self.captured_requests = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        body_text = request.content.decode("utf-8") if request.content else ""
        self.captured_requests.append(
            {
                "method": request.method,
                "path": request.url.path,
                "auth": request.headers.get("authorization"),
                "body": json.loads(body_text) if body_text else None,
            }
        )

        auth = request.headers.get("authorization", "")
        if auth != f"Bearer {self.valid_token}":
            return httpx.Response(401, json={"detail": "無効なAPIトークンです。"})

        if request.url.path == "/api/mcp/tools/verify":
            return httpx.Response(
                200,
                json={
                    "valid": True,
                    "user_id": 1,
                    "name": "テストユーザー",
                    "role": "creator",
                    "is_mentor": False,
                },
            )
        if request.url.path == "/api/mcp/tools/skills":
            return httpx.Response(200, json=[{"id": 1, "name": "Python"}])
        if request.url.path == "/api/mcp/tools/articles/draft" and request.method == "POST":
            payload = json.loads(body_text)
            return httpx.Response(
                200,
                json={
                    "id": 999,
                    "title": payload["title"],
                    "is_published": False,
                    "status": "draft",
                },
            )
        if request.url.path == "/api/mcp/tools/lessons/42/quiz/draft" and request.method == "PUT":
            payload = json.loads(body_text)
            return httpx.Response(
                200,
                json={
                    "quiz_id": 77,
                    "lesson_id": 42,
                    "course_id": 10,
                    "title": payload["title"],
                    "passing_percentage": payload["passing_percentage"],
                    "is_required": payload["is_required"],
                    "questions_count": len(payload["questions"]),
                    "course_is_published": False,
                    "status": "draft",
                },
            )
        if request.url.path == "/api/mcp/tools/tracks/draft" and request.method == "POST":
            payload = json.loads(body_text)
            return httpx.Response(
                200,
                json={
                    "id": 55,
                    "title": payload["title"],
                    "icon_name": payload.get("icon_name", "code"),
                    "is_published": False,
                    "status": "draft",
                    "courses_count": len(payload.get("course_ids") or []),
                    "course_ids": payload.get("course_ids") or [],
                    "review_path": "/admin/courses?tab=tracks",
                },
            )
        return httpx.Response(404, json={"detail": "not found"})


def _parse_mcp_json_response(res: httpx.Response) -> dict:
    content_type = res.headers.get("content-type", "")
    if "application/json" in content_type:
        return res.json()
    for line in res.text.splitlines():
        if line.startswith("data: "):
            return json.loads(line[6:])
    raise AssertionError(f"Unexpected MCP response ({res.status_code}): {res.text}")


@pytest.mark.anyio
async def test_mcp_tools_registry_and_publish_guard():
    """18ツールのみ登録され、公開/削除ツールや is_published/is_public 引数が存在しないこと"""
    tools = await mcp_app_module.mcp.list_tools()
    tool_names = {t.name for t in tools}
    assert tool_names == EXPECTED_TOOLS
    assert len(tool_names) == 18

    for t in tools:
        lower_name = t.name.lower()
        assert "publish" not in lower_name
        assert "delete" not in lower_name
        assert "remove" not in lower_name

        schema_props = (t.parameters or {}).get("properties", {})
        assert "is_published" not in schema_props
        assert "is_public" not in schema_props


def test_health_and_unauthenticated_mcp_blocked():
    """/health は200、認証なし・不正形式・無効PAT の /mcp アクセスはすべて 401"""
    mock_transport = MockBackendTransport()
    mcp_app_module._test_backend_transport = mock_transport
    try:
        with TestClient(mcp_app_module.app) as client:
            health = client.get("/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"
            assert health.json()["publish_guard"] == "draft-only"

            # 1. ヘッダーなし
            res_no_auth = client.post(
                "/mcp",
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
                headers={"Accept": "application/json, text/event-stream"},
            )
            assert res_no_auth.status_code == 401

            # 2. 不正形式トークン
            res_bad_prefix = client.post(
                "/mcp",
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
                headers={
                    "Authorization": "Bearer wrong_prefix_token",
                    "Accept": "application/json, text/event-stream",
                },
            )
            assert res_bad_prefix.status_code == 401

            # 3. プレフィックス一致だが見知らぬ無効トークン
            res_invalid = client.post(
                "/mcp",
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
                headers={
                    "Authorization": "Bearer currere_pat_invalid_token_xyz",
                    "Accept": "application/json, text/event-stream",
                },
            )
            assert res_invalid.status_code == 401
    finally:
        mcp_app_module._test_backend_transport = None


def test_streamable_http_tools_list_and_draft_creation():
    """有効 PAT + Cloud Run 想定 Host ヘッダーで initialize / tools/list / ツール実行が成功すること"""
    valid_token = "currere_pat_valid_test_token"
    mock_transport = MockBackendTransport(valid_token=valid_token)
    mcp_app_module._test_backend_transport = mock_transport

    mcp_headers = {
        "Authorization": f"Bearer {valid_token}",
        "Accept": "application/json, text/event-stream",
        "Host": "currere-mcp-test.a.run.app",
    }

    try:
        with TestClient(mcp_app_module.app) as client:
            # 1. initialize
            init_res = client.post(
                "/mcp",
                headers=mcp_headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "initialize",
                    "params": {
                        "protocolVersion": "2025-03-26",
                        "capabilities": {},
                        "clientInfo": {"name": "pytest-client", "version": "1.0.0"},
                    },
                },
            )
            assert init_res.status_code == 200
            init_json = _parse_mcp_json_response(init_res)
            assert "result" in init_json

            # 2. tools/list
            list_res = client.post(
                "/mcp",
                headers=mcp_headers,
                json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
            )
            assert list_res.status_code == 200
            list_json = _parse_mcp_json_response(list_res)
            listed_names = {t["name"] for t in list_json["result"]["tools"]}
            assert listed_names == EXPECTED_TOOLS

            # 3. create_article_draft 呼び出し
            call_res = client.post(
                "/mcp",
                headers=mcp_headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 3,
                    "method": "tools/call",
                    "params": {
                        "name": "create_article_draft",
                        "arguments": {
                            "title": "MCPテスト下書き記事",
                            "content": "本文テスト",
                            "tags": ["FastMCP", "CloudRun"],
                        },
                    },
                },
            )
            assert call_res.status_code == 200
            call_json = _parse_mcp_json_response(call_res)
            assert not call_json["result"].get("isError", False)

            draft_reqs = [
                r for r in mock_transport.captured_requests
                if r["path"] == "/api/mcp/tools/articles/draft"
            ]
            assert len(draft_reqs) == 1
            assert draft_reqs[0]["auth"] == f"Bearer {valid_token}"
            assert "is_published" not in draft_reqs[0]["body"]

            # 4. upsert_lesson_quiz_draft 呼び出し（複数選択・is_required=True）
            lq_res = client.post(
                "/mcp",
                headers=mcp_headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 4,
                    "method": "tools/call",
                    "params": {
                        "name": "upsert_lesson_quiz_draft",
                        "arguments": {
                            "lesson_id": 42,
                            "title": "単元確認テスト",
                            "passing_percentage": 80,
                            "is_required": True,
                            "questions": [
                                {
                                    "question_text": "複数選択の設問",
                                    "question_type": "multiple",
                                    "choices": [
                                        {"choice_text": "A", "is_correct": True},
                                        {"choice_text": "B", "is_correct": True},
                                        {"choice_text": "C", "is_correct": False},
                                    ],
                                }
                            ],
                        },
                    },
                },
            )
            assert lq_res.status_code == 200
            lq_json = _parse_mcp_json_response(lq_res)
            assert not lq_json["result"].get("isError", False)

            lq_reqs = [
                r for r in mock_transport.captured_requests
                if r["path"] == "/api/mcp/tools/lessons/42/quiz/draft"
            ]
            assert len(lq_reqs) == 1
            assert lq_reqs[0]["method"] == "PUT"
            assert lq_reqs[0]["body"]["is_required"] is True
            assert lq_reqs[0]["body"]["questions"][0]["question_type"] == "multiple"

            # 5. create_track_draft 呼び出し
            tr_res = client.post(
                "/mcp",
                headers=mcp_headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 5,
                    "method": "tools/call",
                    "params": {
                        "name": "create_track_draft",
                        "arguments": {
                            "title": "MCPテスト下書きトラック",
                            "description": "Cloud Run 実践ロードマップ",
                            "icon_name": "cloud",
                            "sort_order": 3,
                            "course_ids": [10, 20],
                        },
                    },
                },
            )
            assert tr_res.status_code == 200
            tr_json = _parse_mcp_json_response(tr_res)
            assert not tr_json["result"].get("isError", False)

            tr_reqs = [
                r for r in mock_transport.captured_requests
                if r["path"] == "/api/mcp/tools/tracks/draft"
            ]
            assert len(tr_reqs) == 1
            assert tr_reqs[0]["method"] == "POST"
            assert tr_reqs[0]["body"]["title"] == "MCPテスト下書きトラック"
            assert tr_reqs[0]["body"]["course_ids"] == [10, 20]
            assert "is_published" not in tr_reqs[0]["body"]
    finally:
        mcp_app_module._test_backend_transport = None
