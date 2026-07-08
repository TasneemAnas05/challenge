<?php
$db = __DIR__ . '/../var/data_dev.db';
echo "DB path: $db\n";
echo "DB exists: " . (file_exists($db) ? 'YES (' . filesize($db) . ' bytes)' : 'NO') . "\n\n";

try {
    $pdo = new PDO("sqlite:$db");
    $tables = $pdo->query("SELECT name FROM sqlite_master WHERE type='table'")->fetchAll(PDO::FETCH_COLUMN);
    echo "Tables: " . (empty($tables) ? 'NONE' : implode(', ', $tables)) . "\n\n";
    foreach ($tables as $t) {
        $count = $pdo->query("SELECT COUNT(*) FROM \"$t\"")->fetchColumn();
        echo "$t: $count rows\n";
    }
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
