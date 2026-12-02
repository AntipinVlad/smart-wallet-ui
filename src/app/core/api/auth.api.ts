import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api.constants';
import type { LoginRequest } from './models/auth/auth.interfaces';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  login(body: LoginRequest): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/login`, body);
  }

  refresh(): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/refresh`, null);
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/auth/logout`, null);
  }
}
