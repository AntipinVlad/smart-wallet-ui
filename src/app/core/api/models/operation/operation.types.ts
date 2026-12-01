import type { Page } from '../common/common.interfaces';
import type { OperationDraft, OperationResponse, TransferDraft } from './operation.interfaces';

/** @schema Page_OperationResponse_ */
export type OperationsPage = Page<OperationResponse>;
/**
 * Discriminator: type.
 * @schemaNone discriminated union of the drafts
 */
export type Draft = OperationDraft | TransferDraft;
