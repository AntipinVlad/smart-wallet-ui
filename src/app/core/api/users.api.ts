import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api.constants';
import type { UserCreateRequest, UserResponse } from './models/user/user.interfaces';

@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);

  create(body: UserCreateRequest): Observable<UserResponse> {
    return this.http.post<UserResponse>(`${API_BASE_URL}/users`, body);
  }

  me(): Observable<UserResponse> {
    return this.http.get<UserResponse>(`${API_BASE_URL}/users/me`);
  }
}
