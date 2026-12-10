import { MonthSnapshot } from '../../../../models/Budget';
import { DashboardComponent } from './dashboard.component';

function localDay(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

describe('DashboardComponent upcoming dues', () => {
  function component(): DashboardComponent {
    return new DashboardComponent({} as never, {} as never);
  }

  function snapshotWith(dueDate: string): MonthSnapshot {
    return {
      month: 12,
      year: 2026,
      monthName: 'December',
      income: 0,
      expenses: 0,
      moneyMovedIn: 0,
      moneyMovedOut: 0,
      operatingBalance: 0,
      balance: 0,
      categories: [],
      topCategory: null,
      months: [],
      peakMonth: null,
      recentExpenses: [],
      upcomingDues: [
        { accountId: 'acct-1', name: 'Home loan', type: 'loan', dueDate, outstanding: 90000 },
      ],
    };
  }

  it('exposes upcoming dues from the snapshot', () => {
    const c = component();
    expect(c.upcomingDues()).toEqual([]);
    c.snapshot.set(snapshotWith(localDay(3)));
    expect(c.upcomingDues().length).toBe(1);
    expect(c.upcomingDues()[0].name).toBe('Home loan');
  });

  it('marks only past local days as overdue', () => {
    const c = component();
    expect(c.isOverdue(localDay(-1))).toBeTrue();
    expect(c.isOverdue(localDay(0))).toBeFalse();
    expect(c.isOverdue(localDay(1))).toBeFalse();
  });

  it('formats a yyyy-MM-dd due date without shifting the day', () => {
    const c = component();
    const formatted = c.formatDueDate('2026-12-10');
    expect(formatted).toContain('Dec');
    expect(formatted).toContain('10');
    expect(formatted).toContain('2026');
  });

  it('labels account types for the dues card', () => {
    const c = component();
    expect(c.accountTypeLabel('loan')).toBe('Bank loan');
    expect(c.accountTypeLabel('rent_advance')).toBe('Rent advance');
    expect(c.accountTypeLabel('security_deposit')).toBe('Security deposit');
  });
});
