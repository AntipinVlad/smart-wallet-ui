import { HttpContextToken } from '@angular/common/http';

export const AUTH_PATH = '/api/v1/auth/';
export const IS_RETRY = new HttpContextToken<boolean>(() => false);

export const AUTH_PAGES: readonly string[] = ['login', 'register'];
export const LAST_CONTROL_OR_SPACE_CODE = 0x20;
