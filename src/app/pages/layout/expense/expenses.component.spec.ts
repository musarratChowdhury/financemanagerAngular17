import { ExpensesComponent } from './expenses.component';

type Row = Parameters<ExpensesComponent['isAccountLinked']>[0];

function row(overrides: Partial<Row> = {}): Row {
  return {
    id: 1,
    title: 'Groceries',
    categoryId: 1,
    categoryName: 'Food',
    amount: 500,
    quantity: null,
    unitPrice: null,
    date: '2026-12-05T00:00:00.000Z',
    receiptId: null,
    accountEntryId: null,
    financialAccountId: null,
    ...overrides,
  };
}

describe('ExpensesComponent account-linked rows', () => {
  function component(): ExpensesComponent {
    return new ExpensesComponent({} as never, {} as never, {} as never, {} as never);
  }

  it('treats rows with an account link as ledger-managed', () => {
    const c = component();
    expect(c.isAccountLinked(row())).toBeFalse();
    expect(c.isAccountLinked(row({ accountEntryId: 'entry-1' }))).toBeTrue();
    expect(c.isAccountLinked(row({ financialAccountId: 'acct-1' }))).toBeTrue();
  });

  it('refuses to open the edit form for a linked row', () => {
    const c = component();
    c.startEdit(row({ accountEntryId: 'entry-1', financialAccountId: 'acct-1' }));
    expect(c.editDraft()).toBeNull();
  });

  it('refuses to delete a linked row without asking', () => {
    const c = component();
    const confirm = spyOn(window, 'confirm').and.returnValue(true);
    c.remove(row({ accountEntryId: 'entry-1' }));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('still asks before deleting an ordinary row', () => {
    const c = component();
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    c.remove(row());
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});
