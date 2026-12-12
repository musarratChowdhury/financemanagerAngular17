import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import {
  CreateEvent,
  EventExpense,
  EventExpenseWrite,
  FinanceEvent,
  UpdateEvent,
} from '../../models/Event';

const API_URL = `${environment.apiUrl}/api/events`;
const httpOptions = {
  headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
};

@Injectable({ providedIn: 'root' })
export class EventService {
  constructor(private http: HttpClient) {}

  /**
   * Every event of the signed-in user, newest first.
   *
   * The search is applied by the API rather than in the browser so the filter
   * keeps working once a user has more events than fit in memory.
   */
  getAll(search?: string): Observable<FinanceEvent[]> {
    let params = new HttpParams();
    const term = search?.trim();
    if (term) params = params.set('search', term);
    return this.http
      .get<FinanceEvent[]>(API_URL, { ...httpOptions, params })
      .pipe(catchError(this.handleError));
  }

  getById(id: number): Observable<FinanceEvent> {
    return this.http
      .get<FinanceEvent>(`${API_URL}/${id}`, httpOptions)
      .pipe(catchError(this.handleError));
  }

  create(event: CreateEvent): Observable<FinanceEvent> {
    return this.http
      .post<FinanceEvent>(API_URL, event, httpOptions)
      .pipe(catchError(this.handleError));
  }

  update(id: number, event: UpdateEvent): Observable<FinanceEvent> {
    return this.http
      .patch<FinanceEvent>(`${API_URL}/${id}`, event, httpOptions)
      .pipe(catchError(this.handleError));
  }

  delete(id: number): Observable<void> {
    return this.http
      .delete<void>(`${API_URL}/${id}`, httpOptions)
      .pipe(catchError(this.handleError));
  }

  addExpense(eventId: number, expense: EventExpenseWrite): Observable<EventExpense> {
    return this.http
      .post<EventExpense>(`${API_URL}/${eventId}/expenses`, expense, httpOptions)
      .pipe(catchError(this.handleError));
  }

  updateExpense(
    eventId: number,
    expenseId: number,
    expense: EventExpenseWrite
  ): Observable<EventExpense> {
    return this.http
      .patch<EventExpense>(`${API_URL}/${eventId}/expenses/${expenseId}`, expense, httpOptions)
      .pipe(catchError(this.handleError));
  }

  deleteExpense(eventId: number, expenseId: number): Observable<void> {
    return this.http
      .delete<void>(`${API_URL}/${eventId}/expenses/${expenseId}`, httpOptions)
      .pipe(catchError(this.handleError));
  }

  private handleError(error: unknown): Observable<never> {
    console.error('Event request failed:', error);
    throw error;
  }
}
