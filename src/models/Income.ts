export interface Income {
  id?: number;
  note: string;
  amount: number;
  entryDate: string;
  incomeCategoryId?: number | null;
  /**
   * Set by the server when this income was created from an account entry.
   * Such rows are managed from the Accounts screen and are read-only here.
   */
  accountEntryId?: string | null;
  financialAccountId?: string | null;
}
