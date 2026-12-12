import { signal } from '@angular/core';

/**
 * Currency helpers.
 *
 * The default currency is the Bangladeshi taka, rendered as a suffix with no gap
 * — `1000tk` — because that is how amounts are written here. The user can pick a
 * different currency under Settings, so the symbol is *not* a constant: it lives
 * in a module-level signal that `money()` reads.
 *
 * Reading a signal inside a template-called function is what makes the whole app
 * repaint when the currency changes: the template consumes the signal while it
 * renders, so `setCurrency()` invalidates every view that shows an amount
 * without a single `| currency` pipe being added to 90-odd call sites.
 */
export type CurrencyPosition = 'prefix' | 'suffix';

export interface Currency {
  /** ISO-4217 code — the value stored in the API's `Currency` setting. */
  code: string;
  /** Spoken name, for the settings picker. */
  label: string;
  /** What is actually rendered next to the number. */
  symbol: string;
  position: CurrencyPosition;
  /** `1000 tk` when true, `1000tk` when false. */
  space: boolean;
}

/** Used until the account setting says otherwise. */
export const DEFAULT_CURRENCY = 'BDT';

/**
 * Currencies the picker offers. Adding one is a client change only: the API
 * stores whatever three-letter code it is given.
 */
export const CURRENCIES: readonly Currency[] = [
  { code: 'BDT', label: 'Bangladeshi taka', symbol: 'tk', position: 'suffix', space: false },
  { code: 'USD', label: 'US dollar', symbol: '$', position: 'prefix', space: false },
  { code: 'EUR', label: 'Euro', symbol: '€', position: 'prefix', space: false },
  { code: 'GBP', label: 'British pound', symbol: '£', position: 'prefix', space: false },
  { code: 'INR', label: 'Indian rupee', symbol: '₹', position: 'prefix', space: false },
  { code: 'PKR', label: 'Pakistani rupee', symbol: '₨', position: 'prefix', space: false },
  { code: 'AED', label: 'UAE dirham', symbol: 'AED', position: 'prefix', space: true },
  { code: 'SAR', label: 'Saudi riyal', symbol: 'SAR', position: 'prefix', space: true },
  { code: 'MYR', label: 'Malaysian ringgit', symbol: 'RM', position: 'prefix', space: true },
  { code: 'SGD', label: 'Singapore dollar', symbol: 'S$', position: 'prefix', space: false },
];

/**
 * The definition for a code, falling back to the default for anything blank.
 *
 * An unknown three-letter code renders as the code itself (`1000 XYZ`) rather
 * than borrowing another currency's symbol — a wrong symbol on a money figure
 * is worse than an ugly one.
 */
export function currencyFor(code: string | null | undefined): Currency {
  const normalized = (code ?? '').trim().toUpperCase();
  const known = CURRENCIES.find((currency) => currency.code === normalized);
  if (known) return known;

  if (!normalized) return CURRENCIES[0];

  return {
    code: normalized,
    label: normalized,
    symbol: normalized,
    position: 'suffix',
    space: true,
  };
}

const activeCurrency = signal<Currency>(currencyFor(DEFAULT_CURRENCY));

/** The currency in force right now. */
export function currentCurrency(): Currency {
  return activeCurrency();
}

export function currencyCode(): string {
  return activeCurrency().code;
}

/** `tk`, `$`, … — for labels such as "Monthly limit (tk)". */
export function currencySymbol(): string {
  return activeCurrency().symbol;
}

/** Switches currency app-wide. Returns the definition that took effect. */
export function setCurrency(code: string | null | undefined): Currency {
  const next = currencyFor(code);
  activeCurrency.set(next);
  return next;
}

const numberFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const decimalFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Puts the symbol on the side of the number the currency expects. */
function withSymbol(formatted: string): string {
  const currency = activeCurrency();
  const gap = currency.space ? ' ' : '';
  return currency.position === 'prefix'
    ? `${currency.symbol}${gap}${formatted}`
    : `${formatted}${gap}${currency.symbol}`;
}

/** `12,480tk` — no decimals, matching the design's headline figures. */
export function money(value: number | null | undefined): string {
  const n = Number(value);
  return withSymbol(numberFormat.format(isFinite(n) ? Math.round(n) : 0));
}

/** `570.00tk` — used where unit prices need precision. */
export function moneyExact(value: number | null | undefined): string {
  const n = Number(value);
  return withSymbol(decimalFormat.format(isFinite(n) ? n : 0));
}

/** `−12,480tk` — the design marks overspend with a true minus sign. */
export function moneyNegative(value: number | null | undefined): string {
  const n = Number(value) || 0;
  return `${n < 0 ? '−' : ''}${money(Math.abs(n))}`;
}

/** `39.5%` */
export function percent(value: number, digits = 1): string {
  if (!isFinite(value)) return '0%';
  return `${value.toFixed(digits)}%`;
}

/** `18 Oct` */
export function shortDate(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })}`;
}

/**
 * `18 Oct,26` — a short date that still carries the year.
 *
 * Ledger rows span years, and `shortDate` cannot tell 2023 from 2026, so tables
 * that list dated entries use this instead. The year is the last two digits,
 * matching how the design reads.
 */
export function shortDateWithYear(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '—';
  const month = d.toLocaleString('en-US', { month: 'short' });
  return `${d.getDate()} ${month},${`${d.getFullYear()}`.slice(-2)}`;
}

/** `18 Oct 2026` */
export function longDate(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${d.toLocaleString('en-US', {
    month: 'short',
  })} ${d.getFullYear()}`;
}

/** `yyyy-MM-dd` for <input type="date"> */
export function isoDate(value: Date | string | null | undefined): string {
  const d = value instanceof Date ? value : value ? new Date(value) : new Date();
  if (isNaN(d.getTime())) return '';
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * `yyyy-MM-ddT00:00:00.000Z` — the wire format for a calendar date.
 *
 * A bare `yyyy-MM-dd` is rejected by the API: it deserialises to a DateTime with
 * Kind=Unspecified, and Npgsql refuses to write that into a `timestamp with
 * time zone` column, so the insert fails with a 500. Pinning the date to UTC
 * midnight keeps the stored calendar day the same while giving the server an
 * unambiguous instant.
 */
export function isoUtcDate(value: Date | string | null | undefined): string {
  const day = isoDate(value);
  return day ? `${day}T00:00:00.000Z` : '';
}

/**
 * `Nov 14, 2026` for a calendar date.
 *
 * A `date` column arrives as `yyyy-MM-dd` with no timezone, so it must be read
 * as a local calendar day. Passing it to `new Date()` treats it as UTC midnight,
 * which renders as the day before anywhere west of Greenwich.
 */
export function dateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return '—';
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Greeting used by the dashboard headline. */
export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
