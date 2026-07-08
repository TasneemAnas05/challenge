<?php

namespace App\Controller\Api;

use App\Entity\Invoice;
use App\Entity\InvoiceItem;
use App\Repository\ClientRepository;
use App\Repository\InvoiceRepository;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/invoices')]
class InvoiceController extends AbstractController
{
    #[Route('', name: 'api_invoices_index', methods: ['GET'])]
    public function index(InvoiceRepository $repository): JsonResponse
    {
        $invoices = $repository->findAll();

        $data = array_map(function (Invoice $invoice) {
            return [
                'id'               => $invoice->getId(),
                'invoiceNumber'    => $invoice->getInvoiceNumber(),
                'invoiceDate'      => $invoice->getInvoiceDate()?->format('Y-m-d'),
                'dueDate'          => $invoice->getDueDate()?->format('Y-m-d'),
                'status'           => $invoice->getStatus(),
                'totalAmountNet'   => $invoice->getTotalAmountNet(),
                'totalAmountVat'   => $invoice->getTotalAmountVat(),
                'totalAmountGross' => $invoice->getTotalAmountGross(),
                'client'           => $this->serializeClient($invoice),
                'items' => $invoice->getInvoiceItems()->map(fn (InvoiceItem $item) => [
                    'id'           => $item->getId(),
                    'description'  => $item->getDescription(),
                    'quantity'     => $item->getQuantity(),
                    'unitPrice'    => $item->getUnitPrice(),
                    'vatRate'      => $item->getVatRate(),
                    'totalLineNet' => $item->getTotalLineNet(),
                ])->toArray(),
            ];
        }, $invoices);

        return $this->json($data);
    }

    #[Route('', name: 'api_invoices_create', methods: ['POST'])]
    public function create(Request $request, EntityManagerInterface $em, ClientRepository $clientRepo): JsonResponse
    {
        $data = json_decode($request->getContent(), true);

        if (empty($data['invoiceNumber']) || empty($data['clientId'])) {
            return $this->json(['error' => 'Missing required fields: invoiceNumber, clientId'], 400);
        }

        $client = $clientRepo->find((int) $data['clientId']);
        if (!$client) {
            return $this->json(['error' => 'Client not found'], 404);
        }

        $invoice = new Invoice();
        $invoice->setInvoiceNumber($data['invoiceNumber']);
        $invoice->setStatus($data['status'] ?? 'Draft');
        $invoice->setClient($client);

        try {
            $invoice->setInvoiceDate(new DateTimeImmutable($data['invoiceDate'] ?? 'now'));
            $invoice->setDueDate(new DateTimeImmutable($data['dueDate'] ?? 'now'));
        } catch (\Exception) {
            return $this->json(['error' => 'Invalid date format'], 400);
        }

        [$totalNet, $totalVat] = $this->persistItems($invoice, $data['items'] ?? [], $em);

        $invoice->setTotalAmountNet((string) $totalNet);
        $invoice->setTotalAmountVat((string) $totalVat);
        $invoice->setTotalAmountGross((string) ($totalNet + $totalVat));

        $em->persist($invoice);
        $em->flush();

        return $this->json([
            'id'               => $invoice->getId(),
            'invoiceNumber'    => $invoice->getInvoiceNumber(),
            'invoiceDate'      => $invoice->getInvoiceDate()?->format('Y-m-d'),
            'dueDate'          => $invoice->getDueDate()?->format('Y-m-d'),
            'status'           => $invoice->getStatus(),
            'totalAmountGross' => $invoice->getTotalAmountGross(),
            'client'           => [
                'id'   => $client->getId(),
                'name' => $client->getName(),
            ],
        ], 201);
    }

    #[Route('/import', name: 'api_invoices_import', methods: ['POST'])]
    public function import(Request $request, EntityManagerInterface $em, ClientRepository $clientRepo): JsonResponse
    {
        try {
            return $this->doImport($request, $em, $clientRepo);
        } catch (\Throwable $e) {
            return $this->json(['error' => get_class($e) . ': ' . $e->getMessage()], 500);
        }
    }

    private function doImport(Request $request, EntityManagerInterface $em, ClientRepository $clientRepo): JsonResponse
    {
        $file = $request->files->get('file');
        if (!$file) {
            return $this->json(['error' => 'No file uploaded'], 400);
        }

        $extension = strtolower($file->getClientOriginalExtension());

        if ($extension === 'csv') {
            $rows = $this->parseCsv($file->getPathname());
        } elseif (in_array($extension, ['xlsx', 'xls'], true)) {
            if (!class_exists(\PhpOffice\PhpSpreadsheet\IOFactory::class)) {
                return $this->json(['error' => 'Excel support requires phpoffice/phpspreadsheet. Run: composer require phpoffice/phpspreadsheet'], 501);
            }
            $rows = $this->parseExcel($file->getPathname());
        } else {
            return $this->json(['error' => 'Unsupported file type. Upload a .csv or .xlsx file.'], 400);
        }

        $validatedRows = [];
        $failed        = [];

        foreach ($rows as $index => $row) {
            $rowNum   = $index + 2;
            $rowError = null;

            $clientId = $row['clientId'] ?? null;
            $client   = $clientId ? $clientRepo->find((int) $clientId) : null;
            if (!$client) {
                $rowError = "Client ID '$clientId' not found";
            } elseif (empty($row['invoiceNumber'])) {
                $rowError = 'Missing invoiceNumber';
            } else {
                $rawItems = $row['items'] ?? '[]';
                $items    = is_string($rawItems) ? json_decode($rawItems, true) : $rawItems;
                if (empty($items) || !is_array($items)) {
                    $rowError = 'Missing or invalid items (must be a JSON array)';
                } else {
                    $itemError = $this->validateItems($items);
                    if ($itemError) {
                        $rowError = $itemError;
                    }
                }
            }

            if (!$rowError) {
                try {
                    new DateTimeImmutable($row['invoiceDate'] ?? '');
                    new DateTimeImmutable($row['dueDate'] ?? '');
                } catch (\Exception) {
                    $rowError = 'Invalid date format';
                }
            }

            if ($rowError) {
                $failed[] = ['row' => $rowNum, 'reason' => $rowError];
            } else {
                $validatedRows[] = ['rowNum' => $rowNum, 'data' => $row, 'client' => $client];
            }
        }

        if (!empty($failed)) {
            return $this->json([
                'created'    => 0,
                'failed'     => $failed,
                'rolledBack' => true,
                'message'    => count($failed) . ' row(s) have errors. Import rolled back — no invoices were created.',
            ]);
        }

        $em->beginTransaction();
        try {
            foreach ($validatedRows as ['data' => $row, 'client' => $client]) {
                $rawItems = $row['items'] ?? '[]';
                $items    = is_string($rawItems) ? json_decode($rawItems, true) : $rawItems;

                $invoice = new Invoice();
                $invoice->setInvoiceNumber($row['invoiceNumber']);
                $invoice->setStatus($row['status'] ?? 'Draft');
                $invoice->setClient($client);
                $invoice->setInvoiceDate(new DateTimeImmutable($row['invoiceDate']));
                $invoice->setDueDate(new DateTimeImmutable($row['dueDate']));

                [$totalNet, $totalVat] = $this->persistItems($invoice, $items, $em);
                $invoice->setTotalAmountNet((string) $totalNet);
                $invoice->setTotalAmountVat((string) $totalVat);
                $invoice->setTotalAmountGross((string) ($totalNet + $totalVat));

                $em->persist($invoice);
            }

            $em->flush();
            $em->commit();

            $created = count($validatedRows);
            return $this->json([
                'created'    => $created,
                'failed'     => [],
                'rolledBack' => false,
                'message'    => "$created invoice(s) imported successfully.",
            ]);
        } catch (\Throwable $e) {
            $em->rollback();
            return $this->json([
                'created'    => 0,
                'failed'     => [['row' => 0, 'reason' => 'Database error: ' . $e->getMessage()]],
                'rolledBack' => true,
                'message'    => 'Import rolled back due to a database error.',
            ]);
        }
    }

    #[Route('/{id}', name: 'api_invoices_delete', methods: ['DELETE'])]
    public function delete(int $id, InvoiceRepository $repository, EntityManagerInterface $em): JsonResponse
    {
        $invoice = $repository->find($id);
        if (!$invoice) {
            return $this->json(['error' => 'Invoice not found'], 404);
        }

        $em->remove($invoice);
        $em->flush();

        return $this->json(null, 204);
    }

    private function serializeClient(Invoice $invoice): ?array
    {
        try {
            $client = $invoice->getClient();
            if (!$client) return null;
            return ['id' => $client->getId(), 'name' => $client->getName()];
        } catch (\Doctrine\ORM\EntityNotFoundException) {
            return null;
        }
    }

    private function persistItems(Invoice $invoice, array $items, EntityManagerInterface $em): array
    {
        $totalNet = 0.0;
        $totalVat = 0.0;

        foreach ($items as $itemData) {
            $qty      = (float) ($itemData['quantity'] ?? 1);
            $price    = (float) ($itemData['unitPrice'] ?? 0);
            $vatRate  = (float) ($itemData['vatRate'] ?? 0);
            $lineNet  = $qty * $price;

            $item = new InvoiceItem();
            $item->setDescription($itemData['description'] ?? '');
            $item->setQuantity((string) $qty);
            $item->setUnitPrice((string) $price);
            $item->setVatRate((string) $vatRate);
            $item->setTotalLineNet((string) $lineNet);

            $invoice->addInvoiceItem($item);
            $em->persist($item);

            $totalNet += $lineNet;
            $totalVat += $lineNet * ($vatRate / 100);
        }

        return [$totalNet, $totalVat];
    }

    private function validateItems(array $items): ?string
    {
        foreach ($items as $i => $item) {
            $qty   = (float) ($item['quantity'] ?? 0);
            $price = (float) ($item['unitPrice'] ?? -1);
            $desc  = trim($item['description'] ?? '');

            if (empty($desc)) {
                return "Item " . ($i + 1) . ": description is required";
            }
            if ($qty <= 0) {
                return "Item " . ($i + 1) . ": quantity must be greater than 0";
            }
            if ($price < 0) {
                return "Item " . ($i + 1) . ": unit price must be 0 or greater";
            }
        }

        return null;
    }

    private function parseCsv(string $path): array
    {
        $rows   = [];
        $handle = fopen($path, 'r');
        $header = fgetcsv($handle);

        while (($data = fgetcsv($handle)) !== false) {
            if (count($data) === count($header)) {
                $rows[] = array_combine($header, $data);
            }
        }

        fclose($handle);

        return $rows;
    }

    private function parseExcel(string $path): array
    {
        $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($path);
        $sheet       = $spreadsheet->getActiveSheet();
        $data        = $sheet->toArray(null, true, true, false);
        $header      = array_shift($data);

        $rows = [];
        foreach ($data as $row) {
            if (array_filter($row, fn($v) => $v !== null && $v !== '')) {
                $rows[] = array_combine($header, $row);
            }
        }

        return $rows;
    }
}
