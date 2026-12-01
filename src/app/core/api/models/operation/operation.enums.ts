// OperationType
export const OperationType = {
  Expense: 'expense',
  Income: 'income',
  Transfer: 'transfer',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

// TransferDirection
export const TransferDirection = {
  Outgoing: 'outgoing',
  Incoming: 'incoming',
} as const;

export type TransferDirection = (typeof TransferDirection)[keyof typeof TransferDirection];

// schemas/operation.py OperationSortField
export const OperationSortField = {
  CreatedAt: 'created_at',
  Amount: 'amount',
} as const;

export type OperationSortField = (typeof OperationSortField)[keyof typeof OperationSortField];
