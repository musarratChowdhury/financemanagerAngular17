import { Injectable, computed, inject } from '@angular/core';
import {
  CURRENCIES,
  Currency,
  DEFAULT_CURRENCY,
  currentCurrency,
  setCurrency,
} from '../_helpers/money';
import { SETTING_KEYS, SettingsService } from './settings.service';

const STORAGE_KEY = 'syp-currency';

/**
 * The currency every amount is displayed in.
 *
 * The choice is stored on the server (`Settings`, key `Currency`) so it follows
 * the account rather than the browser, exactly like the receipt-scan model.
 * `localStorage` is a write-through cache in both directions: it paints the right
 * symbol before the first request completes, and it survives an offline change
 * that the server never received.
 *
 * The formatter itself lives in `_helpers/money.ts` — this service only loads and
 * persists the code, then hands it to `setCurrency()`. That keeps one source of
 * truth for what is on screen: the signal `money()` reads while it formats.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private readonly settings = inject(SettingsService);

  /** The currency in force. Derived from the formatter, so it cannot drift from what is rendered. */
  readonly currency = computed<Currency>(() => currentCurrency());

  readonly code = computed(() => this.currency().code);

  readonly symbol = computed(() => this.currency().symbol);

  /** What the picker offers. */
  readonly options = CURRENCIES;

  constructor() {
    // Paint the last known choice straight away, before any request.
    setCurrency(readCached());
  }

  /**
   * Reconciles with the account setting. Never throws: before sign-in every call
   * is a 401, and an unreachable API must not stop the app loading.
   *
   * The account is the source of truth. No stored value means the account is on
   * the default — which is what makes "reset to taka on every device" true: the
   * other devices see the setting disappear and fall back. The cost is that a
   * change made offline is reverted once the server becomes reachable, which is
   * honest, because the settings screen already told the user it did not save.
   */
  async load(): Promise<void> {
    try {
      const stored = await this.settings.getString(SETTING_KEYS.currency);
      this.apply(stored ?? DEFAULT_CURRENCY);
    } catch {
      // Offline, signed out, or an API older than this screen: keep what we have.
    }
  }

  /**
   * Switches currency now, then saves it for the account. The returned promise
   * rejects when the server write failed, so the caller can say so — the switch
   * itself has already happened.
   */
  async save(code: string): Promise<void> {
    const next = this.apply(code);
    await this.settings.setString(SETTING_KEYS.currency, next.code);
  }

  /** Drops the account choice, so the built-in default is in use everywhere. */
  async reset(): Promise<void> {
    this.apply(DEFAULT_CURRENCY);
    await this.settings.remove(SETTING_KEYS.currency);
  }

  private apply(code: string | null | undefined): Currency {
    const next = setCurrency(code);
    writeCached(next.code);
    return next;
  }
}

function readCached(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeCached(code: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Private mode / storage full: the choice simply will not survive a reload.
  }
}
