import type { Currency } from '../common/common.enums';

// ---- Wallet (schemas/wallet.py) ----
/** @schema CreateWalletRequest */
export interface CreateWalletRequest {
  name: string;
  initial_balance?: string;
  currency?: Currency;
}
/** @schema WalletResponse */
export interface WalletResponse {
  id: number;
  name: string;
  balance: string;
  currency: Currency;
}
/** @schema TotalBalance */
export interface TotalBalance {
  total_balance: string;
  currency: Currency;
}
