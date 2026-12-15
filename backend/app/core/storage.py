import os

from app.core.config import GCS_BUCKET_NAME, GCS_UPLOAD_PREFIX, UPLOAD_DIR

_gcs_client = None


def _get_gcs_bucket():
    """GCS_BUCKET_NAME 設定時のみ google-cloud-storage クライアントを初期化しバケットを返す"""
    global _gcs_client
    if not GCS_BUCKET_NAME:
        return None
    if _gcs_client is None:
        from google.cloud import storage
        _gcs_client = storage.Client()
    return _gcs_client.bucket(GCS_BUCKET_NAME)


def save_uploaded_file(unique_filename: str, content: bytes, content_type: str = "application/octet-stream") -> None:
    """アップロード画像を GCS またはローカルディレクトリへ保存"""
    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob_name = f"{GCS_UPLOAD_PREFIX}/{unique_filename}" if GCS_UPLOAD_PREFIX else unique_filename
        blob = bucket.blob(blob_name)
        blob.upload_from_string(content, content_type=content_type or "application/octet-stream")
    else:
        destination_path = os.path.join(UPLOAD_DIR, unique_filename)
        with open(destination_path, "wb") as f:
            f.write(content)


__all__ = [
    "GCS_BUCKET_NAME",
    "GCS_UPLOAD_PREFIX",
    "UPLOAD_DIR",
    "_get_gcs_bucket",
    "save_uploaded_file",
]
