import {
  DEFAULT_CURRENCY,
  currencyFor,
  currencySymbol,
  money,
  moneyExact,
  moneyNegative,
  setCurrency,
} from './money';

describe('currency formatting', () => {
  afterEach(() => setCurrency(DEFAULT_CURRENCY));

  it('defaults to the taka, written as a suffix with no gap', () => {
    expect(DEFAULT_CURRENCY).toBe('BDT');
    expect(money(1000)).toBe('1,000tk');
    expect(currencySymbol()).toBe('tk');
  });

  it('never renders a non-number as a bare symbol', () => {
    expect(money(0)).toBe('0tk');
    expect(money(null)).toBe('0tk');
    expect(money(undefined)).toBe('0tk');
    expect(money(Number.NaN)).toBe('0tk');
  });

  it('rounds headline figures but keeps cents where precision matters', () => {
    expect(money(12480.4)).toBe('12,480tk');
    expect(moneyExact(570)).toBe('570.00tk');
    expect(moneyExact(0.5)).toBe('0.50tk');
  });

  it('marks overspend with a leading minus', () => {
    expect(moneyNegative(-1250)).toBe('−1,250tk');
    expect(moneyNegative(1250)).toBe('1,250tk');
  });

  it('puts a prefix currency before the number', () => {
    setCurrency('USD');
    expect(money(1000)).toBe('$1,000');
    expect(moneyExact(570)).toBe('$570.00');
    expect(currencySymbol()).toBe('$');
  });

  it('switches back and forth without losing the format', () => {
    setCurrency('EUR');
    expect(money(1000)).toBe('€1,000');

    setCurrency('BDT');
    expect(money(1000)).toBe('1,000tk');
  });

  it('accepts a lower-case or padded code', () => {
    expect(currencyFor(' usd ').code).toBe('USD');
    expect(currencyFor('bdt').code).toBe('BDT');
  });

  it('falls back to the default for a blank code', () => {
    expect(currencyFor(null).code).toBe(DEFAULT_CURRENCY);
    expect(currencyFor('   ').code).toBe(DEFAULT_CURRENCY);
  });

  it('shows an unknown code as the code rather than a borrowed symbol', () => {
    setCurrency('XYZ');
    expect(money(1000)).toBe('1,000 XYZ');
  });
});
