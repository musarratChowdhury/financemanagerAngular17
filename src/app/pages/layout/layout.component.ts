import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from '../reusables/sidebar/sidebar.component';
import { TabBarComponent } from '../reusables/tabbar/tabbar.component';
import { ReceiptModelService } from '../../services/receipt-model.service';
import { CurrencyService } from '../../services/currency.service';
import { OfflineSyncService, RejectedWrite } from '../../services/offline-sync.service';

/**
 * App shell.
 *
 * Mobile-first: the bottom tab bar is the primary navigation on phones, the
 * dark rail takes over from 1024px. Both are always in the DOM — CSS decides
 * which one is visible, so there is no resize listener to get wrong.
 *
 * The shell also owns the offline-sync surface: writes queued while offline
 * wait in the store, and any the server later rejects are reported here (on
 * every screen) instead of vanishing, with a dismiss for the user to
 * acknowledge them.
 */
@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, TabBarComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css',
})
export class LayoutComponent implements OnInit, OnDestroy {
  private readonly receiptModels = inject(ReceiptModelService);
  private readonly offlineSync = inject(OfflineSyncService);
  private readonly currency = inject(CurrencyService);

  /** Queued writes the server refused on replay; see OfflineSyncService. */
  readonly rejectedWrites = this.offlineSync.rejectedWrites;
  /** Queued writes still waiting to sync. */
  readonly pendingCount = this.offlineSync.pendingCount;

  private unsubscribeSync?: () => void;

  ngOnInit(): void {
    void this.offlineSync.refreshPendingCount();
    this.unsubscribeSync = this.offlineSync.onSyncChange(() => {
      void this.offlineSync.refreshPendingCount();
    });

    // Delayed so the first screen gets the network to itself. The account-wide
    // currency is fetched first — a second's delay on the taka is invisible, but
    // showing the wrong symbol while the user reads their numbers is not — then
    // the account-wide model choice, then the background sweep that decides
    // whether that model can actually read a receipt. The sweep itself is cached
    // server-side for ten minutes, so it is cheap on every later sign-in.
    setTimeout(() => void this.startup(), 2000);
  }

  ngOnDestroy(): void {
    this.unsubscribeSync?.();
  }

  dismissRejectedWrites(): void {
    this.offlineSync.clearRejectedWrites();
  }

  syncNow(): void {
    void this.offlineSync.syncNow();
  }

  describeRejectedWrite(write: RejectedWrite): string {
    return describeRejectedWrite(write);
  }

  formatRejectedTime(timestamp: number): string {
    return formatRejectedTime(timestamp);
  }

  private async startup(): Promise<void> {
    await this.currency.load();
    await this.receiptModels.loadFromServer();
    await this.receiptModels.runSweep();
  }
}

/**
 * Plain-language label for a rejected queued write: what it was and what
 * happened to it, without leaking the raw API path into the UI.
 */
export function describeRejectedWrite(write: RejectedWrite): string {
  let path = write.url;
  try {
    path = new URL(write.url).pathname;
  } catch {
    path = write.url.split('?')[0];
  }

  const lowered = path.toLowerCase();
  const subject = lowered.includes('/accounts') || lowered.includes('/entries')
    ? 'An account change'
    : lowered.includes('/expense')
      ? 'An expense change'
      : lowered.includes('/income')
        ? 'An income change'
        : lowered.includes('/receipt')
          ? 'A receipt change'
          : 'A queued change';

  switch ((write.method || '').toUpperCase()) {
    case 'POST':
      return `${subject} could not be created`;
    case 'PUT':
    case 'PATCH':
      return `${subject} could not be saved`;
    case 'DELETE':
      return `${subject} could not be deleted`;
    default:
      return `${subject} could not be synced`;
  }
}

/** Local time of day the rejection happened, e.g. "2:15 PM". */
export function formatRejectedTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}
