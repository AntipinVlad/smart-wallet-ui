import type { Language } from '../common/common.enums';

// ---- User (schemas/user.py) ----
// UserCreateRequest
export interface UserCreateRequest {
  login: string;
  password: string;
  timezone: string;
  language?: Language;
}
// UserUpdateRequest (at least one field, none null)
export interface UserUpdateRequest {
  timezone?: string;
  language?: Language;
}
// UserResponse
export interface UserResponse {
  id: number;
  login: string;
  timezone: string;
  language: Language;
}
