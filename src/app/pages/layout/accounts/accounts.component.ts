import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { AccountEntryWrite, CreateFinancialAccount, FinancialAccount, FinancialAccountSummary, FinancialAccountType } from '../../../../models/FinancialAccount';
import { FinancialAccountService } from '../../../services/financial-account.service';
import { OfflineSyncService } from '../../../services/offline-sync.service';
import { isOfflineQueuedError } from '../../../_helpers/offline.interceptor';
import { uuid } from '../../../_helpers/uuid';
import { money, moneyNegative } from '../../../_helpers/money';
import { MobileBarComponent } from '../../reusables/mobilebar/mobilebar.component';

type AccountTab = 'all' | 'people' | 'loans' | 'savings' | 'deposits';
type EntryAction = 'repayment' | 'loan-payment' | 'installment' | 'maturity' | 'apply-rent' | 'deposit-return' | 'write-off';

interface TypeOption {
  value: FinancialAccountType;
  label: string;
  tab: Exclude<AccountTab, 'all'>;
}

@Component({
  selector: 'app-accounts',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MobileBarComponent],
  templateUrl: './accounts.component.html',
  styleUrl: './accounts.component.css',
})
export class AccountsComponent implements OnInit, OnDestroy {
  readonly money = money;
  readonly moneyNegative = moneyNegative;
  readonly abs = Math.abs;

  readonly tabs: { key: AccountTab; label: string }[] = [
    { key: 'all', label: 'All accounts' },
    { key: 'people', label: 'People' },
    { key: 'loans', label: 'Loans' },
    { key: 'savings', label: 'Savings' },
    { key: 'deposits', label: 'Deposits' },
  ];

  readonly types: TypeOption[] = [
    { value: 'lent', label: 'Money lent', tab: 'people' },
    { value: 'borrowed', label: 'Money borrowed', tab: 'people' },
    { value: 'loan', label: 'Bank or institution loan', tab: 'loans' },
    { value: 'dps', label: 'DPS', tab: 'savings' },
    { value: 'fdr', label: 'Fixed deposit', tab: 'savings' },
    { value: 'rent_advance', label: 'Rent advance', tab: 'deposits' },
    { value: 'security_deposit', label: 'Security deposit', tab: 'deposits' },
  ];

  readonly accounts = signal<FinancialAccount[]>([]);
  readonly summary = signal<FinancialAccountSummary | null>(null);
  readonly selectedAccount = signal<FinancialAccount | null>(null);
  readonly accountId = signal<string | null>(null);
  readonly selectedTab = signal<AccountTab>('all');
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly saving = signal(false);
  readonly notice = signal('');
  readonly error = signal('');
  readonly showCreateForm = signal(false);
  readonly entryAction = signal<EntryAction | null>(null);
  readonly savingEntry = signal(false);

  readonly filteredAccounts = computed(() => {
    const tab = this.selectedTab();
    if (tab === 'all') return this.accounts();
    const allowed = this.types.filter(type => type.tab === tab).map(type => type.value);
    return this.accounts().filter(account => allowed.includes(account.type));
  });

  createDraft = {
    type: 'lent' as FinancialAccountType,
    name: '',
    openedOn: localDateString(),
    dueOn: '',
    openingBalance: null as number | null,
    interestRate: null as number | null,
    tenureMonths: null as number | null,
    installmentAmount: null as number | null,
    dueDay: null as number | null,
    expectedMaturityAmount: null as number | null,
    note: '',
  };

  entryDraft = {
    date: localDateString(),
    principalAmount: null as number | null,
    incomeAmount: null as number | null,
    expenseAmount: null as number | null,
    receivedAmount: null as number | null,
    note: '',
  };

  private routeSubscription?: Subscription;
  private unsubscribeSync?: () => void;

  constructor(
    private readonly accountService: FinancialAccountService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly offlineSync: OfflineSyncService
  ) {}

  ngOnInit(): void {
    // A queued entry is replayed by OfflineSyncService behind this screen's
    // back, so the copy the user is looking at goes stale the moment the
    // queue drains. Reload when a sync pass finishes with nothing left
    // pending; the guards skip the intermediate notifications (sync in
    // progress, or a write just queued while still offline).
    this.unsubscribeSync = this.offlineSync.onSyncChange(() => {
      if (this.offlineSync.syncing || this.offlineSync.pendingCount() > 0) return;
      const queuedEntrySynced = this.entryAction() !== null;
      this.retry();
      if (queuedEntrySynced) {
        this.entryAction.set(null);
        this.notice.set('The queued entry synced.');
        this.error.set('');
      }
    });

    this.routeSubscription = this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      this.accountId.set(id);
      this.notice.set('');
      this.error.set('');
      if (id) this.loadAccount(id);
      else {
        this.selectedAccount.set(null);
        this.loadList();
      }
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
    this.unsubscribeSync?.();
  }

  private loadList(): void {
    this.loading.set(true);
    this.failed.set(false);
    forkJoin({
      accounts: this.accountService.getAll(),
      summary: this.accountService.getSummary(localDateString()),
    }).subscribe({
      next: result => {
        this.accounts.set(result.accounts);
        this.summary.set(result.summary);
        this.loading.set(false);
      },
      error: error => {
        this.failed.set(true);
        this.error.set(errorMessage(error, 'Could not load your accounts.'));
        this.loading.set(false);
      },
    });
  }

  private loadAccount(id: string): void {
    this.loading.set(true);
    this.failed.set(false);
    forkJoin({
      account: this.accountService.getById(id),
      summary: this.accountService.getSummary(localDateString()),
    }).subscribe({
      next: result => {
        this.selectedAccount.set(result.account);
        this.summary.set(result.summary);
        this.loading.set(false);
      },
      error: error => {
        this.selectedAccount.set(null);
        this.failed.set(true);
        this.error.set(errorMessage(error, 'Could not load this account.'));
        this.loading.set(false);
      },
    });
  }

  retry(): void {
    const id = this.accountId();
    if (id) this.loadAccount(id);
    else this.loadList();
  }

  selectTab(tab: AccountTab): void {
    this.selectedTab.set(tab);
  }

  openCreateForm(): void {
    this.error.set('');
    this.notice.set('');
    this.createDraft = {
      type: 'lent',
      name: '',
      openedOn: localDateString(),
      dueOn: '',
      openingBalance: null,
      interestRate: null,
      tenureMonths: null,
      installmentAmount: null,
      dueDay: null,
      expectedMaturityAmount: null,
      note: '',
    };
    this.showCreateForm.set(true);
    this.focusField('acct-name');
  }

  closeCreateForm(): void {
    if (!this.saving()) this.showCreateForm.set(false);
  }

  createAccount(): void {
    const draft = this.createDraft;
    const amount = Number(draft.openingBalance) || 0;
    if (!draft.name.trim() || !draft.openedOn || amount < 0 || !Number.isFinite(amount)) {
      this.error.set('Enter a name, opening date, and a valid non-negative opening balance.');
      return;
    }

    const request: CreateFinancialAccount = {
      id: uuid(),
      type: draft.type,
      name: draft.name.trim(),
      openedOn: draft.openedOn,
      dueOn: draft.dueOn || null,
      note: draft.note.trim() || null,
      interestRate: numberOrNull(draft.interestRate),
      tenureMonths: numberOrNull(draft.tenureMonths),
      installmentAmount: numberOrNull(draft.installmentAmount),
      dueDay: numberOrNull(draft.dueDay),
      expectedMaturityAmount: numberOrNull(draft.expectedMaturityAmount),
      firstEntry: amount > 0 ? {
        id: uuid(),
        date: draft.openedOn,
        kind: 'opening',
        principalDelta: amount,
        incomeAmount: 0,
        expenseAmount: 0,
        note: 'Opening balance',
      } : null,
    };

    this.saving.set(true);
    this.error.set('');
    this.accountService.create(request).subscribe({
      next: account => {
        this.saving.set(false);
        this.showCreateForm.set(false);
        this.notice.set('Account created. Opening balances do not change this month’s cash flow.');
        void this.router.navigate(['/accounts', account.id]);
      },
      error: error => {
        this.saving.set(false);
        this.error.set(isOfflineQueuedError(error)
          ? 'The account write is queued and will sync when your connection returns.'
          : errorMessage(error, 'Could not create the account.'));
      },
    });
  }

  typeLabel(type: FinancialAccountType): string {
    return this.types.find(option => option.value === type)?.label ?? type;
  }

  nextDue(account: FinancialAccount): string {
    const due = this.summary()?.upcomingDues.find(item => item.accountId === account.id)?.dueDate;
    return due ? formatDateOnly(due) : '—';
  }

  progress(account: FinancialAccount): number | null {
    const target = account.expectedMaturityAmount;
    if (!target || target <= 0 || !['dps', 'fdr'].includes(account.type)) return null;
    return Math.max(0, Math.min(100, (account.outstanding / target) * 100));
  }

  actionsFor(account: FinancialAccount): { key: EntryAction; label: string }[] {
    switch (account.type) {
      case 'lent':
        return [
          { key: 'repayment', label: 'Record repayment' },
          { key: 'write-off', label: 'Write off unpaid amount' },
        ];
      case 'borrowed': return [{ key: 'repayment', label: 'Record repayment' }];
      case 'loan': return [{ key: 'loan-payment', label: 'Pay EMI' }];
      case 'dps':
        return [
          { key: 'installment', label: 'Pay installment' },
          { key: 'maturity', label: 'Record maturity / close' },
        ];
      case 'fdr': return [{ key: 'maturity', label: 'Record maturity / close' }];
      case 'rent_advance': return [{ key: 'apply-rent', label: 'Apply this month’s rent' }];
      case 'security_deposit': return [{ key: 'deposit-return', label: 'Record deposit return' }];
    }
  }

  actionLabel(action: EntryAction): string {
    switch (action) {
      case 'repayment': return 'Record repayment';
      case 'loan-payment': return 'Pay EMI';
      case 'installment': return 'Pay installment';
      case 'maturity': return 'Record maturity';
      case 'apply-rent': return 'Apply rent';
      case 'deposit-return': return 'Record deposit return';
      case 'write-off': return 'Write off';
    }
  }

  beginAction(action: EntryAction): void {
    const account = this.selectedAccount();
    // Prefill the principal portion of a loan EMI (or a DPS installment)
    // from the amount stored on the account, so the common case is one tap.
    // Interest/fees still go in the separate field below. suggestedPrincipalFor
    // clamps a loan EMI to the outstanding balance, so the final EMI pays
    // exactly what remains instead of overpaying by the rounding difference.
    const suggested = account ? suggestedPrincipalFor(account, action) : null;
    this.entryDraft = {
      date: localDateString(),
      principalAmount: suggested,
      incomeAmount: null,
      expenseAmount: null,
      receivedAmount: null,
      note: '',
    };
    this.entryAction.set(action);
    this.error.set('');
    this.focusField('acct-entry-date');
  }

  /** Move focus into a dialog that was just opened, so keyboard and screen
   * reader users land in the form (and Escape, handled on the dialog
   * wrapper, works) instead of staying behind the backdrop. */
  private focusField(id: string): void {
    setTimeout(() => document.getElementById(id)?.focus(), 0);
  }

  /** Principal amount suggested for the open action, or null when the account
   * has no installment amount to suggest from. */
  suggestedPrincipalAmount(): number | null {
    const account = this.selectedAccount();
    const action = this.entryAction();
    return account && action ? suggestedPrincipalFor(account, action) : null;
  }

  /** True when this loan payment is the last one: the suggestion was clamped
   * because no more principal remains than one installment covers. */
  isFinalEmi(): boolean {
    const account = this.selectedAccount();
    const installment = account?.installmentAmount;
    return !!account
      && account.type === 'loan'
      && this.entryAction() === 'loan-payment'
      && !!installment
      && installment > 0
      && account.outstanding > 0
      && account.outstanding <= installment;
  }

  cancelAction(): void {
    if (!this.savingEntry()) this.entryAction.set(null);
  }

  previewTransfer(): number {
    const account = this.selectedAccount();
    const action = this.entryAction();
    if (!account || !action || action === 'write-off') return 0;
    const delta = this.previewPrincipalDelta();
    if (action === 'maturity' || action === 'deposit-return' || action === 'apply-rent' || action === 'repayment' || action === 'loan-payment' || action === 'installment') {
      return isAsset(account.type) ? -delta : delta;
    }
    return 0;
  }

  previewPrincipalDelta(): number {
    const account = this.selectedAccount();
    const action = this.entryAction();
    if (!account || !action) return 0;
    if (action === 'maturity') return -account.outstanding;
    if (action === 'repayment' || action === 'loan-payment' || action === 'apply-rent' || action === 'deposit-return' || action === 'write-off') {
      return -Math.abs(Number(this.entryDraft.principalAmount) || 0);
    }
    return Math.abs(Number(this.entryDraft.principalAmount) || 0);
  }

  previewIncome(): number {
    const action = this.entryAction();
    const account = this.selectedAccount();
    if (action === 'maturity' && account) {
      return Math.max(0, (Number(this.entryDraft.receivedAmount) || 0) - account.outstanding);
    }
    if (action === 'repayment' && account?.type === 'lent') return Number(this.entryDraft.incomeAmount) || 0;
    return 0;
  }

  previewExpense(): number {
    const action = this.entryAction();
    const account = this.selectedAccount();
    if (action === 'maturity' && account) {
      return Math.max(0, account.outstanding - (Number(this.entryDraft.receivedAmount) || 0));
    }
    if (action === 'apply-rent') return Math.abs(this.previewPrincipalDelta());
    if (action === 'deposit-return') return Number(this.entryDraft.expenseAmount) || 0;
    if (action === 'installment' || action === 'loan-payment' || action === 'repayment') {
      return account?.type === 'lent' ? 0 : Number(this.entryDraft.expenseAmount) || 0;
    }
    return 0;
  }

  previewCashEffect(): number {
    return this.previewIncome() - this.previewExpense() + this.previewTransfer();
  }

  saveEntry(): void {
    const account = this.selectedAccount();
    const action = this.entryAction();
    if (!account || !action || !this.entryDraft.date) return;

    const principalDelta = this.previewPrincipalDelta();
    const incomeAmount = this.previewIncome();
    const expenseAmount = this.previewExpense();
    if (principalDelta === 0 && incomeAmount === 0 && expenseAmount === 0) {
      this.error.set('Enter an amount before saving.');
      return;
    }

    const kind = actionToKind(action);
    const request: AccountEntryWrite = {
      id: uuid(),
      date: this.entryDraft.date,
      kind,
      principalDelta,
      incomeAmount,
      expenseAmount,
      note: this.entryDraft.note.trim() || null,
    };

    this.savingEntry.set(true);
    this.error.set('');
    this.accountService.createEntry(account.id, request).subscribe({
      next: () => {
        this.savingEntry.set(false);
        this.entryAction.set(null);
        this.notice.set(`${this.actionLabel(action)} saved.`);
        this.loadAccount(account.id);
      },
      error: error => {
        this.savingEntry.set(false);
        this.error.set(isOfflineQueuedError(error)
          ? 'The entry is queued and will sync when your connection returns.'
          : errorMessage(error, 'Could not save this entry.'));
      },
    });
  }

  deleteEntry(entryId: string): void {
    const account = this.selectedAccount();
    if (!account || !window.confirm('Delete this account entry and its linked income or expense?')) return;
    this.accountService.deleteEntry(entryId).subscribe({
      next: () => {
        this.notice.set('Entry and linked record deleted.');
        this.loadAccount(account.id);
      },
      error: error => this.error.set(errorMessage(error, 'Could not delete this entry.')),
    });
  }

  deleteAccount(): void {
    const account = this.selectedAccount();
    if (!account || !window.confirm(`Delete “${account.name}” and its entries? Linked income and expenses will also be deleted.`)) return;
    this.accountService.delete(account.id).subscribe({
      next: () => {
        void this.router.navigate(['/accounts']);
      },
      error: error => this.error.set(errorMessage(error, 'Could not delete this account.')),
    });
  }

  formatDate(date: string | null | undefined): string {
    return date ? formatDateOnly(date) : '—';
  }
}

export function localDateString(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatDateOnly(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return '—';
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

/**
 * Principal portion to prefill when recording a loan EMI or a DPS
 * installment, taken from the installment amount stored on the account.
 * A loan suggestion never exceeds the outstanding balance — on the final
 * EMI the outstanding is smaller than a full installment, and paying only
 * what remains (plus whatever interest the user enters separately) closes
 * the loan exactly instead of overpaying. Returns null when there is
 * nothing to suggest.
 */
function suggestedPrincipalFor(
  account: Pick<FinancialAccount, 'type' | 'outstanding' | 'installmentAmount'>,
  action: EntryAction,
): number | null {
  const installment = account.installmentAmount;
  if (!installment || !Number.isFinite(installment) || installment <= 0) return null;
  if (action === 'loan-payment' && account.type === 'loan') {
    if (account.outstanding <= 0) return null;
    return roundMoney(Math.min(installment, account.outstanding));
  }
  if (action === 'installment' && account.type === 'dps') {
    return roundMoney(installment);
  }
  return null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function numberOrNull(value: number | null): number | null {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  return Number(value);
}

function isAsset(type: FinancialAccountType): boolean {
  return ['lent', 'dps', 'fdr', 'rent_advance', 'security_deposit'].includes(type);
}

function actionToKind(action: EntryAction): AccountEntryWrite['kind'] {
  switch (action) {
    case 'repayment':
    case 'loan-payment': return 'repayment';
    case 'installment': return 'installment';
    case 'maturity': return 'maturity';
    case 'apply-rent': return 'adjustment';
    case 'deposit-return': return 'refund';
    case 'write-off': return 'write_off';
  }
}

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'error' in error) {
    const body = (error as { error?: { message?: string } | string }).error;
    if (typeof body === 'string') return body;
    if (body && typeof body === 'object' && body.message) return body.message;
  }
  return fallback;
}
