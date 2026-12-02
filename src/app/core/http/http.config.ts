import type { HttpInterceptorFn } from '@angular/common/http';
import { authInterceptor } from '../auth/auth.interceptor';
import { errorInterceptor } from './error.interceptor';

/** First = outermost: authInterceptor sees the raw HttpErrorResponse, callers get ApiError. */
export const API_INTERCEPTORS: HttpInterceptorFn[] = [errorInterceptor, authInterceptor];
