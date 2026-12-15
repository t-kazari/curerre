import { uploadFormData } from "./client";

export interface UploadImageResponse {
  url: string;
  relative_url: string;
  filename: string;
  original_name: string;
  size: number;
}

export async function uploadImageApi(
  file: File,
  viewerId?: number
): Promise<UploadImageResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (viewerId) {
    formData.append("viewer_id", String(viewerId));
  }
  return uploadFormData<UploadImageResponse>(
    "/api/uploads/image",
    formData,
    "画像のアップロードに失敗しました"
  );
}
