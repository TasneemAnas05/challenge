import { Component, OnInit, OnDestroy, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { InvoiceService } from '../../services/invoice.service';
import { Invoice } from '../../models/invoice.interface';
import { InvoiceItem } from '../../models/invoice-item.interface';

@Component({
  selector: 'app-invoice-list',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './invoice-list.component.html'
})
export class InvoiceListComponent implements OnInit, OnDestroy {
  invoices: Invoice[] = [];
  selectedInvoice: Invoice | null = null;
  isLoading = false;
  loadError: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private invoiceService: InvoiceService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.invoiceService.invoices$
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => {
        this.invoices = data;
        this.cdr.detectChanges();
      });
    this.fetchInvoices();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  fetchInvoices(): void {
    this.isLoading = true;
    this.loadError = null;
    this.cdr.detectChanges();
    this.invoiceService.loadInvoices({
      next: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.loadError = 'Could not load invoices. Make sure the backend server is running.';
        this.cdr.detectChanges();
      }
    });
  }

  openDetail(inv: Invoice): void { this.selectedInvoice = inv; }
  closeDetail(): void           { this.selectedInvoice = null; }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.closeDetail(); }

  toNum(val: number | string | undefined): number { return Number(val) || 0; }

  lineNet(item: InvoiceItem): number {
    return this.toNum(item.quantity) * this.toNum(item.unitPrice);
  }

  lineVat(item: InvoiceItem): number {
    return this.lineNet(item) * (this.toNum(item.vatRate) / 100);
  }

  get detailTotalNet(): number {
    return (this.selectedInvoice?.items ?? []).reduce((s, i) => s + this.lineNet(i), 0);
  }

  get detailTotalVat(): number {
    return (this.selectedInvoice?.items ?? []).reduce((s, i) => s + this.lineVat(i), 0);
  }

  get detailTotalGross(): number {
    return this.detailTotalNet + this.detailTotalVat;
  }

  pendingDeleteId: number | null = null;

  openDeleteModal(id: number | undefined): void {
    if (id !== undefined) this.pendingDeleteId = id;
  }

  confirmDelete(): void {
    if (this.pendingDeleteId !== null) {
      this.invoiceService.deleteInvoice(this.pendingDeleteId).subscribe();
      if (this.selectedInvoice?.id === this.pendingDeleteId) this.selectedInvoice = null;
      this.pendingDeleteId = null;
    }
  }

  cancelDelete(): void { this.pendingDeleteId = null; }
}
