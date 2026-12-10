import { of } from 'rxjs';
import { HttpClient, HttpParams } from '@angular/common/http';
import { AccountEntryWrite, CreateFinancialAccount } from '../../models/FinancialAccount';
import { FinancialAccountService } from './financial-account.service';

describe('FinancialAccountService', () => {
  it('passes filters to the authenticated accounts endpoint', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    http.get.and.returnValue(of([]));
    const service = new FinancialAccountService(http);

    service.getAll('loan', 'active').subscribe();

    expect(http.get).toHaveBeenCalledTimes(1);
    const [url, options] = http.get.calls.mostRecent().args as unknown as [string, { params?: HttpParams }];
    expect(url).toContain('/api/accounts');
    expect(options.params?.get('type')).toBe('loan');
    expect(options.params?.get('status')).toBe('active');
  });

  it('posts the client-generated account and entry ids without changing the payload', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['post']);
    http.post.and.returnValue(of({}));
    const service = new FinancialAccountService(http);
    const payload: CreateFinancialAccount = {
      id: 'account-uuid',
      type: 'lent',
      name: 'Friend',
      openedOn: '2026-12-10',
      dueOn: null,
      note: null,
      interestRate: null,
      tenureMonths: null,
      installmentAmount: null,
      dueDay: null,
      expectedMaturityAmount: null,
      firstEntry: {
        id: 'entry-uuid',
        date: '2026-12-10',
        kind: 'opening',
        principalDelta: 5000,
        incomeAmount: 0,
        expenseAmount: 0,
      },
    };

    service.create(payload).subscribe();

    expect(http.post).toHaveBeenCalledWith(jasmine.stringMatching(/\/api\/accounts$/), payload, jasmine.any(Object));
  });

  it('posts account entries to the account-specific route', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['post']);
    http.post.and.returnValue(of({}));
    const service = new FinancialAccountService(http);
    const entry: AccountEntryWrite = {
      id: 'entry-uuid',
      date: '2026-12-10',
      kind: 'repayment',
      principalDelta: -5000,
      incomeAmount: 500,
      expenseAmount: 0,
    };

    service.createEntry('account-uuid', entry).subscribe();

    expect(http.post).toHaveBeenCalledWith(
      jasmine.stringMatching(/\/api\/accounts\/account-uuid\/entries$/),
      entry,
      jasmine.any(Object)
    );
  });
});
