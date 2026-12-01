import { expectTypeOf } from 'vitest';

import { Currency, Language } from './common.enums';

describe('common enums', () => {
  it('Currency lists exactly the 15 lowercase currency codes', () => {
    expect(Object.values(Currency)).toEqual([
      'uah',
      'usd',
      'eur',
      'gbp',
      'jpy',
      'chf',
      'cny',
      'cad',
      'aud',
      'hkd',
      'sgd',
      'sek',
      'nok',
      'krw',
      'nzd',
    ]);
  });

  it('Currency keys are PascalCase of the value', () => {
    expect(Currency.Uah).toBe('uah');
    expect(Currency.Usd).toBe('usd');
    expect(Currency.Nzd).toBe('nzd');
  });

  it('Language is uk and en', () => {
    expect(Object.values(Language)).toEqual(['uk', 'en']);
    expect(Language.Uk).toBe('uk');
    expect(Language.En).toBe('en');
  });

  it('enum constants are usable as their same-named types', () => {
    const currency: Currency = Currency.Eur;
    const language: Language = Language.Uk;

    expectTypeOf<'UAH'>().not.toExtend<Currency>();
    expect([currency, language]).toHaveLength(2);
  });
});
