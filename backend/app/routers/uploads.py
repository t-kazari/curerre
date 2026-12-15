import mimetypes
import os
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.core.database import get_db
from app.core.storage import (
    GCS_UPLOAD_PREFIX,
    UPLOAD_DIR,
    _get_gcs_bucket,
    save_uploaded_file,
)
from app.services.shared.audit import record_audit_log

router = APIRouter()

ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
ALLOWED_IMAGE_MIME_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp"}
MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10MB


@router.get("/uploads/{filename}")
def get_uploaded_image(filename: str):
    """アップロード画像の配信（GCS 非公開バケットまたはローカルディレクトリから返却）"""
    if not filename or os.path.basename(filename) != filename or ".." in filename:
        raise HTTPException(status_code=400, detail="不正なファイル名です")

    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob_name = f"{GCS_UPLOAD_PREFIX}/{filename}" if GCS_UPLOAD_PREFIX else filename
        blob = bucket.blob(blob_name)
        if not blob.exists():
            raise HTTPException(status_code=404, detail="File not found")
        data = blob.download_as_bytes()
        content_type = blob.content_type or mimetypes.guess_type(filename)[0] or "application/octet-stream"
        return Response(
            content=data,
            media_type=content_type,
            headers={"Cache-Control": "public, max-age=86400"},
        )

    file_path = os.path.join(UPLOAD_DIR, filename)
    if not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)


@router.post("/api/uploads/image", response_model=schemas.UploadImageResponse)
async def upload_image(
    request: Request,
    file: UploadFile = File(...),
    viewer_id: Optional[int] = Form(None, deprecated=True),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """
    画像ファイル（PNG, JPEG, GIF, WebP / 最大10MB）をアップロードしURLを返却
    ナレッジ記事エディタ・LMS単元エディタのCtrl+V・D&D対応
    """
    uploader_id = current_user.id

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"許可されていない拡張子です（{ext}）。対応形式: PNG, JPG, JPEG, GIF, WebP",
        )

    if file.content_type not in ALLOWED_IMAGE_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"許可されていないファイル形式です（{file.content_type}）。画像ファイルを選択してください",
        )

    content = await file.read()
    if len(content) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"ファイルサイズが上限（10MB）を超えています（{len(content) / (1024 * 1024):.1f}MB）",
        )

    if len(content) == 0:
        raise HTTPException(status_code=400, detail="空のファイルはアップロードできません")

    unique_filename = f"{uuid.uuid4().hex}{ext}"
    save_uploaded_file(unique_filename, content, file.content_type or "application/octet-stream")

    if uploader_id:
        record_audit_log(
            db,
            operator_id=uploader_id,
            action="UPLOAD_IMAGE",
            target_entity="upload",
            target_id=0,
            details=f"Uploaded {file.filename} as {unique_filename} ({len(content)} bytes)",
        )

    base_url = str(request.base_url).rstrip("/")
    if request.headers.get("x-forwarded-proto") == "https" and base_url.startswith("http://"):
        base_url = "https://" + base_url[len("http://"):]
    full_url = f"{base_url}/uploads/{unique_filename}"
    relative_url = f"/uploads/{unique_filename}"

    return schemas.UploadImageResponse(
        url=full_url,
        relative_url=relative_url,
        filename=unique_filename,
        original_name=file.filename or unique_filename,
        size=len(content),
    )
