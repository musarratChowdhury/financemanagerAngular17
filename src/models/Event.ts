/**
 * An event is a named outing — a tour, a trip, a dinner — that owns its own
 * expense lines.
 *
 * Named `FinanceEvent` rather than `Event` on purpose: `Event` is a DOM global,
 * and shadowing it inside an Angular file makes `$event` typings confusing.
 *
 * Event spending is deliberately outside the main ledger: these lines never
 * reach the dashboard, the budgets or the cash-flow screen.
 */

export interface EventExpense {
  id: number;
  /** What the money went on ("Fuel", "Hotel", "Lunch"). */
  cause: string;
  amount: number;
  /** Rendered as red text. The flag only marks the line, it changes nothing else. */
  isOverspend: boolean;
}

export interface FinanceEvent {
  id: number;
  name: string;
  /** `yyyy-MM-dd`, or null when the date is not known yet. */
  eventDate: string | null;
  notes: string | null;
  /** Sum of the lines, computed by the API on every read — never posted. */
  total: number;
  expenseCount: number;
  createdBy: string;
  entryDate: string;
  expenses: EventExpense[];
}

export interface EventExpenseWrite {
  cause: string;
  amount: number;
  isOverspend: boolean;
}

export interface CreateEvent {
  name: string;
  /** `yyyy-MM-dd` or null. Optional — an event can be created before its date is known. */
  eventDate: string | null;
  notes?: string | null;
  expenses?: EventExpenseWrite[];
}

/** Full replace of the header: an omitted date clears the stored one. */
export interface UpdateEvent {
  name: string;
  eventDate: string | null;
  notes?: string | null;
}
