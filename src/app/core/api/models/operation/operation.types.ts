import type { Page } from '../common/common.interfaces';
import type { OperationDraft, OperationResponse, TransferDraft } from './operation.interfaces';

// Page[OperationResponse]
export type OperationsPage = Page<OperationResponse>;
// Draft (discriminator: type)
export type Draft = OperationDraft | TransferDraft;
