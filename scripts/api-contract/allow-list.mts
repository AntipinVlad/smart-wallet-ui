import type { AllowEntry } from './compare.mts';

const MONEY_AS_STRING =
  'OpenAPI accepts number|string; the UI sends money as a string (never a float).';
const NEVER_NULL =
  'OpenAPI marks the field nullable; the UI omits the field instead of sending null.';

/** Intentional deviations between the hand-written models and the OpenAPI contract. */
export const ALLOW_LIST: readonly AllowEntry[] = [
  { schema: 'OperationRequest', property: 'amount', kind: 'type', reason: MONEY_AS_STRING },
  { schema: 'TransferRequest', property: 'amount', kind: 'type', reason: MONEY_AS_STRING },
  {
    schema: 'CreateWalletRequest',
    property: 'initial_balance',
    kind: 'type',
    reason: MONEY_AS_STRING,
  },
  { schema: 'UserUpdateRequest', property: 'timezone', kind: 'nullability', reason: NEVER_NULL },
  { schema: 'UserUpdateRequest', property: 'language', kind: 'nullability', reason: NEVER_NULL },
];

/**
 * OpenAPI schemas that are deliberately not modelled in the UI. Only backend-internal schemas
 * belong here: the framework validation-error schemas, which the backend replaces with ErrorResponse.
 */
export const IGNORED_SCHEMAS: readonly string[] = ['HTTPValidationError', 'ValidationError'];
