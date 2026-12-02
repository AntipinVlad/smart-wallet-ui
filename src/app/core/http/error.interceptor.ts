import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { isApiRequest } from '../api/api.helpers';
import { toApiError } from './error.interceptor.helpers';

export const errorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((error: unknown) =>
      throwError(() =>
        isApiRequest(req.url) && error instanceof HttpErrorResponse ? toApiError(error) : error,
      ),
    ),
  );
