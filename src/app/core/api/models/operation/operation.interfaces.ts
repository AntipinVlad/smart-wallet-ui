import type { Currency } from '../common/common.enums';
import type { PageParams } from '../common/common.interfaces';
import type { OperationType } from './operation.enums';

// ---- Operations (schemas/operation.py) ----
// OperationRequest
export interface OperationRequest {
  wallet_id: number;
  amount: string;
  description?: string | null;
  created_at?: string | null;
}
// OperationResponse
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
// OperationListQuery (sort: "field,asc|desc" with fields of OperationSortField)
export interface OperationListQuery extends PageParams {
  sort?: string;
  wallet_id?: number | null;
  date_from?: string | null;
  date_to?: string | null;
}
// OperationSearchQuery
export interface OperationSearchQuery {
  q: string;
  limit?: number;
  wallet_id?: number | null;
  date_from?: string | null;
  date_to?: string | null;
}
// TransferRequest
export interface TransferRequest {
  from_wallet_id: number;
  to_wallet_id: number;
  amount: string;
  created_at?: string | null;
}
// ParseRequest
export interface ParseRequest {
  text: string;
}
// OriginalAmount
export interface OriginalAmount {
  amount: string;
  currency: Currency;
}
// DraftAmount (base of the drafts)
export interface DraftAmount {
  amount: string;
  currency: Currency | null;
  original: OriginalAmount | null;
  exchange_rate: string | null;
  created_at: string;
}
// OperationDraft
export interface OperationDraft extends DraftAmount {
  type: 'expense' | 'income';
  wallet_id: number | null;
  description: string;
}
// TransferDraft
export interface TransferDraft extends DraftAmount {
  type: 'transfer';
  from_wallet_id: number | null;
  to_wallet_id: number | null;
}
