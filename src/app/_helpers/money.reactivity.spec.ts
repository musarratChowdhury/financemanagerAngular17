import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_CURRENCY, money, setCurrency } from './money';

/**
 * `money()` is called straight from templates (`{{ money(x) }}`) at ~90 call
 * sites, so a currency change has to invalidate those views on its own — there is
 * no pipe to re-evaluate and nothing marks the component dirty.
 *
 * That works because the formatter reads the currency signal while the template
 * renders, which makes the view a consumer of it. This spec is what proves the
 * mechanism: no `detectChanges()` after the switch, only Angular reacting.
 */
@Component({
  standalone: true,
  template: `<span id="headline">{{ money(1000) }}</span>`,
})
class MoneyHostComponent {
  readonly money = money;
}

describe('currency reactivity', () => {
  afterEach(() => setCurrency(DEFAULT_CURRENCY));

  it('repaints a rendered amount when the currency changes', async () => {
    await TestBed.configureTestingModule({ imports: [MoneyHostComponent] }).compileComponents();

    const fixture = TestBed.createComponent(MoneyHostComponent);
    fixture.autoDetectChanges();

    const headline = () =>
      (fixture.nativeElement.querySelector('#headline') as HTMLElement).textContent?.trim();

    expect(headline()).toBe('1,000tk');

    setCurrency('USD');
    await fixture.whenStable();

    expect(headline()).toBe('$1,000');

    setCurrency('BDT');
    await fixture.whenStable();

    expect(headline()).toBe('1,000tk');
  });
});
