import {
  meResponseSchema,
  registerResponseSchema,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type DeleteAccountRequest,
  type ForgotPasswordRequest,
  type LoginRequest,
  type MeResponse,
  type RegisterRequest,
  type ResetPasswordRequest,
  type UpdateProfileRequest,
} from '@ember/shared';
import { apiFetch } from './client';

export const authApi = {
  me: (signal?: AbortSignal) => apiFetch('/auth/me', { signal, schema: meResponseSchema }),
  login: (body: LoginRequest) =>
    apiFetch('/auth/login', { method: 'POST', body, schema: meResponseSchema }),
  register: (body: RegisterRequest) =>
    apiFetch('/auth/register', { method: 'POST', body, schema: registerResponseSchema }),
  verifyEmail: (token: string) =>
    apiFetch<void>('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: () => apiFetch<void>('/auth/resend-verification', { method: 'POST' }),
  logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
  logoutAll: () => apiFetch<void>('/auth/logout-all', { method: 'POST' }),
  forgotPassword: (body: ForgotPasswordRequest) =>
    apiFetch<void>('/auth/forgot-password', { method: 'POST', body }),
  resetPassword: (body: ResetPasswordRequest) =>
    apiFetch<void>('/auth/reset-password', { method: 'POST', body }),
};

export const accountApi = {
  updateProfile: (body: UpdateProfileRequest): Promise<MeResponse> =>
    apiFetch('/account', { method: 'PATCH', body, schema: meResponseSchema }),
  changePassword: (body: ChangePasswordRequest) =>
    apiFetch<void>('/account/password', { method: 'POST', body }),
  changeEmail: (body: ChangeEmailRequest) =>
    apiFetch<void>('/account/email', { method: 'POST', body }),
  confirmEmail: (token: string) =>
    apiFetch<void>('/account/email/confirm', { method: 'POST', body: { token } }),
  deleteAccount: (body: DeleteAccountRequest) =>
    apiFetch<void>('/account', { method: 'DELETE', body }),
};
