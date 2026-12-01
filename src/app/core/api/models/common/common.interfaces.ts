// ---- Pagination (schemas/pagination.py) ----
// PageParams
export interface PageParams {
  page?: number;
  size?: number;
}
// Page[T]
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

// ---- Health (schemas/health.py) ----
// HealthResponse
export interface HealthResponse {
  status: 'ok';
}
