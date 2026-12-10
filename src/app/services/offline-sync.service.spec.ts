import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { ConnectivityService } from './connectivity.service';
import { OfflineStoreService } from './offline-store.service';
import { OfflineSyncService } from './offline-sync.service';
import { StorageService } from './storage.service';

describe('OfflineSyncService queued-write surface', () => {
  it('refreshes the pending count and notifies listeners when a write is queued', async () => {
    let queueCount = 0;
    const listener = jasmine.createSpy('listener');

    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: jasmine.createSpyObj<HttpClient>('HttpClient', ['request', 'get']) },
        { provide: ConnectivityService, useValue: { isOnline: () => false } },
        {
          provide: OfflineStoreService,
          useValue: { getQueueCount: async () => queueCount },
        },
        { provide: StorageService, useValue: { getUser: () => 'token' } },
      ],
    });

    const service = TestBed.inject(OfflineSyncService);
    service.onSyncChange(listener);

    queueCount = 1;
    await service.notifyQueuedWrite();

    expect(service.pendingCount()).toBe(1);
    expect(listener).toHaveBeenCalledTimes(1);

    queueCount = 2;
    await service.notifyQueuedWrite();

    expect(service.pendingCount()).toBe(2);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
