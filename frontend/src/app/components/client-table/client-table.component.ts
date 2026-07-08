import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ClientService } from '../../services/client.service';
import { Client } from '../../models/client.interface';

@Component({
  selector: 'app-client-table',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './client-table.component.html'
})
export class ClientTableComponent implements OnInit {
  private _searchTerm = '';
  clients: Client[] = [];
  filteredClients: Client[] = [];

  get searchTerm(): string { return this._searchTerm; }
  set searchTerm(value: string) { this._searchTerm = value; this.filterClients(); }

  constructor(
    private clientService: ClientService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.clientService.clients$.subscribe(data => {
      this.clients = data || [];
      this.filterClients();
      this.cdr.detectChanges();
    });
    this.clientService.loadClients();
  }

  filterClients(): void {
    const term = this._searchTerm.toLowerCase().trim();
    if (!term) {
      this.filteredClients = [...this.clients];
    } else {
      this.filteredClients = this.clients.filter(c =>
        c.name?.toLowerCase().includes(term) ||
        c.company?.toLowerCase().includes(term)
      );
    }
  }

  pendingDeleteId: number | null = null;

  openDeleteModal(id: number): void {
    this.pendingDeleteId = id;
  }

  confirmDelete(): void {
    if (this.pendingDeleteId !== null) {
      this.clientService.deleteClient(this.pendingDeleteId).subscribe();
      this.pendingDeleteId = null;
    }
  }

  cancelDelete(): void {
    this.pendingDeleteId = null;
  }
}
