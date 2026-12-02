import { ErrorCode } from '../api/models/error/error.enums';

export const BODY_PREFIX = 'body.';
/** Kind of field errors whose message is raw backend text (all other messages are i18n keys). */
export const SERVER_ERROR_KIND = 'server';
export const MIN_SERVER_ERROR_STATUS = 500;
export const KNOWN_CODES: readonly string[] = [...Object.values(ErrorCode), 'NETWORK_ERROR'];
export const TICK_MS = 1000;
