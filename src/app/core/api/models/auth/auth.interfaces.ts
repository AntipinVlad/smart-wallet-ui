// ---- Auth (schemas/auth.py) ----
// LoginRequest
export interface LoginRequest {
  login: string;
  password: string;
}
// TokenPair
export interface TokenPair {
  access_token: string;
  refresh_token: string;
}
