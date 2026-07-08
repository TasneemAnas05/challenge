export interface InvoiceItem {
  id?: number;
  description: string;
  quantity: number | string;
  unitPrice: number | string;
  vatRate?: number | string;
  totalLineNet?: number | string;
}
