import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ClientService } from '../../services/client.service';
import { InvoiceService } from '../../services/invoice.service';
import { Client } from '../../models/client.interface';

@Component({
  selector: 'app-invoice-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './invoice-form.component.html'
})
export class InvoiceFormComponent implements OnInit, OnDestroy {
  invoiceForm: FormGroup;
  clients: Client[] = [];

  totalNet = 0;
  totalVat = 0;
  totalGross = 0;

  showConfirmModal = false;
  isSubmitting = false;
  submitError: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private clientService: ClientService,
    private invoiceService: InvoiceService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.invoiceForm = this.fb.group({
      invoiceNumber: ['', Validators.required],
      invoiceDate:   [new Date().toISOString().split('T')[0], Validators.required],
      dueDate:       ['', Validators.required],
      clientId:      ['', Validators.required],
      status:        ['Draft', Validators.required],
      items:         this.fb.array([this.createItem()])
    });
  }

  ngOnInit(): void {
    this.clientService.clients$.pipe(takeUntil(this.destroy$)).subscribe(data => {
      this.clients = data;
      this.cdr.detectChanges();
    });
    this.clientService.loadClients();

    this.invoiceForm.get('items')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(items => { this.calculateTotals(items); this.cdr.detectChanges(); });

    this.calculateTotals(this.items.value);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get items(): FormArray {
    return this.invoiceForm.get('items') as FormArray;
  }

  createItem(): FormGroup {
    return this.fb.group({
      description: ['', Validators.required],
      quantity:    [1,  [Validators.required, Validators.min(1)]],
      unitPrice:   [0,  [Validators.required, Validators.min(0)]],
      vatRate:     [0,  [Validators.min(0), Validators.max(100)]]
    });
  }

  get totalQuantity(): number {
    return this.items.controls.reduce((sum, item) => sum + (Number(item.get('quantity')?.value) || 0), 0);
  }

  addItem(): void { this.items.push(this.createItem()); }

  removeItem(index: number): void { this.items.removeAt(index); }

  lineNet(item: AbstractControl): number {
    const qty   = Number(item.get('quantity')?.value)  || 0;
    const price = Number(item.get('unitPrice')?.value) || 0;
    return qty * price;
  }

  calculateTotals(items: any[]): void {
    this.totalNet = 0;
    this.totalVat = 0;
    items.forEach(item => {
      const net = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      this.totalNet += net;
      this.totalVat += net * ((Number(item.vatRate) || 0) / 100);
    });
    this.totalGross = this.totalNet + this.totalVat;
  }

  onSubmit(): void {
    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      return;
    }
    this.showConfirmModal = true;
  }

  confirmSubmit(): void {
    this.showConfirmModal = false;
    this.isSubmitting = true;
    this.submitError = null;

    const payload = { ...this.invoiceForm.value, clientId: Number(this.invoiceForm.value.clientId) };

    this.invoiceService.createDonuts(payload).subscribe({
      next: () => this.router.navigate(['/invoices']),
      error: (err) => {
        this.isSubmitting = false;
        this.submitError = err.error?.error || 'Failed to create invoice. Please try again.';
      }
    });
  }

  cancelSubmit(): void { this.showConfirmModal = false; }
}
