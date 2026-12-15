import io
import os
from fastapi.testclient import TestClient

from app import models
from app.database import SessionLocal
from app.main import app, UPLOAD_DIR
from conftest import make_auth_headers

# 最小限の1x1 PNG画像バイナリ
TINY_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)

client = TestClient(app)


def test_upload_image_success():
    """正常系: PNG画像のアップロード成功と静的配信確認（テスト生成物をクリーンアップ）"""
    files = {
        "file": ("screenshot.png", io.BytesIO(TINY_PNG_BYTES), "image/png"),
    }
    created_filename = None
    try:
        response = client.post(
            "/api/uploads/image",
            files=files,
            data={"viewer_id": 1},
            headers=make_auth_headers(1),
        )
        assert response.status_code == 200
        data = response.json()
        assert "url" in data
        assert "relative_url" in data
        assert data["filename"].endswith(".png")
        assert data["original_name"] == "screenshot.png"
        assert data["size"] == len(TINY_PNG_BYTES)
        created_filename = data["filename"]

        # 静的ファイル配信 (/uploads/xxxx.png) が機能しているか検証
        get_res = client.get(data["relative_url"])
        assert get_res.status_code == 200
        assert get_res.content == TINY_PNG_BYTES
    finally:
        if created_filename:
            uploaded_path = os.path.join(UPLOAD_DIR, created_filename)
            if os.path.isfile(uploaded_path):
                os.remove(uploaded_path)
            db = SessionLocal()
            try:
                db.query(models.AuditLog).filter(
                    models.AuditLog.action == "UPLOAD_IMAGE",
                    models.AuditLog.details.contains(created_filename),
                ).delete(synchronize_session=False)
                db.commit()
            finally:
                db.close()


def test_upload_image_invalid_extension():
    """異常系: 許可されていない拡張子の拒否"""
    files = {
        "file": ("malicious.exe", io.BytesIO(b"fake binary"), "image/png"),
    }
    response = client.post("/api/uploads/image", files=files, headers=make_auth_headers(1))
    assert response.status_code == 400
    assert "許可されていない拡張子" in response.json()["detail"]


def test_upload_image_invalid_mime():
    """異常系: 許可されていないMIMEタイプの拒否"""
    files = {
        "file": ("doc.png", io.BytesIO(b"not an image"), "text/plain"),
    }
    response = client.post("/api/uploads/image", files=files, headers=make_auth_headers(1))
    assert response.status_code == 400
    assert "許可されていないファイル形式" in response.json()["detail"]


def test_upload_image_empty_file():
    """異常系: 空ファイル（0バイト）の拒否"""
    files = {
        "file": ("empty.png", io.BytesIO(b""), "image/png"),
    }
    response = client.post("/api/uploads/image", files=files, headers=make_auth_headers(1))
    assert response.status_code == 400
    assert "空のファイル" in response.json()["detail"]


def test_upload_image_oversized():
    """異常系: 10MBを超えるファイルの拒否"""
    # 10MB + 1バイトのダミーデータ
    oversized_bytes = b"0" * (10 * 1024 * 1024 + 1)
    files = {
        "file": ("huge.jpg", io.BytesIO(oversized_bytes), "image/jpeg"),
    }
    response = client.post("/api/uploads/image", files=files, headers=make_auth_headers(1))
    assert response.status_code == 400
    assert "上限（10MB）を超えています" in response.json()["detail"]
