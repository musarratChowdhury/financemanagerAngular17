import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EventExpense, FinanceEvent } from '../../../../models/Event';
import { EventService } from '../../../services/event.service';
import { dateOnly, money, moneyExact } from '../../../_helpers/money';
import { MobileBarComponent } from '../../reusables/mobilebar/mobilebar.component';

/**
 * Events: a named outing (a tour, a trip, a dinner) that owns its own expense
 * lines.
 *
 * The screen is a single page — the list with search, and the lines of one
 * event expanded in place. Event spending is deliberately outside the main
 * ledger, so nothing here adds to the dashboard or the budgets.
 */
@Component({
  selector: 'app-events',
  standalone: true,
  imports: [CommonModule, FormsModule, MobileBarComponent],
  templateUrl: './events.component.html',
  styleUrl: './events.component.css',
})
export class EventsComponent implements OnInit, OnDestroy {
  readonly money = money;
  readonly moneyExact = moneyExact;
  readonly dateOnly = dateOnly;

  readonly events = signal<FinanceEvent[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly saving = signal(false);
  readonly savingLine = signal(false);
  readonly errorMsg = signal('');
  readonly notice = signal('');
  readonly search = signal('');
  readonly expandedId = signal<number | null>(null);

  /** Spend across every event. Not mixed into any ledger figure. */
  readonly eventTotal = computed(() => this.events().reduce((sum, item) => sum + item.total, 0));
  readonly lineCount = computed(() => this.events().reduce((count, item) => count + item.expenseCount, 0));
  readonly overspendCount = computed(() =>
    this.events().reduce(
      (count, item) => count + item.expenses.filter((line) => line.isOverspend).length,
      0
    )
  );

  readonly formOpen = signal(false);
  readonly editingEventId = signal<number | null>(null);
  eventDraft = { name: '', eventDate: '', notes: '' };

  readonly lineFormOpen = signal(false);
  readonly lineEventId = signal<number | null>(null);
  readonly editingLineId = signal<number | null>(null);
  lineDraft = { cause: '', amount: null as number | null, isOverspend: false };

  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly eventService: EventService) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }

  load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.eventService.getAll(this.search()).subscribe({
      next: (list) => {
        this.events.set(list);
        // An event that a search filters out keeps its open state: clearing the
        // search should show it expanded again rather than silently collapsed.
        // Deletion clears the id explicitly, so nothing here has to guess.
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.failed.set(true);
        this.errorMsg.set(messageOf(error));
      },
    });
  }

  retry(): void {
    this.errorMsg.set('');
    this.load();
  }

  /** Typing is debounced: one request per pause, not one per keystroke. */
  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(), 300);
  }

  clearSearch(): void {
    clearTimeout(this.searchTimer);
    this.search.set('');
    this.load();
  }

  toggle(id: number): void {
    this.expandedId.set(this.expandedId() === id ? null : id);
    this.errorMsg.set('');
    this.notice.set('');
  }

  // ---------------------------------------------------------------- event header

  openCreateEvent(): void {
    this.editingEventId.set(null);
    this.eventDraft = { name: '', eventDate: '', notes: '' };
    this.errorMsg.set('');
    this.notice.set('');
    this.formOpen.set(true);
  }

  openEditEvent(item: FinanceEvent): void {
    this.editingEventId.set(item.id);
    this.eventDraft = {
      name: item.name,
      eventDate: item.eventDate ?? '',
      notes: item.notes ?? '',
    };
    this.errorMsg.set('');
    this.formOpen.set(true);
  }

  closeEventForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.errorMsg.set('');
  }

  saveEvent(): void {
    const name = this.eventDraft.name.trim();
    if (!name) {
      this.errorMsg.set('An event needs a name.');
      return;
    }

    // A blank date field means "no date yet", which the API accepts as null.
    const payload = {
      name,
      eventDate: this.eventDraft.eventDate || null,
      notes: this.eventDraft.notes.trim() || null,
    };

    const editingId = this.editingEventId();
    const request =
      editingId === null
        ? this.eventService.create(payload)
        : this.eventService.update(editingId, payload);

    this.saving.set(true);
    this.errorMsg.set('');
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.expandedId.set(saved.id);
        this.notice.set(
          editingId === null ? `“${saved.name}” created.` : `“${saved.name}” updated.`
        );
        this.load();
      },
      error: (error) => {
        this.saving.set(false);
        this.errorMsg.set(messageOf(error));
      },
    });
  }

  deleteEvent(item: FinanceEvent): void {
    const lines = item.expenseCount === 1 ? '1 expense line' : `${item.expenseCount} expense lines`;
    if (!window.confirm(`Delete “${item.name}” and ${lines}? This cannot be undone.`)) {
      return;
    }

    this.eventService.delete(item.id).subscribe({
      next: () => {
        this.notice.set(`“${item.name}” deleted.`);
        this.errorMsg.set('');
        if (this.expandedId() === item.id) this.expandedId.set(null);
        this.load();
      },
      error: (error) => this.errorMsg.set(messageOf(error)),
    });
  }

  // ------------------------------------------------------------------- one line

  openAddLine(item: FinanceEvent): void {
    this.lineEventId.set(item.id);
    this.editingLineId.set(null);
    this.lineDraft = { cause: '', amount: null, isOverspend: false };
    this.errorMsg.set('');
    this.lineFormOpen.set(true);
  }

  openEditLine(item: FinanceEvent, line: EventExpense): void {
    this.lineEventId.set(item.id);
    this.editingLineId.set(line.id);
    this.lineDraft = { cause: line.cause, amount: line.amount, isOverspend: line.isOverspend };
    this.errorMsg.set('');
    this.lineFormOpen.set(true);
  }

  closeLineForm(): void {
    if (this.savingLine()) return;
    this.lineFormOpen.set(false);
    this.errorMsg.set('');
  }

  saveLine(): void {
    const eventId = this.lineEventId();
    if (eventId === null) return;

    const cause = this.lineDraft.cause.trim();
    if (!cause) {
      this.errorMsg.set('An expense needs a cause.');
      return;
    }

    const amount = Number(this.lineDraft.amount);
    if (!isFinite(amount) || amount <= 0) {
      this.errorMsg.set('An expense needs an amount greater than zero.');
      return;
    }

    // The API stores money at 2 decimal places and rejects anything finer, so a
    // pasted 10.555 is rounded here instead of surfacing as a 400.
    const payload = {
      cause,
      amount: Math.round(amount * 100) / 100,
      isOverspend: this.lineDraft.isOverspend,
    };

    const editingId = this.editingLineId();
    const request =
      editingId === null
        ? this.eventService.addExpense(eventId, payload)
        : this.eventService.updateExpense(eventId, editingId, payload);

    this.savingLine.set(true);
    this.errorMsg.set('');
    request.subscribe({
      next: () => {
        this.savingLine.set(false);
        this.lineFormOpen.set(false);
        this.notice.set(editingId === null ? 'Expense added.' : 'Expense updated.');
        this.load();
      },
      error: (error) => {
        this.savingLine.set(false);
        this.errorMsg.set(messageOf(error));
      },
    });
  }

  deleteLine(item: FinanceEvent, line: EventExpense): void {
    if (!window.confirm(`Delete “${line.cause}” from “${item.name}”?`)) return;

    this.eventService.deleteExpense(item.id, line.id).subscribe({
      next: () => {
        this.notice.set('Expense removed.');
        this.errorMsg.set('');
        this.load();
      },
      error: (error) => this.errorMsg.set(messageOf(error)),
    });
  }
}

/**
 * The API answers 400 with `{ message }` for the rules it enforces itself, and
 * with ProblemDetails for a malformed body. Both should reach the screen as a
 * sentence rather than as "Http failure response".
 */
function messageOf(error: any): string {
  if (error?.status === 0) {
    return 'Cannot reach the API. Check your connection and try again.';
  }
  const body = error?.error;
  if (typeof body === 'string' && body.trim()) return body;
  if (body?.message) return body.message;
  if (Array.isArray(body?.errors)) return body.errors.join(' ');
  if (body?.errors && typeof body.errors === 'object') {
    const first = Object.values(body.errors).flat()[0];
    if (typeof first === 'string') return first;
  }
  return 'Something went wrong. Please try again.';
}
