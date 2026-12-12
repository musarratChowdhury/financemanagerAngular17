import { TestBed } from '@angular/core/testing';
import { DEFAULT_CURRENCY, currencySymbol, money, setCurrency } from '../_helpers/money';
import { CurrencyService } from './currency.service';
import { SettingsService } from './settings.service';

/** In-memory stand-in for the account-wide settings API. */
class SettingsStub {
  readonly values = new Map<string, string>();
  failReads = false;
  failWrites = false;

  async getString(key: string): Promise<string | null> {
    if (this.failReads) throw new Error('401 Unauthorized');
    const stored = this.values.get(key);
    return stored === undefined ? null : (JSON.parse(stored) as string);
  }

  async setString(key: string, value: string): Promise<void> {
    if (this.failWrites) throw new Error('API unavailable');
    this.values.set(key, JSON.stringify(value));
  }

  async remove(key: string): Promise<void> {
    this.values.delete(key);
  }
}

describe('CurrencyService', () => {
  let settings: SettingsStub;

  /** A fresh service, so the constructor's cache read is part of what is tested. */
  function create(): CurrencyService {
    settings = new SettingsStub();
    TestBed.configureTestingModule({
      providers: [CurrencyService, { provide: SettingsService, useValue: settings }],
    });

    return TestBed.inject(CurrencyService);
  }

  beforeEach(() => {
    localStorage.removeItem('syp-currency');
    setCurrency(DEFAULT_CURRENCY);
  });

  afterEach(() => {
    localStorage.removeItem('syp-currency');
    setCurrency(DEFAULT_CURRENCY);
  });

  it('starts on the taka with nothing cached and nothing stored', () => {
    const service = create();

    expect(service.code()).toBe(DEFAULT_CURRENCY);
    expect(money(1000)).toBe('1,000tk');
  });

  it('paints a cached code before any request resolves', () => {
    localStorage.setItem('syp-currency', 'USD');

    const service = create();

    expect(service.code()).toBe('USD');
    expect(money(1000)).toBe('$1,000');
  });

  it('applies the code stored on the account', async () => {
    const service = create();
    settings.values.set('Currency', JSON.stringify('EUR'));

    await service.load();

    expect(service.code()).toBe('EUR');
    expect(money(1000)).toBe('€1,000');
    expect(localStorage.getItem('syp-currency')).toBe('EUR');
  });

  it('falls back to the default when the account has no choice stored', async () => {
    localStorage.setItem('syp-currency', 'USD');
    const service = create();

    await service.load();

    expect(service.code()).toBe(DEFAULT_CURRENCY);
  });

  it('keeps the current currency when the request fails', async () => {
    const service = create();
    await service.save('GBP');

    settings.failReads = true;
    await service.load();

    expect(service.code()).toBe('GBP');
    expect(money(1000)).toBe('£1,000');
  });

  it('switches immediately when saving, and stores the code', async () => {
    const service = create();

    await service.save('usd');

    expect(service.code()).toBe('USD');
    expect(settings.values.get('Currency')).toBe(JSON.stringify('USD'));
    expect(localStorage.getItem('syp-currency')).toBe('USD');
  });

  it('rejects when the save failed but has already switched', async () => {
    const service = create();
    settings.failWrites = true;

    await expectAsync(service.save('USD')).toBeRejected();

    expect(service.code()).toBe('USD');
    expect(money(1000)).toBe('$1,000');
  });

  it('reset drops the account choice and returns to the taka', async () => {
    const service = create();
    await service.save('USD');

    await service.reset();

    expect(service.code()).toBe(DEFAULT_CURRENCY);
    expect(settings.values.has('Currency')).toBe(false);
    expect(localStorage.getItem('syp-currency')).toBe(DEFAULT_CURRENCY);
  });

  it('offers the same catalogue the formatter understands', () => {
    const service = create();

    for (const option of service.options) {
      setCurrency(option.code);
      expect(currencySymbol()).toBe(option.symbol);
      expect(money(1000)).not.toContain('undefined');
    }
  });
});
