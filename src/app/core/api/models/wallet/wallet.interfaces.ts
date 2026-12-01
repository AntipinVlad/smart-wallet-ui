import type { Currency } from '../common/common.enums';

// ---- Wallet (schemas/wallet.py) ----
// CreateWalletRequest
export interface CreateWalletRequest {
  name: string;
  initial_balance?: string;
  currency?: Currency;
}
// WalletResponse
export interface WalletResponse {
  id: number;
  name: string;
  balance: string;
  currency: Currency;
}
// TotalBalance
export interface TotalBalance {
  total_balance: string;
  currency: Currency;
}
