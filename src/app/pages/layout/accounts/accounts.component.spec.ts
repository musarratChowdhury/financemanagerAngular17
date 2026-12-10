import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { FinancialAccount, FinancialAccountSummary, FinancialAccountType } from '../../../../models/FinancialAccount';
import { FinancialAccountService } from '../../../services/financial-account.service';
import { OfflineSyncService } from '../../../services/offline-sync.service';
import { AccountsComponent, formatDateOnly, localDateString } from './accounts.component';

describe('AccountsComponent', () => {
  function offlineSyncStub() {
    const stub = {
      syncing: false,
      pendingCount: signal(0),
      listener: undefined as (() => void) | undefined,
      onSyncChange(listener: () => void): () => void {
        stub.listener = listener;
        return () => { stub.listener = undefined; };
      },
    };
    return stub;
  }

  function component(
    accountService = {} as FinancialAccountService,
    offlineSync = offlineSyncStub(),
    routeParams: Record<string, string> = {},
  ): AccountsComponent {
    const route = { paramMap: of(convertToParamMap(routeParams)) } as ActivatedRoute;
    return new AccountsComponent(
      accountService, route, {} as Router, offlineSync as unknown as OfflineSyncService);
  }

  function account(type: FinancialAccountType, outstanding: number): FinancialAccount {
    return {
      id: 'account-id', type, name: 'Test account', openedOn: '2026-01-01', dueOn: null,
      status: 'active', note: null, interestRate: null, tenureMonths: null,
      installmentAmount: null, dueDay: null, expectedMaturityAmount: null,
      outstanding, version: 0, entries: [],
    };
  }

  it('creates local calendar date strings without converting through UTC', () => {
    const date = new Date(2026, 2, 1, 0, 15);

    expect(localDateString(date)).toBe('2026-03-01');
    expect(formatDateOnly('2026-03-01')).toContain('Mar 1, 2026');
  });

  it('previews rent applied from an advance as zero cash effect and one rent expense', () => {
    const page = component();
    page.selectedAccount.set(account('rent_advance', 9000));
    page.beginAction('apply-rent');
    page.entryDraft.principalAmount = 3000;

    expect(page.previewPrincipalDelta()).toBe(-3000);
    expect(page.previewExpense()).toBe(3000);
    expect(page.previewCashEffect()).toBe(0);
  });

  it('previews an EMI as principal transfer plus interest expense', () => {
    const page = component();
    page.selectedAccount.set(account('loan', 100000));
    page.beginAction('loan-payment');
    page.entryDraft.principalAmount = 8000;
    page.entryDraft.expenseAmount = 2000;

    expect(page.previewCashEffect()).toBe(-10000);
  });

  it('classifies maturity proceeds above principal as income', () => {
    const page = component();
    page.selectedAccount.set(account('dps', 60000));
    page.beginAction('maturity');
    page.entryDraft.receivedAmount = 70000;

    expect(page.previewPrincipalDelta()).toBe(-60000);
    expect(page.previewIncome()).toBe(10000);
    expect(page.previewExpense()).toBe(0);
    expect(page.previewCashEffect()).toBe(70000);
  });

  it('suggests the stored installment as the principal portion of an EMI', () => {
    const page = component();
    const loan = account('loan', 100000);
    loan.installmentAmount = 10000;
    page.selectedAccount.set(loan);
    page.beginAction('loan-payment');

    expect(page.entryDraft.principalAmount).toBe(10000);
    expect(page.suggestedPrincipalAmount()).toBe(10000);
    expect(page.isFinalEmi()).toBeFalse();
  });

  it('clamps the final EMI suggestion to the remaining outstanding balance', () => {
    const page = component();
    const loan = account('loan', 8500);
    loan.installmentAmount = 10000;
    page.selectedAccount.set(loan);
    page.beginAction('loan-payment');

    expect(page.entryDraft.principalAmount).toBe(8500);
    expect(page.isFinalEmi()).toBeTrue();
    expect(page.previewPrincipalDelta()).toBe(-8500);
  });

  it('suggests nothing when the account has no installment amount', () => {
    const page = component();
    page.selectedAccount.set(account('loan', 100000));
    page.beginAction('loan-payment');

    expect(page.entryDraft.principalAmount).toBeNull();
    expect(page.suggestedPrincipalAmount()).toBeNull();
    expect(page.isFinalEmi()).toBeFalse();
  });

  it('suggests the stored installment for a DPS installment', () => {
    const page = component();
    const dps = account('dps', 24000);
    dps.installmentAmount = 2000;
    page.selectedAccount.set(dps);
    page.beginAction('installment');

    expect(page.entryDraft.principalAmount).toBe(2000);
    expect(page.previewPrincipalDelta()).toBe(2000);
  });

  it('reloads the open account when a queued write finishes syncing', () => {
    const summary: FinancialAccountSummary = {
      owedToYou: 2000, youOwe: 0, dpsAndFdr: 0, advancesAndDeposits: 0,
      netPositionExcludingCash: 2000, upcomingDues: [], transfersByMonth: {},
    };
    const service = {
      getAll: jasmine.createSpy('getAll').and.returnValue(of([])),
      getById: jasmine.createSpy('getById').and.returnValue(of(account('lent', 2000))),
      getSummary: jasmine.createSpy('getSummary').and.returnValue(of(summary)),
    } as unknown as FinancialAccountService;
    const sync = offlineSyncStub();
    // The open account comes from the /accounts/:id route, not a manual
    // accountId.set(): ngOnInit subscribes to paramMap, which overwrites
    // accountId with the route's id (null on the list route).
    const page = component(service, sync, { id: 'account-id' });
    page.ngOnInit();

    // Still pending (write queued offline): no reload beyond the initial load.
    sync.pendingCount.set(1);
    sync.listener?.();
    expect(service.getById).toHaveBeenCalledTimes(1);

    // Queue drained: reload, and close the entry dialog that queued the write.
    page.beginAction('repayment');
    sync.pendingCount.set(0);
    sync.listener?.();

    expect(service.getById).toHaveBeenCalledWith('account-id');
    expect(service.getById).toHaveBeenCalledTimes(2);
    expect(page.selectedAccount()?.outstanding).toBe(2000);
    expect(page.entryAction()).toBeNull();
    expect(page.notice()).toContain('synced');

    page.ngOnDestroy();
    expect(sync.listener).toBeUndefined();
  });

  it('offers the relevant actions for each account type', () => {
    const page = component();

    page.selectedAccount.set(account('lent', 5000));
    expect(page.actionsFor(page.selectedAccount()!).map(action => action.key)).toEqual(['repayment', 'write-off']);
    page.selectedAccount.set(account('loan', 5000));
    expect(page.actionsFor(page.selectedAccount()!).map(action => action.key)).toEqual(['loan-payment']);
    page.selectedAccount.set(account('dps', 5000));
    expect(page.actionsFor(page.selectedAccount()!).map(action => action.key)).toEqual(['installment', 'maturity']);
  });
});
