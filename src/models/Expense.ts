import { uuid } from '../app/_helpers/uuid';

export class Expense {
  public id: number;
  public clientId: string;
  /**
   * Set by the server when this expense was created from an account entry.
   * Such rows are managed from the Accounts screen and are read-only here.
   */
  public accountEntryId: string | null = null;
  public financialAccountId: string | null = null;

  constructor(
    public Cause: string,
    public Amount: number,
    public Quantity: number | null,
    public UnitPrice: number | null,
    public ExpenseDate: Date,
    public ExpenseCategoryId: number
  ) {
    this.id = 0;
    this.clientId = uuid();
  }
}
