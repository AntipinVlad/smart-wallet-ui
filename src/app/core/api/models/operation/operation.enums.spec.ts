import { OperationSortField, OperationType, TransferDirection } from './operation.enums';

describe('operation enums', () => {
  it('OperationType values and keys', () => {
    expect(Object.values(OperationType)).toEqual(['expense', 'income', 'transfer']);
    expect(OperationType.Expense).toBe('expense');
    expect(OperationType.Income).toBe('income');
    expect(OperationType.Transfer).toBe('transfer');
  });

  it('TransferDirection values and keys', () => {
    expect(Object.values(TransferDirection)).toEqual(['outgoing', 'incoming']);
    expect(TransferDirection.Outgoing).toBe('outgoing');
    expect(TransferDirection.Incoming).toBe('incoming');
  });

  it('OperationSortField values and keys', () => {
    expect(Object.values(OperationSortField)).toEqual(['created_at', 'amount']);
    expect(OperationSortField.CreatedAt).toBe('created_at');
    expect(OperationSortField.Amount).toBe('amount');
  });
});
