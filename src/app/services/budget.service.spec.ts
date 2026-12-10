import { of, throwError } from 'rxjs';
import { FinancialAccountSummary } from '../../models/FinancialAccount';
import { BudgetService } from './budget.service';

const SUMMARY: FinancialAccountSummary = {
  owedToYou: 5000,
  youOwe: 20000,
  dpsAndFdr: 0,
  advancesAndDeposits: 0,
  netPositionExcludingCash: -15000,
  upcomingDues: [
    { accountId: 'acct-1', name: 'Home loan', type: 'loan', dueDate: '2026-12-15', outstanding: 90000 },
  ],
  transfersByMonth: { '2026-12': -3000 },
  moneyMovedInByMonth: { '2026-12': 2000 },
  moneyMovedOutByMonth: { '2026-12': 5000 },
};

function service(summary: FinancialAccountSummary | Error): BudgetService {
  const dashboard = {
    getExpensesOfAMonth: () => of([{ categoryId: 1, categoryName: 'Food', totalAmount: 3000 }]),
    getBarChartData: () => of([]),
  };
  const expense = {
    getAll: () =>
      of([
        {
          id: 7,
          cause: 'Loan EMI',
          expenseCategoryId: 1,
          amount: 3000,
          expenseDate: '2026-12-05T00:00:00.000Z',
          accountEntryId: 'entry-1',
          financialAccountId: 'acct-1',
        },
      ]),
  };
  const categories = { getAll: () => of([{ id: 1, name: 'Food' }]) };
  const income = { getIncomesOfAMonth: () => of([{ amount: 10000 }, { amount: 5000 }]) };
  const financialAccount = {
    getSummary: () => (summary instanceof Error ? throwError(() => summary) : of(summary)),
  };
  return new BudgetService(
    dashboard as never,
    expense as never,
    categories as never,
    income as never,
    financialAccount as never
  );
}

describe('BudgetService cash effect', () => {
  it('adds account transfers to the operating balance without counting them as income', () => {
    let balance = -1;
    let operating = -1;
    let movedIn = -1;
    let movedOut = -1;
    service(SUMMARY)
      .loadMonth(12, 2026)
      .subscribe((s) => {
        balance = s.balance;
        operating = s.operatingBalance;
        movedIn = s.moneyMovedIn;
        movedOut = s.moneyMovedOut;
        expect(s.income).toBe(15000);
        expect(s.expenses).toBe(3000);
        expect(s.upcomingDues.length).toBe(1);
        expect(s.upcomingDues[0].accountId).toBe('acct-1');
      });
    expect(operating).toBe(12000);
    expect(movedIn).toBe(2000);
    expect(movedOut).toBe(5000);
    expect(balance).toBe(9000);
  });

  it('falls back to a zero transfer summary when the accounts endpoint is unavailable', () => {
    let balance = -1;
    let operating = -1;
    service(new Error('accounts down'))
      .loadMonth(12, 2026)
      .subscribe((s) => {
        balance = s.balance;
        operating = s.operatingBalance;
        expect(s.moneyMovedIn).toBe(0);
        expect(s.moneyMovedOut).toBe(0);
        expect(s.upcomingDues).toEqual([]);
      });
    expect(balance).toBe(operating);
    expect(balance).toBe(12000);
  });

  it('maps account links onto expense rows', () => {
    const rows = service(SUMMARY).toExpenseRows(
      [
        {
          id: 7,
          cause: 'Loan EMI',
          expenseCategoryId: 1,
          amount: 3000,
          expenseDate: '2026-12-05T00:00:00.000Z',
          accountEntryId: 'entry-1',
          financialAccountId: 'acct-1',
        },
      ],
      [{ id: 1, name: 'Food' }]
    );
    expect(rows[0].accountEntryId).toBe('entry-1');
    expect(rows[0].financialAccountId).toBe('acct-1');
  });
});
