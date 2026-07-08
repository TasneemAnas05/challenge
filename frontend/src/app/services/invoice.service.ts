import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { Invoice, ImportResult } from '../models/invoice.interface';

@Injectable({
  providedIn: 'root'
})
export class InvoiceService {
  private apiUrl = 'http://localhost:8000/api/invoices';

  private invoicesSource = new BehaviorSubject<Invoice[]>([]);
  invoices$ = this.invoicesSource.asObservable();

  constructor(private http: HttpClient) {}

  loadInvoices(callbacks?: { next?: () => void; error?: () => void }): void {
    this.http.get<Invoice[]>(this.apiUrl).subscribe({
      next: (data) => {
        this.invoicesSource.next(data);
        callbacks?.next?.();
      },
      error: (err) => {
        console.error('Failed to load invoices', err);
        callbacks?.error?.();
      }
    });
  }

  createDonuts(invoiceData: Partial<Invoice>): Observable<Invoice> {
    return this.http.post<Invoice>(this.apiUrl, invoiceData);
  }

  importInvoices(file: File): Observable<ImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ImportResult>(`${this.apiUrl}/import`, formData).pipe(
      tap((result) => {
        if (!result.rolledBack) {
          this.loadInvoices();
        }
      })
    );
  }

  deleteInvoice(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`).pipe(
      tap(() => {
        this.invoicesSource.next(this.invoicesSource.value.filter(inv => inv.id !== id));
      })
    );
  }
}
