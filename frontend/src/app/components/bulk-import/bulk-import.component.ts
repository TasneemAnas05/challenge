import { Component, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { InvoiceService } from '../../services/invoice.service';
import { ImportResult } from '../../models/invoice.interface';

@Component({
  selector: 'app-bulk-import',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './bulk-import.component.html',
})
export class BulkImportComponent {
  @ViewChild('resultSection') resultSection!: ElementRef<HTMLElement>;

  isDragging = false;
  selectedFile: File | null = null;
  isUploading = false;
  result: ImportResult | null = null;
  errorMessage: string | null = null;

  constructor(private invoiceService: InvoiceService) {}

  onFileSelected(event: Event | DragEvent): void {
    const files = (event instanceof DragEvent)
      ? event.dataTransfer?.files
      : (event.target as HTMLInputElement).files;

    if (files && files.length > 0) {
      this.selectedFile = files[0];
      this.result = null;
      this.errorMessage = null;
    }
  }

  clearSelection(): void {
    this.selectedFile = null;
    this.result = null;
    this.errorMessage = null;
  }

  onUpload(): void {
    if (!this.selectedFile) return;

    this.isUploading = true;
    this.result = null;
    this.errorMessage = null;

    this.invoiceService.importInvoices(this.selectedFile).subscribe({
      next: (res) => {
        this.isUploading = false;
        this.result = res;
        setTimeout(() => {
          this.resultSection?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
      },
      error: (err) => {
        this.isUploading = false;
        this.errorMessage = err.error?.error || 'Import failed. Please check the file format and try again.';
      }
    });
  }
}
