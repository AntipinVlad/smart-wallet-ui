import type { Language } from '../common/common.enums';

// ---- User (schemas/user.py) ----
/** @schema UserCreateRequest */
export interface UserCreateRequest {
  login: string;
  password: string;
  timezone: string;
  language?: Language;
}
/**
 * At least one field, none null.
 * @schema UserUpdateRequest
 */
export interface UserUpdateRequest {
  timezone?: string;
  language?: Language;
}
/** @schema UserResponse */
export interface UserResponse {
  id: number;
  login: string;
  timezone: string;
  language: Language;
}
