export type FinancialAccountType =
  | 'lent'
  | 'borrowed'
  | 'loan'
  | 'dps'
  | 'fdr'
  | 'rent_advance'
  | 'security_deposit';

export type FinancialAccountStatus = 'active' | 'closed';

export type AccountEntryKind =
  | 'opening'
  | 'disbursement'
  | 'repayment'
  | 'installment'
  | 'adjustment'
  | 'refund'
  | 'maturity'
  | 'write_off';

export interface AccountEntry {
  id: string;
  accountId: string;
  date: string;
  kind: AccountEntryKind;
  principalDelta: number;
  incomeAmount: number;
  expenseAmount: number;
  linkedExpenseId: number | null;
  linkedIncomeId: number | null;
  note: string | null;
  transfer: number;
  cashEffect: number;
}

export interface AccountEntryWrite {
  id: string;
  date: string;
  kind: AccountEntryKind;
  principalDelta: number;
  incomeAmount: number;
  expenseAmount: number;
  incomeCategoryId?: number | null;
  expenseCategoryId?: number | null;
  note?: string | null;
}

export interface FinancialAccount {
  id: string;
  type: FinancialAccountType;
  name: string;
  openedOn: string;
  dueOn: string | null;
  status: FinancialAccountStatus;
  note: string | null;
  interestRate: number | null;
  tenureMonths: number | null;
  installmentAmount: number | null;
  dueDay: number | null;
  expectedMaturityAmount: number | null;
  outstanding: number;
  version: number;
  entries: AccountEntry[];
}

export interface CreateFinancialAccount {
  id: string;
  type: FinancialAccountType;
  name: string;
  openedOn: string;
  dueOn: string | null;
  note: string | null;
  interestRate: number | null;
  tenureMonths: number | null;
  installmentAmount: number | null;
  dueDay: number | null;
  expectedMaturityAmount: number | null;
  firstEntry?: AccountEntryWrite | null;
}

export interface UpdateFinancialAccount {
  name: string;
  dueOn: string | null;
  status: FinancialAccountStatus;
  note: string | null;
  interestRate: number | null;
  tenureMonths: number | null;
  installmentAmount: number | null;
  dueDay: number | null;
  expectedMaturityAmount: number | null;
}

export interface UpcomingAccountDue {
  accountId: string;
  name: string;
  type: FinancialAccountType;
  dueDate: string;
  outstanding: number;
}

export interface FinancialAccountSummary {
  owedToYou: number;
  youOwe: number;
  dpsAndFdr: number;
  advancesAndDeposits: number;
  netPositionExcludingCash: number;
  upcomingDues: UpcomingAccountDue[];
  transfersByMonth: Record<string, number>;
  moneyMovedInByMonth?: Record<string, number>;
  moneyMovedOutByMonth?: Record<string, number>;
}
