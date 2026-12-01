/** @schema OperationType */
export const OperationType = {
  Expense: 'expense',
  Income: 'income',
  Transfer: 'transfer',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

/** @schemaNone client-side value, not a schema */
export const TransferDirection = {
  Outgoing: 'outgoing',
  Incoming: 'incoming',
} as const;

export type TransferDirection = (typeof TransferDirection)[keyof typeof TransferDirection];

/**
 * Backend: schemas/operation.py.
 * @schemaNone sort field of a query param, not a schema
 */
export const OperationSortField = {
  CreatedAt: 'created_at',
  Amount: 'amount',
} as const;

export type OperationSortField = (typeof OperationSortField)[keyof typeof OperationSortField];
