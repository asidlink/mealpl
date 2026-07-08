<?php
/**
 * Обработчик EML-файлов из папки TEMP
 * Распознаёт текст через DeepSeek AI и добавляет товары в БД.
 * Запуск: php process_eml.php
 */
define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_NAME', 'mealpl');
define('DB_PORT', '3306');

$conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME, DB_PORT);
if ($conn->connect_error) die("DB error: " . $conn->connect_error . "\n");
$conn->set_charset("utf8mb4");

$keyResult = $conn->query("SELECT pref_value FROM preferences WHERE pref_key = 'deepseek_api_key'");
if ($keyResult && $row = $keyResult->fetch_assoc()) define('DEEPSEEK_API_KEY', $row['pref_value']);
else die("No DeepSeek API key\n");

$emlDir = __DIR__ . '/../TEMP';
$files = glob($emlDir . '/*.eml');
if (empty($files)) { echo "No EML files\n"; exit(0); }
echo "Found " . count($files) . " EML files\n\n";

foreach ($files as $file) {
    $filename = basename($file);
    echo "=== {$filename} ===\n";
    $content = file_get_contents($file);
    if (!$content) { echo "  ERROR: Cannot read\n"; continue; }
    $text = extractTextFromEml($content);
    if (empty(trim($text))) { echo "  Empty body\n"; continue; }
    echo "  Body: " . mb_strlen($text) . " chars\n";
    
    $textLower = mb_strtolower($text);
    $isReceipt = false;
    foreach (['кассовый чек', 'чек', 'покупка', 'товар', 'цена', 'руб', 'сумма', 'касса'] as $kw) {
        if (mb_strpos($textLower, $kw) !== false) { $isReceipt = true; break; }
    }
    if (!$isReceipt) { echo "  Not a receipt\n"; continue; }
    
    echo "  Sending to AI...\n";
    $items = parseReceiptWithAI($text);
    if (!empty($items)) {
        foreach ($items as $item) {
            addProductToDB($conn, $item);
            echo "  + {$item['name']}: {$item['quantity']} {$item['unit']} @ {$item['cost']} руб | {$item['storage_temp']} | {$item['shelf_life_days']} дн\n";
        }
        echo "  Added " . count($items) . " products\n";
    } else echo "  No products\n";
    echo "\n";
}
$conn->close();
echo "Done!\n";

function extractTextFromEml($content) {
    $parts = explode("\n\n", $content, 2);
    $body = count($parts) > 1 ? $parts[1] : $content;
    if (preg_match('/Content-Transfer-Encoding:\s*base64/i', $content)) {
        $lines = explode("\n", $body); $b64 = '';
        foreach ($lines as $line) { $line = trim($line); if ($line && preg_match('/^[A-Za-z0-9+\/=]+$/', $line)) $b64 .= $line; }
        if ($b64) { $decoded = base64_decode($b64, true); if ($decoded) $body = $decoded; }
    }
    if (preg_match('/Content-Transfer-Encoding:\s*quoted-printable/i', $content)) $body = quoted_printable_decode($body);
    $detected = mb_detect_encoding($body, 'UTF-8, CP1251, KOI8-R, ASCII, ISO-8859-1', true);
    if ($detected && $detected !== 'UTF-8' && $detected !== 'ASCII') $body = mb_convert_encoding($body, 'UTF-8', $detected);
    $body = preg_replace('/<style[^>]*>.*?<\/style>/si', '', $body);
    $body = preg_replace('/<script[^>]*>.*?<\/script>/si', '', $body);
    $body = preg_replace('/<br\s*\/?>/i', "\n", $body);
    $body = preg_replace('/<\/p>/i', "\n", $body);
    $body = strip_tags($body);
    $body = html_entity_decode($body, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $body = preg_replace('/\n\s*\n\s*\n/', "\n\n", $body);
    return trim($body);
}

function parseReceiptWithAI($text) {
    if (!defined('DEEPSEEK_API_KEY') || !DEEPSEEK_API_KEY) return [];
    $systemPrompt = 'Ты — ассистент по распознаванию чеков. Извлеки товары.
Формат JSON: {"items":[{"name":"Название","quantity":1,"unit":"шт","cost":99.90,"storage_temp":"холодильник","shelf_life_days":7}]}
storage_temp: холодильник/морозилка/комнатная. shelf_life_days — срок в днях. Игнорируй: ИТОГ, СУММА, НДС, кассир, дату, скидки.';
    
    $ch = curl_init('https://api.deepseek.com/v1/chat/completions');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . DEEPSEEK_API_KEY, 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['model' => 'deepseek-chat', 'messages' => [
            ['role' => 'system', 'content' => $systemPrompt],
            ['role' => 'user', 'content' => mb_substr($text, 0, 5000)]
        ], 'temperature' => 0.1, 'max_tokens' => 2000]),
        CURLOPT_TIMEOUT => 30
    ]);
    $response = curl_exec($ch); curl_close($ch);
    $result = json_decode($response, true);
    $content = preg_replace('/```json\s*|\s*```/i', '', $result['choices'][0]['message']['content'] ?? '');
    $parsed = json_decode(trim($content), true);
    return ($parsed && isset($parsed['items']) && is_array($parsed['items'])) ? $parsed['items'] : [];
}

function addProductToDB($conn, $item) {
    $id = uniqid();
    $name = $conn->real_escape_string($item['name'] ?? 'Unknown');
    $quantity = floatval($item['quantity'] ?? 1);
    $unit = $conn->real_escape_string($item['unit'] ?? 'шт');
    $cost = floatval($item['cost'] ?? 0);
    $date = date('Y-m-d');
    $storage_temp = $conn->real_escape_string($item['storage_temp'] ?? 'комнатная');
    $shelf_life_days = intval($item['shelf_life_days'] ?? 7);
    if ($shelf_life_days <= 0) $shelf_life_days = 7;
    $category = 'общее';
    if ($storage_temp === 'холодильник') $category = 'молочные';
    if ($storage_temp === 'морозилка') $category = 'мясо';
    if ($storage_temp === 'комнатная') $category = 'бакалея';

    $conn->query("INSERT INTO purchased_products (id,name,quantity,unit,purchase_date,cost,shelf_life_days,storage_temp,category)
        VALUES ('$id','$name',$quantity,'$unit','$date',$cost,$shelf_life_days,'$storage_temp','$category')");

    $isCold = ($storage_temp === 'холодильник' || $storage_temp === 'морозилка');
    $invTable = $isCold ? 'inventory_fridge' : 'inventory_room';
    $conn->query("INSERT INTO $invTable (id,name,quantity,unit,purchase_date,cost,shelf_life_days,storage_temp,category)
        VALUES ('$id','$name',$quantity,'$unit','$date',$cost,$shelf_life_days,'$storage_temp','$category')");
}