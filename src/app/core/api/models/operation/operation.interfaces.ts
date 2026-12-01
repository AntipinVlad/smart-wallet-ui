import type { Currency } from '../common/common.enums';
import type { PageParams } from '../common/common.interfaces';
import type { OperationType } from './operation.enums';

// ---- Operations (schemas/operation.py) ----
/** @schema OperationRequest */
export interface OperationRequest {
  wallet_id: number;
  amount: string;
  description?: string | null;
  created_at?: string | null;
}
/** @schema OperationResponse */
export interface OperationResponse {
  id: number;
  wallet_id: number;
  type: OperationType;
  amount: string;
  currency: Currency;
  category: string | null;
  subcategory: string | null;
  transfer_id: string | null;
  created_at: string;
  description: string | null;
}
/**
 * sort: "field,asc|desc" with fields of OperationSortField.
 * @schemaNone query params, not validated
 */
export interface OperationListQuery extends PageParams {
  sort?: string;
  wallet_id?: number | null;
  date_from?: string | null;
  date_to?: string | null;
}
/** @schemaNone query params, not validated */
export interface OperationSearchQuery {
  q: string;
  limit?: number;
  wallet_id?: number | null;
  date_from?: string | null;
  date_to?: string | null;
}
/** @schema TransferRequest */
export interface TransferRequest {
  from_wallet_id: number;
  to_wallet_id: number;
  amount: string;
  created_at?: string | null;
}
/** @schema ParseRequest */
export interface ParseRequest {
  text: string;
}
/** @schema OriginalAmount */
export interface OriginalAmount {
  amount: string;
  currency: Currency;
}
/**
 * Base of the drafts.
 * @schemaNone shared base of the drafts, no schema of its own
 */
export interface DraftAmount {
  amount: string;
  currency: Currency | null;
  original: OriginalAmount | null;
  exchange_rate: string | null;
  created_at: string;
}
/** @schema OperationDraft */
export interface OperationDraft extends DraftAmount {
  type: 'expense' | 'income';
  wallet_id: number | null;
  description: string;
}
/** @schema TransferDraft */
export interface TransferDraft extends DraftAmount {
  type: 'transfer';
  from_wallet_id: number | null;
  to_wallet_id: number | null;
}
