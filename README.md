# InvoiceManager

A full-stack invoice management system built with **Symfony 7** (backend REST API) and **Angular 21** (frontend SPA).

---

## Tech Stack

| Layer     | Technology                          |
|-----------|-------------------------------------|
| Backend   | PHP 8.2 · Symfony 7 · Doctrine ORM  |
| Database  | SQLite                              |
| Frontend  | Angular 21 · Tailwind CSS           |
| Dev Server| PHP built-in server · Angular CLI   |

---

## Project Structure

```
Telution/
├── backend/
│   ├── src/
│   │   ├── Controller/Api/
│   │   │   ├── ClientController.php        # CRUD for clients
│   │   │   ├── ClientImportController.php  # CSV bulk import for clients
│   │   │   ├── InvoiceController.php       # CRUD + bulk import for invoices
│   │   │   └── DashboardController.php     # Summary statistics
│   │   ├── Entity/
│   │   │   ├── Client.php
│   │   │   ├── Invoice.php
│   │   │   └── InvoiceItem.php
│   │   └── Repository/
│   │       ├── ClientRepository.php
│   │       ├── InvoiceRepository.php
│   │       └── InvoiceItemRepository.php
│   └── var/
│       └── data_dev.db                     # SQLite database
│
└── frontend/
    └── src/app/
        ├── components/
        │   ├── sidebar/                    # Navigation sidebar
        │   ├── client-table/               # Clients list + search + delete
        │   ├── client-form/                # Add new client form
        │   ├── invoice-list/               # Invoices list + detail modal
        │   ├── invoice-form/               # Create invoice form
        │   └── bulk-import/                # CSV/XLSX invoice bulk import
        ├── services/
        │   ├── client.service.ts
        │   └── invoice.service.ts
        └── models/
            ├── client.interface.ts
            ├── invoice.interface.ts
            └── invoice-item.interface.ts
```

---

## Running the Project

### Docker

```bash
docker compose up --build
# Frontend: http://localhost:4200
# Backend:  http://localhost:8000
```

The backend container seeds the SQLite database on first boot (2 sample clients matching `sample.csv`) and persists it in a named volume (`backend_var`) across restarts. To reset the database, run `docker compose down -v`.

### Backend (manual)

```bash
# Inside WSL, from the backend directory:
cd /mnt/c/Users/Tasne/Desktop/Projects/Telution/backend
php -S localhost:8000 -t public
```

### Frontend (manual)

```bash
# From the frontend directory (Windows terminal):
cd frontend
npm install
npm start
# Opens at http://localhost:4200
```

---

## Components

### `ClientTableComponent`
- Displays all clients in a searchable table
- Search filters by **name** or **company**
- Delete button opens a centered confirmation modal before removing the client
- Deleting a client also deletes all their invoices (cascade)

### `ClientFormComponent`
- Form to add a new client (name, email, company, address)
- Inline validation with red borders and error messages on required fields
- No `alert()` — errors displayed inline beneath each field

### `InvoiceListComponent`
- Lists all invoices with invoice number, client, amount, status, and due date
- Click any row (or the View button) to open a detail modal showing line items, VAT breakdown, and totals
- Delete button opens a confirmation modal
- ESC key closes the detail modal

### `InvoiceFormComponent`
- Two-column layout: form on the left, live summary panel on the right
- Client dropdown populated from the database
- Dynamic line items: add/remove rows (at least one item required)
- Per-item: description, quantity, unit price, VAT %
- Live calculation of net total, VAT, and gross total
- Confirmation modal before submitting

### `BulkImportComponent`
- Upload a `.csv` or `.xlsx` file to import multiple invoices at once
- Two-phase import (validate all rows first, then persist)
- Shows a result card: green on success, red on rollback with per-row error details

### `SidebarComponent`
- Navigation links: Clients · Invoices · Bulk Import

---

## API Endpoints

### Clients — `/api/clients`

| Method | Path                    | Description                        |
|--------|-------------------------|------------------------------------|
| GET    | `/api/clients`          | List all clients                   |
| POST   | `/api/clients`          | Create a new client                |
| DELETE | `/api/clients/{id}`     | Delete a client (cascades invoices)|
| POST   | `/api/clients/import`   | Bulk import clients from CSV       |

**POST `/api/clients` body:**
```json
{
  "name": "Alice Johnson",
  "email": "alice@example.com",
  "company": "Acme Ltd",
  "address": "123 Main St"
}
```

---

### Invoices — `/api/invoices`

| Method | Path                    | Description                              |
|--------|-------------------------|------------------------------------------|
| GET    | `/api/invoices`         | List all invoices with items             |
| POST   | `/api/invoices`         | Create a new invoice with line items     |
| DELETE | `/api/invoices/{id}`    | Delete an invoice                        |
| POST   | `/api/invoices/import`  | Bulk import invoices from CSV/XLSX       |

**POST `/api/invoices` body:**
```json
{
  "invoiceNumber": "INV-001",
  "invoiceDate": "2026-05-20",
  "dueDate": "2026-06-20",
  "status": "Draft",
  "clientId": 2,
  "items": [
    { "description": "Web Development", "quantity": 10, "unitPrice": 150, "vatRate": 10 }
  ]
}
```

**GET `/api/invoices` response shape:**
```json
[
  {
    "id": 1,
    "invoiceNumber": "INV-001",
    "invoiceDate": "2026-05-20",
    "dueDate": "2026-06-20",
    "status": "Draft",
    "totalAmountNet": "1500.00",
    "totalAmountVat": "150.00",
    "totalAmountGross": "1650.00",
    "client": { "id": 2, "name": "Alice Johnson" },
    "items": [
      {
        "id": 1,
        "description": "Web Development",
        "quantity": "10",
        "unitPrice": "150",
        "vatRate": "10",
        "totalLineNet": "1500"
      }
    ]
  }
]
```

---

### Dashboard — `/api/dashboard`

| Method | Path                      | Description                        |
|--------|---------------------------|------------------------------------|
| GET    | `/api/dashboard/summary`  | Returns invoice count and total outstanding |

---

## Design Decisions

### Orphan Invoices
When an invoice is imported or created referencing a client that later gets deleted, the invoice remains in the database with `"client": null`. The API handles this gracefully — accessing a missing client through Doctrine's proxy raises `EntityNotFoundException`, which is caught and returns `null` instead of crashing the endpoint. The frontend displays such invoices without a client name. To prevent new orphans going forward, deleting a client now cascades and removes all their invoices automatically.

### Invoices Without Items
The bulk import validator rejects any row where `items` is missing or empty — an invoice must have at least one line item to be accepted. The invoice creation form enforces the same rule in the UI: the remove button is disabled when only one item row remains. On the backend, an invoice with no items would have `totalAmountNet = 0`, `totalAmountVat = 0`, and `totalAmountGross = 0`, so the validation gate keeps the data meaningful.

### Bulk Import with Transactional Rollback
Invoice bulk import uses a strict **two-phase approach**:

**Phase 1 — Validate all rows** before touching the database. Every row is checked for:
- Client ID exists in the database
- `invoiceNumber` is present
- `items` is a valid non-empty JSON array
- Each item has a description, quantity > 0, and unit price ≥ 0
- `invoiceDate` and `dueDate` are parseable dates

If **any** row fails validation, the entire import is rejected immediately and a list of per-row errors is returned. Nothing is written to the database.

**Phase 2 — Persist inside a transaction** only if all rows passed. If a database error occurs during persistence, the transaction is rolled back and no partial data is committed.

This all-or-nothing guarantee means the database is never left in a partially imported state.
