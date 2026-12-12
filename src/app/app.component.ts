import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConnectivityService } from './services/connectivity.service';
import { CurrencyService } from './services/currency.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  title = 'financemanager';

  private readonly currency = inject(CurrencyService);

  // `connectivity` is injected so its online/offline listeners are registered
  // for the app's lifetime; `currency` so the account's currency is fetched as
  // soon as the app starts, not when the settings page is first opened.
  constructor(public readonly connectivity: ConnectivityService) {
    void this.currency.load();
  }
}
