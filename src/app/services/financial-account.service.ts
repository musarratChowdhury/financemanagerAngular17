import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import {
  AccountEntry,
  AccountEntryWrite,
  CreateFinancialAccount,
  FinancialAccount,
  FinancialAccountSummary,
  UpdateFinancialAccount,
} from '../../models/FinancialAccount';

const API_URL = `${environment.apiUrl}/api/accounts`;
const ENTRY_API_URL = `${environment.apiUrl}/api/entries`;
const httpOptions = {
  headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
};

@Injectable({ providedIn: 'root' })
export class FinancialAccountService {
  constructor(private http: HttpClient) {}

  getAll(type?: string, status?: string): Observable<FinancialAccount[]> {
    let params = new HttpParams();
    if (type) params = params.set('type', type);
    if (status) params = params.set('status', status);
    return this.http
      .get<FinancialAccount[]>(API_URL, { ...httpOptions, params })
      .pipe(catchError(this.handleError));
  }

  getSummary(asOf: string): Observable<FinancialAccountSummary> {
    const params = new HttpParams().set('asOf', asOf);
    return this.http
      .get<FinancialAccountSummary>(`${API_URL}/summary`, { ...httpOptions, params })
      .pipe(catchError(this.handleError));
  }

  getById(id: string): Observable<FinancialAccount> {
    return this.http
      .get<FinancialAccount>(`${API_URL}/${encodeURIComponent(id)}`, httpOptions)
      .pipe(catchError(this.handleError));
  }

  create(account: CreateFinancialAccount): Observable<FinancialAccount> {
    return this.http
      .post<FinancialAccount>(API_URL, account, httpOptions)
      .pipe(catchError(this.handleError));
  }

  update(id: string, account: UpdateFinancialAccount): Observable<FinancialAccount> {
    return this.http
      .patch<FinancialAccount>(`${API_URL}/${encodeURIComponent(id)}`, account, httpOptions)
      .pipe(catchError(this.handleError));
  }

  delete(id: string): Observable<void> {
    return this.http
      .delete<void>(`${API_URL}/${encodeURIComponent(id)}`, httpOptions)
      .pipe(catchError(this.handleError));
  }

  createEntry(accountId: string, entry: AccountEntryWrite): Observable<AccountEntry> {
    return this.http
      .post<AccountEntry>(`${API_URL}/${encodeURIComponent(accountId)}/entries`, entry, httpOptions)
      .pipe(catchError(this.handleError));
  }

  updateEntry(entryId: string, entry: AccountEntryWrite): Observable<AccountEntry> {
    return this.http
      .patch<AccountEntry>(`${ENTRY_API_URL}/${encodeURIComponent(entryId)}`, entry, httpOptions)
      .pipe(catchError(this.handleError));
  }

  deleteEntry(entryId: string): Observable<void> {
    return this.http
      .delete<void>(`${ENTRY_API_URL}/${encodeURIComponent(entryId)}`, httpOptions)
      .pipe(catchError(this.handleError));
  }

  private handleError(error: unknown): Observable<never> {
    console.error('Financial account request failed:', error);
    throw error;
  }
}
