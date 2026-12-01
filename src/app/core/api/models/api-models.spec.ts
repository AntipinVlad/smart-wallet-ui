import type {
  CategoriesResponse,
  CategoryTotal,
  SummaryResponse,
  TimelineResponse,
  TipsResponse,
} from './analytics/analytics.interfaces';
import type { PeriodPreset, ReportType, TimelineStep, TipKind } from './analytics/analytics.enums';
import type { Currency, Language } from './common/common.enums';
import type { ErrorResponse } from './error/error.interfaces';
import type { OperationType } from './operation/operation.enums';
import type {
  OperationDraft,
  OperationResponse,
  TransferDraft,
} from './operation/operation.interfaces';
import type { Draft, OperationsPage } from './operation/operation.types';
import type { UserCreateRequest, UserResponse, UserUpdateRequest } from './user/user.interfaces';
import type { CreateWalletRequest, TotalBalance, WalletResponse } from './wallet/wallet.interfaces';

// Compile-time contract: this file fails to compile if the model files drift from the backend JSON.
// `@ts-expect-error` lines fail compilation when the error they expect disappears.

function describeDraft(draft: Draft): string {
  if (draft.type === 'transfer') {
    const narrowed: TransferDraft = draft;
    // @ts-expect-error wallet_id exists only on expense/income drafts
    void narrowed.wallet_id;
    return `${narrowed.from_wallet_id ?? 'none'}->${narrowed.to_wallet_id ?? 'none'}`;
  }
  const narrowed: OperationDraft = draft;
  const kind: 'expense' | 'income' = narrowed.type;
  // @ts-expect-error from_wallet_id exists only on transfer drafts
  void narrowed.from_wallet_id;
  return `${kind}:${narrowed.description}`;
}

describe('api models (compile-time contract)', () => {
  it('models money as string and nullable fields as T | null (OperationResponse)', () => {
    const operation = {
      id: 1,
      wallet_id: 2,
      type: 'expense',
      amount: '1250.50',
      currency: 'uah',
      category: null,
      subcategory: null,
      transfer_id: null,
      created_at: '2026-01-05T10:00:00Z',
      description: null,
    } satisfies OperationResponse;

    // @ts-expect-error money is a string, not a number
    const bad: OperationResponse = { ...operation, amount: 1250.5 };

    expect(operation.amount).toBe('1250.50');
    expect(bad).toBeDefined();
  });

  it('models wallet balances as strings with lowercase currency', () => {
    const wallet = {
      id: 1,
      name: 'Main',
      balance: '10.00',
      currency: 'usd',
    } satisfies WalletResponse;
    const total = { total_balance: '10.00', currency: 'eur' } satisfies TotalBalance;
    // @ts-expect-error currencies are lowercase
    const upper: Currency = 'UAH';

    expect(wallet.balance).toBe('10.00');
    expect(total.total_balance).toBe('10.00');
    expect(upper).toBeDefined();
  });

  it('keeps optional request fields optional (CreateWalletRequest, UserUpdateRequest)', () => {
    const minimal = { name: 'Cash' } satisfies CreateWalletRequest;
    const full = {
      name: 'Cash',
      initial_balance: '0',
      currency: 'uah',
    } satisfies CreateWalletRequest;
    const onlyTimezone = { timezone: 'Europe/Kyiv' } satisfies UserUpdateRequest;
    const onlyLanguage = { language: 'en' } satisfies UserUpdateRequest;
    const create = {
      login: 'a',
      password: 'secret123',
      timezone: 'Europe/Kyiv',
    } satisfies UserCreateRequest;

    expect([minimal, full, onlyTimezone, onlyLanguage, create]).toHaveLength(5);
  });

  it('restricts enums to lowercase string-literal unions', () => {
    const language: Language = 'uk';
    const operationType: OperationType = 'transfer';
    const period: PeriodPreset = 'quarter';
    const step: TimelineStep = 'week';
    const report: ReportType = 'income';
    const kind: TipKind = 'advice';
    // @ts-expect-error unknown language
    const badLanguage: Language = 'de';
    // @ts-expect-error unknown tip kind
    const badKind: TipKind = 'Advice';

    expect([
      language,
      operationType,
      period,
      step,
      report,
      kind,
      badLanguage,
      badKind,
    ]).toHaveLength(8);
  });

  it('narrows Draft by the type discriminator', () => {
    const base = {
      amount: '100.00',
      currency: null,
      original: null,
      exchange_rate: null,
      created_at: '2026-01-05T10:00:00Z',
    };
    const expense = {
      ...base,
      type: 'expense',
      wallet_id: null,
      description: 'Coffee',
    } satisfies Draft;
    const transfer = {
      ...base,
      type: 'transfer',
      from_wallet_id: 1,
      to_wallet_id: null,
    } satisfies Draft;
    const converted = {
      ...base,
      type: 'income',
      wallet_id: 3,
      description: 'Salary',
      currency: 'uah',
      original: { amount: '10.00', currency: 'usd' },
      exchange_rate: '41.5',
    } satisfies Draft;

    expect(describeDraft(expense)).toBe('expense:Coffee');
    expect(describeDraft(transfer)).toBe('1->none');
    expect(describeDraft(converted)).toBe('income:Salary');
  });

  it('models a paginated operations page', () => {
    const page = { items: [], total: 0, page: 1, size: 20, pages: 0 } satisfies OperationsPage;

    expect(page.items).toEqual([]);
  });

  it('models analytics summary: money strings, share/change_percent numbers, nullable change', () => {
    const category = {
      category: 'food',
      amount: '300.00',
      share: 42.5,
      operations: 3,
      previous_amount: '0.00',
      change_percent: null,
      subcategories: [
        {
          subcategory: 'groceries',
          amount: '300.00',
          share: 42.5,
          operations: 3,
          previous_amount: '0.00',
          change_percent: null,
        },
      ],
    } satisfies CategoryTotal;
    const summary = {
      period: { date_from: '2026-01-01', date_to: '2026-01-31' },
      currency: 'uah',
      wallet_id: null,
      income: '1000.00',
      expense: '300.00',
      net: '700.00',
      expense_by_category: [category],
      income_by_category: [],
      previous: {
        period: { date_from: '2025-12-01', date_to: '2025-12-31' },
        income: '0.00',
        expense: '0.00',
        net: '0.00',
        income_change_percent: null,
        expense_change_percent: 12.5,
      },
    } satisfies SummaryResponse;
    // @ts-expect-error share is a number
    const bad: CategoryTotal = { ...category, share: '42.5' };

    expect(summary.expense_by_category[0]?.share).toBe(42.5);
    expect(bad).toBeDefined();
  });

  it('models chart responses with numeric data and keyed datasets', () => {
    const categories = {
      period: { date_from: '2026-01-01', date_to: '2026-01-31' },
      previous_period: { date_from: '2025-12-01', date_to: '2025-12-31' },
      currency: 'uah',
      wallet_id: 5,
      type: 'expense',
      labels: ['food'],
      datasets: [
        { key: 'current', data: [300.5] },
        { key: 'previous', data: [0] },
      ],
    } satisfies CategoriesResponse;
    const timeline = {
      period: { date_from: '2026-01-01', date_to: '2026-01-31' },
      currency: 'uah',
      wallet_id: null,
      group_by: 'day',
      labels: ['2026-01-01'],
      datasets: [
        { key: 'income', data: [1] },
        { key: 'expense', data: [2] },
        { key: 'net', data: [-1] },
      ],
    } satisfies TimelineResponse;

    expect(categories.datasets).toHaveLength(2);
    expect(timeline.datasets).toHaveLength(3);
  });

  it('models tips with nullable summary and category', () => {
    const tips = {
      period: { date_from: '2026-01-01', date_to: '2026-01-31' },
      currency: 'uah',
      wallet_id: null,
      language: 'en',
      summary: null,
      tips: [{ kind: 'warning', category: null, text: 'Spending grew' }],
    } satisfies TipsResponse;

    expect(tips.tips[0]?.kind).toBe('warning');
  });

  it('models the error body with optional details', () => {
    const plain = {
      error: { code: 'WALLET_NOT_FOUND', message: 'Wallet not found' },
    } satisfies ErrorResponse;
    const validation = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid',
        details: [{ field: 'body.login', message: 'Field required' }],
      },
    } satisfies ErrorResponse;

    expect([plain, validation]).toHaveLength(2);
  });

  it('models the user response', () => {
    const user = {
      id: 1,
      login: 'a',
      timezone: 'Europe/Kyiv',
      language: 'uk',
    } satisfies UserResponse;

    expect(user.language).toBe('uk');
  });
});
