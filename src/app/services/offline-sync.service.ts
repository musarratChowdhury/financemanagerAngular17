import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { isoDate } from '../_helpers/money';
import { ConnectivityService } from './connectivity.service';
import { OfflineStoreService, QueuedWrite } from './offline-store.service';
import { StorageService } from './storage.service';

/** A queued write the server refused on replay. Surfaced instead of dropped silently. */
export interface RejectedWrite {
  id: string;
  method: string;
  url: string;
  body: any;
  status: number | null;
  message: string;
  timestamp: number;
}

@Injectable({ providedIn: 'root' })
export class OfflineSyncService {
  private readonly http = inject(HttpClient);
  private readonly connectivity = inject(ConnectivityService);
  private readonly offlineStore = inject(OfflineStoreService);
  private readonly storage = inject(StorageService);

  private isSyncing = false;
  private syncListeners = new Set<() => void>();

  constructor() {
    // Drain the queue automatically when connectivity returns. This lives in
    // the root service rather than a component: the previous owner of the
    // 'online' listener (NavbarComponent) is only mounted on the legacy
    // /navbar route, so in the real shell nothing ever triggered a sync and
    // queued writes sat waiting for a manual "Sync now" tap.
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.onOnline();
      });
    }
  }

  /** Writes the server rejected during replay (4xx/5xx). Kept in memory so the
   * UI can tell the user what did not sync instead of losing it silently. */
  readonly rejectedWrites = signal<RejectedWrite[]>([]);

  /** Writes still waiting in the queue. Refreshed on init and after every sync
   * pass so the shell can mark unsynced changes instead of implying they saved. */
  readonly pendingCount = signal(0);

  clearRejectedWrites(): void {
    this.rejectedWrites.set([]);
  }

  /** Re-read the queue length from IndexedDB. Never throws. */
  async refreshPendingCount(): Promise<void> {
    try {
      this.pendingCount.set(await this.offlineStore.getQueueCount());
    } catch {
      this.pendingCount.set(0);
    }
  }

  /** Called by the offline interceptor right after a write is queued, so the
   * shell can mark it unsynced immediately instead of waiting for the next
   * sync pass or a page reload. Never throws. */
  async notifyQueuedWrite(): Promise<void> {
    await this.refreshPendingCount();
    this.notifyListeners();
  }

  /** Subscribe to sync state changes. */
  onSyncChange(listener: () => void): () => void {
    this.syncListeners.add(listener);
    return () => this.syncListeners.delete(listener);
  }

  private notifyListeners(): void {
    this.syncListeners.forEach((l) => l());
  }

  /** Check if a sync is currently in progress. */
  get syncing(): boolean {
    return this.isSyncing;
  }

  /** Manually trigger a sync. Returns true if sync ran, false if already syncing or offline. */
  async syncNow(): Promise<boolean> {
    if (this.isSyncing) return false;
    if (!this.connectivity.isOnline()) return false;

    this.isSyncing = true;
    this.notifyListeners();

    try {
      await this.drainQueue();
    } finally {
      await this.refreshPendingCount();
      this.isSyncing = false;
      this.notifyListeners();
    }

    return true;
  }

  /** Called automatically when connectivity is restored. */
  async onOnline(): Promise<void> {
    if (this.isSyncing) return;
    if (!this.connectivity.isOnline()) return;

    this.isSyncing = true;
    this.notifyListeners();

    try {
      await this.drainQueue();
    } finally {
      await this.refreshPendingCount();
      this.isSyncing = false;
      this.notifyListeners();
    }
  }

  /** Process the queue in order. Each write is sent; on success it's removed.
   * On failure (network error), stop and leave remaining items for next attempt. */
  private async drainQueue(): Promise<void> {
    const queue = await this.offlineStore.getQueuedWrites();
    if (queue.length === 0) return;

    for (const item of queue) {
      // Re-check connectivity before each request
      if (!this.connectivity.isOnline()) {
        console.log('[OfflineSync] Went offline mid-sync, stopping');
        break;
      }

      try {
        await this.replayWrite(item);
        await this.offlineStore.removeQueuedWrite(item.id);
      } catch (error) {
        // Only stop on network errors; 4xx/5xx means server responded
        // so we remove the item to avoid infinite retries
        const isNetworkError =
          error instanceof TypeError || // fetch network error
          (error instanceof Error && error.name === 'NetworkError') ||
          (error as any)?.status === 0;

        if (isNetworkError) {
          console.log('[OfflineSync] Network error, stopping sync:', error);
          break;
        }

        // Server responded with an error (4xx/5xx): retrying the same payload
        // would fail the same way, so remove it — but surface it, don't drop it.
        const status = (error as any)?.status ?? null;
        const body = (error as any)?.error;
        const message =
          (body && typeof body === 'object' && body.message) ||
          (typeof body === 'string' && body) ||
          (error instanceof Error ? error.message : 'Server rejected the queued write');
        console.warn('[OfflineSync] Server error, removing from queue:', error);
        this.rejectedWrites.update((list) => [
          ...list,
          { id: item.id, method: item.method, url: item.url, body: item.body, status, message, timestamp: Date.now() },
        ]);
        this.notifyListeners();
        await this.offlineStore.removeQueuedWrite(item.id);
      }
    }

    // After draining, refresh cached reads that might be stale
    await this.refreshCachedReads();
  }

  /** Replay a single queued write to the server. */
  private async replayWrite(item: QueuedWrite): Promise<any> {
    const authToken = this.storage.getUser();

    const response = await firstValueFrom(
      this.http.request(item.method, item.url, {
        body: item.body,
        headers: {
          ...item.headers,
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
      })
    );

    return response;
  }

  /** After successful sync, re-fetch key endpoints to update cache. */
  private async refreshCachedReads(): Promise<void> {
    const endpointsToRefresh = [
      '/api/Expense/GetExpensesOfThisMonth',
      '/api/Income/GetIncomeOfThisMonth',
      '/api/Dashboard/GetDashboardData',
      '/api/ExpenseCategory/GetAllExpenseCategories',
      '/api/IncomeCategory/GetAllIncomeCategories',
      // Account reads use absolute URLs in FinancialAccountService, so the
      // cache keys (urlWithParams) are absolute too.
      `${environment.apiUrl}/api/accounts`,
      `${environment.apiUrl}/api/accounts/summary?asOf=${isoDate(new Date())}`,
    ];

    const authToken = this.storage.getUser();

    for (const url of endpointsToRefresh) {
      if (!this.connectivity.isOnline()) break;

      try {
        const response = await firstValueFrom(
          this.http.get(url, {
            headers: { Authorization: `Bearer ${authToken}` },
          })
        );
        await this.offlineStore.cacheResponse(url, response);
      } catch (error) {
        // Ignore individual refresh failures
        console.warn(`[OfflineSync] Failed to refresh ${url}:`, error);
      }
    }
  }
}