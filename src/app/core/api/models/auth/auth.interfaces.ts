// ---- Auth (schemas/auth.py) ----
/** @schema LoginRequest */
export interface LoginRequest {
  login: string;
  password: string;
}
/** @schemaNone client-side auth token pair, not in OpenAPI */
export interface TokenPair {
  access_token: string;
  refresh_token: string;
}
