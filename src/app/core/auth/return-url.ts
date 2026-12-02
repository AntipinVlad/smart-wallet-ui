import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AUTH_PAGES } from './auth.constants';
import { isUnsafeRaw } from './auth.helpers';

/** Returns an app-internal URL (path + query) or `/` when the input is unsafe. Needs an injection context. */
export function sanitizeReturnUrl(url: string | null | undefined): string {
  if (!url || isUnsafeRaw(url)) {
    return '/';
  }
  const router = inject(Router);
  let tree;
  try {
    tree = router.parseUrl(url);
  } catch {
    return '/';
  }
  const group = tree.root.children['primary'];
  const segments = group ? group.segments.map((s) => s.path) : [];
  const hasBadSegment = segments.some(
    (s) => s === '.' || s === '..' || s.includes('/') || s.includes('\\'),
  );
  const first = segments[0];
  if (hasBadSegment || (first !== undefined && AUTH_PAGES.includes(first))) {
    return '/';
  }
  return router.serializeUrl(router.createUrlTree(segments, { queryParams: tree.queryParams }));
}
