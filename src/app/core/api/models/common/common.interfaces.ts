// ---- Pagination (schemas/pagination.py) ----
/** @schemaNone client-side pagination query params */
export interface PageParams {
  page?: number;
  size?: number;
}
/** @schemaNone generic wrapper; instantiated as OperationsPage */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

// ---- Health (schemas/health.py) ----
/** @schema HealthResponse */
export interface HealthResponse {
  status: 'ok';
}
