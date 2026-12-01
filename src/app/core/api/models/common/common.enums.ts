/**
 * Backend class CurrencyEnum (app/enums.py), lowercase values.
 * @schema CurrencyEnum
 */
export const Currency = {
  Uah: 'uah',
  Usd: 'usd',
  Eur: 'eur',
  Gbp: 'gbp',
  Jpy: 'jpy',
  Chf: 'chf',
  Cny: 'cny',
  Cad: 'cad',
  Aud: 'aud',
  Hkd: 'hkd',
  Sgd: 'sgd',
  Sek: 'sek',
  Nok: 'nok',
  Krw: 'krw',
  Nzd: 'nzd',
} as const;

export type Currency = (typeof Currency)[keyof typeof Currency];

/** @schema Language */
export const Language = {
  Uk: 'uk',
  En: 'en',
} as const;

export type Language = (typeof Language)[keyof typeof Language];
