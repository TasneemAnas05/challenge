import { InvoiceItem } from './invoice-item.interface';

export interface Invoice {
  id?: number;
  invoiceNumber: string;
  status: string;
  totalAmountNet: string | number;
  totalAmountVat: string | number;
  totalAmountGross: string | number;
  invoiceDate: string;
  dueDate: string;
  client?: {
    id: number;
    name: string;
  };
  items?: InvoiceItem[];
}

export interface ImportResult {
  created: number;
  failed: { row: number; reason: string }[];
  message: string;
  rolledBack: boolean;
}
