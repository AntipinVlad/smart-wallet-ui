import { API_PREFIX } from './api.constants';

export function isApiRequest(url: string): boolean {
  return url.startsWith(API_PREFIX);
}
