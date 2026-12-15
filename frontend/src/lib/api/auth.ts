import { request } from "./client";
import type { OnboardingStatus } from "./types/common";

export interface AuthUser {
  id: number;
  name: string;
  name_kana?: string | null;
  email: string;
  role: string;
  department?: string | null;
  is_mentor: boolean;
  onboarding_status?: OnboardingStatus;
  onboarding_completed_at?: string | null;
  login_count?: number;
  target_job_type_id?: number | null;
  should_show_onboarding?: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export async function loginApi(email: string, password: string): Promise<TokenResponse> {
  return request<TokenResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchMeApi(): Promise<AuthUser> {
  return request<AuthUser>("/api/auth/me");
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string,
  viewerId?: number
): Promise<{ message: string; success: boolean }> {
  const query = viewerId ? `?viewer_id=${viewerId}` : "";
  return request<{ message: string; success: boolean }>(`/api/auth/change-password${query}`, {
    method: "POST",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}
