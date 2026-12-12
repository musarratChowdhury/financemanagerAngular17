import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { FinancialAccount, FinancialAccountSummary } from '../../../../models/FinancialAccount';
import { ApiHealthService, ApiState } from '../../../services/api-health.service';
import { AuthService } from '../../../services/auth.service';
import { FinancialAccountService } from '../../../services/financial-account.service';
import { OfflineSyncService } from '../../../services/offline-sync.service';
import { StorageService } from '../../../services/storage.service';
import { AccountsComponent } from './accounts.component';

describe('AccountsComponent template', () => {
  let fixture: ComponentFixture<AccountsComponent>;

  const account: FinancialAccount = {
    id: 'a0e3c31e-4eab-4b6f-9f7d-98a09ac8e3d1',
    type: 'lent',
    name: 'Friend',
    openedOn: '2026-12-01',
    dueOn: null,
    status: 'active',
    note: null,
    interestRate: null,
    tenureMonths: null,
    installmentAmount: null,
    dueDay: null,
    expectedMaturityAmount: null,
    outstanding: 5000,
    version: 1,
    entries: [],
  };
  const summary: FinancialAccountSummary = {
    owedToYou: 5000,
    youOwe: 0,
    dpsAndFdr: 0,
    advancesAndDeposits: 0,
    netPositionExcludingCash: 5000,
    upcomingDues: [],
    transfersByMonth: {},
  };

  beforeEach(async () => {
    const service = {
      getAll: jasmine.createSpy('getAll').and.returnValue(of([account])),
      getSummary: jasmine.createSpy('getSummary').and.returnValue(of(summary)),
      getById: jasmine.createSpy('getById').and.returnValue(of(account)),
    };
    const online = signal<ApiState>('online');
    const health = {
      state: online,
      online: signal(true),
      degraded: signal(false),
      lastCheckedAt: signal<number | null>(Date.now()),
      checkNow: jasmine.createSpy('checkNow').and.returnValue(Promise.resolve('online')),
    };

    await TestBed.configureTestingModule({
      imports: [AccountsComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
        { provide: FinancialAccountService, useValue: service },
        {
          provide: OfflineSyncService,
          useValue: { syncing: false, pendingCount: signal(0), onSyncChange: () => () => undefined },
        },
        { provide: ApiHealthService, useValue: health },
        { provide: AuthService, useValue: { logout: () => of({}) } },
        { provide: StorageService, useValue: { getUser: () => ({}), clean: () => undefined } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountsComponent);
    fixture.detectChanges();
  });

  it('renders account summaries, account tabs and the account row', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Accounts');
    expect(text).toContain('Owed to you');
    expect(text).toContain('People');
    expect(text).toContain('Friend');
    // Money is rendered in the default currency (taka, suffix, no gap).
    expect(text).toContain('5,000tk');
    expect(fixture.nativeElement.querySelector('.acct-card')).not.toBeNull();
  });
});
