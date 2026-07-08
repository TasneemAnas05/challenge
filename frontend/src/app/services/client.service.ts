import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { Client } from '../models/client.interface';

@Injectable({
  providedIn: 'root'
})
export class ClientService {
  private apiUrl = 'http://localhost:8000/api/clients';

  private clientsSource = new BehaviorSubject<Client[]>([]);
  clients$ = this.clientsSource.asObservable();

  constructor(private http: HttpClient) {}

  loadClients(): void {
    this.http.get<Client[]>(this.apiUrl).subscribe({
      next: (data) => this.clientsSource.next(data),
      error: (err) => console.error('Failed to load clients', err)
    });
  }

  createClient(clientData: Partial<Client>): Observable<Client> {
    return this.http.post<Client>(this.apiUrl, clientData).pipe(
      tap((newClient) => {
        this.clientsSource.next([newClient, ...this.clientsSource.value]);
      })
    );
  }

  deleteClient(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`).pipe(
      tap(() => {
        this.clientsSource.next(this.clientsSource.value.filter(c => c.id !== id));
      })
    );
  }
}
