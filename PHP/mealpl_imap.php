<?php
/**
 * MealPl IMAP Checker (локальная dev-копия)
 * Проверяет почтовые ящики по IMAP, находит письма с чеками,
 * распознаёт текст через DeepSeek AI и добавляет товары в БД.
 */

define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_NAME', 'mealpl');
define('DB_PORT', '3306');
$conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME, DB_PORT);
if ($conn->connect_error) { error_log('IMAP: DB connection failed: ' . $conn->connect_error); exit(1); }
$conn->set_charset("utf8mb4");

if (!defined('DEEPSEEK_API_KEY')) {
    $keyResult = $conn->query("SELECT pref_value FROM preferences WHERE pref_key = 'deepseek_api_key'");
    if ($keyResult && $row = $keyResult->fetch_assoc()) define('DEEPSEEK_API_KEY', $row['pref_value']);
    else define('DEEPSEEK_API_KEY', '');
}

$conn->query("CREATE TABLE IF NOT EXISTS mail_boxes (
    id INT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(255) NOT NULL, imap_server VARCHAR(255) NOT NULL,
    port INT DEFAULT 993, tls TINYINT(1) DEFAULT 1, user VARCHAR(255) NOT NULL, password VARCHAR(255) NOT NULL,
    active TINYINT(1) DEFAULT 1, last_check DATETIME NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

$conn->query("CREATE TABLE IF NOT EXISTS processed_emails (
    id INT AUTO_INCREMENT PRIMARY KEY, mailbox_id INT NOT NULL, uid INT NOT NULL,
    subject VARCHAR(500) DEFAULT '', processed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY mailbox_uid (mailbox_id, uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

$countResult = $conn->query("SELECT COUNT(*) as cnt FROM mail_boxes");
$countRow = $countResult->fetch_assoc();
if ($countRow['cnt'] == 0) {
    $insertStmt = $conn->prepare("INSERT IGNORE INTO mail_boxes (email, imap_server, port, tls, user, password, active) VALUES (?, ?, ?, 1, ?, ?, 1)");
    $insertStmt->bind_param("ssiss", $email, $server, $port, $user, $pass);
    $email = 'check2@pishikod.ru'; $server = 'pishikod.ru'; $port = 993; $user = 'check2@pishikod.ru'; $pass = '123'; $insertStmt->execute();
    $email = 'check@pishikod.ru'; $server = 'pishikod.ru'; $port = 993; $user = 'check@pishikod.ru'; $pass = '123'; $insertStmt->execute();
}

$boxResult = $conn->query("SELECT * FROM mail_boxes WHERE active = 1");
if (!$boxResult || $boxResult->num_rows === 0) { echo date('Y-m-d H:i:s') . " No active mailboxes found\n"; exit(0); }
while ($box = $boxResult->fetch_assoc()) { processMailbox($conn, $box); }
$conn->close();

/**
 * Преобразует любую кодировку в UTF-8 (принудительно)
 */
function convertToUtf8($text) {
    $detected = mb_detect_encoding($text, 'UTF-8, CP1251, KOI8-R, ISO-8859-1, ASCII', true);
    if ($detected === 'CP1251' || $detected === 'KOI8-R' || $detected === 'ISO-8859-1') {
        $converted = @iconv($detected, 'UTF-8//IGNORE', $text);
        if ($converted !== false && $converted !== '') return $converted;
        return mb_convert_encoding($text, 'UTF-8', $detected);
    }
    // Дополнительная проверка: если содержит "сбитые" CP1251-символы
    if (preg_match('/[\x80-\xFF]/', $text) && $detected !== 'UTF-8') {
        $converted = @iconv('CP1251', 'UTF-8//IGNORE', $text);
        if ($converted !== false && $converted !== '') return $converted;
    }
    return $text;
}

/**
 * Извлекает читаемый текст из HTML-контента
 */
function extractTextFromHtml($html) {
    // Удаляем стили и скрипты
    $html = preg_replace('/<style[^>]*>.*?<\/style>/si', '', $html);
    $html = preg_replace('/<script[^>]*>.*?<\/script>/si', '', $html);
    // Заменяем <br> и </p> на переносы строк
    $html = str_ireplace(['<br>', '<br/>', '<br />'], "\n", $html);
    $html = str_ireplace('</p>', "\n", $html);
    $html = str_ireplace(['</tr>', '</div>'], "\n", $html);
    $html = str_ireplace(['<td>', '<th>'], " ", $html);
    $html = strip_tags($html);
    $html = html_entity_decode($html, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    // Удаляем множественные пробелы и пустые строки
    $html = preg_replace('/[ \t]+/', ' ', $html);
    $html = preg_replace("/\n\s*\n\s*\n/", "\n\n", $html);
    return trim($html);
}

function processMailbox($conn, $box) {
    $imapStr = "{{$box['imap_server']}:{$box['port']}/imap" . ($box['tls'] ? '/ssl' : '') . "/novalidate-cert}INBOX";
    $inbox = @imap_open($imapStr, $box['user'], $box['password'], OP_READONLY, 0);
    if (!$inbox) { echo "  ERROR: Cannot connect\n"; return; }
    echo "  Connected successfully\n";
    $since = date('d-M-Y', strtotime('-30 days'));
    $emails = imap_search($inbox, 'SINCE "' . $since . '" ALL');
    if (!$emails) { echo "  No emails found\n"; imap_close($inbox); return; }
    echo "  Found " . count($emails) . " emails\n";
    foreach ($emails as $msgNum) {
        $uid = imap_uid($inbox, $msgNum);
        $checkStmt = $conn->prepare("SELECT id FROM processed_emails WHERE mailbox_id = ? AND uid = ?");
        $checkStmt->bind_param("ii", $box['id'], $uid); $checkStmt->execute();
        if ($checkStmt->get_result()->num_rows > 0) continue;
        
        $header = imap_headerinfo($inbox, $msgNum);
        $subject = @mb_decode_mimeheader($header->subject ?? '(без темы)');
        $subject = convertToUtf8($subject);
        $structure = imap_fetchstructure($inbox, $msgNum);
        
        // Извлекаем весь текст письма рекурсивно
        $allText = '';
        if (isset($structure->parts)) {
            $allText = extractAllText($inbox, $msgNum, $structure->parts);
        } else {
            $body = imap_body($inbox, $msgNum);
            if (!empty($body)) {
                if (isset($structure->encoding)) {
                    if ($structure->encoding == 3) $body = base64_decode($body);
                    elseif ($structure->encoding == 4) $body = quoted_printable_decode($body);
                }
                $allText = convertToUtf8($body);
            }
        }
        
        // Также получаем вложения с текстом
        $attachments = getAttachments($inbox, $msgNum, $structure);
        foreach ($attachments as $att) {
            $att = convertToUtf8($att);
            $allText .= "\n" . $att;
        }
        
        if (empty(trim($allText))) {
            $stmt = $conn->prepare("INSERT IGNORE INTO processed_emails (mailbox_id, uid, subject) VALUES (?, ?, ?)");
            $stmt->bind_param("iis", $box['id'], $uid, $subject);
            $stmt->execute();
            continue;
        }
        
        // Проверяем, что это чек
        $combinedCheck = mb_strtolower($subject . ' ' . $allText);
        $isReceipt = false;
        foreach (['итог', 'сумма', 'чек', 'касса', 'магазин', 'покупка', 'товар', 'цена', 'кол-во', 'количество', 'шт', 'руб', '₽', 'спасибо за покупку', 'кассовый чек', 'фискальный', 'наименование'] as $kw) {
            if (mb_strpos($combinedCheck, $kw) !== false) { $isReceipt = true; break; }
        }
        if (!$isReceipt) {
            foreach (['чек', 'receipt', 'кассовый', 'покупка'] as $kw) {
                if (mb_strpos(mb_strtolower($subject), $kw) !== false) { $isReceipt = true; break; }
            }
        }
        if (!$isReceipt) {
            $stmt = $conn->prepare("INSERT IGNORE INTO processed_emails (mailbox_id, uid, subject) VALUES (?, ?, ?)");
            $stmt->bind_param("iis", $box['id'], $uid, $subject);
            $stmt->execute();
            continue;
        }
        
        echo "  Processing: {$subject}\n";
        
        // Если текст слишком большой, обрезаем
        if (mb_strlen($allText) > 8000) {
            $allText = mb_substr($allText, 0, 8000);
        }
        
        $items = parseReceiptWithAI($allText);
        if (!empty($items)) {
            foreach ($items as $item) {
                addProductToDB($conn, $item);
                $storage = $item['storage_temp'] ?? 'комнатная';
                echo "  + {$item['name']}: {$item['quantity']} {$item['unit']} @ {$item['cost']} руб | {$storage}\n";
            }
            echo "  Added " . count($items) . " products\n";
        } else {
            echo "  No products recognized\n";
        }
        
        $stmt = $conn->prepare("INSERT IGNORE INTO processed_emails (mailbox_id, uid, subject) VALUES (?, ?, ?)");
        $stmt->bind_param("iis", $box['id'], $uid, $subject);
        $stmt->execute();
    }
    $conn->query("UPDATE mail_boxes SET last_check = NOW() WHERE id = {$box['id']}");
    imap_close($inbox);
}

/**
 * Рекурсивно извлекает текст из всех частей письма
 */
function extractAllText($inbox, $msgNum, $parts, $prefix = '') {
    $result = '';
    foreach ($parts as $key => $part) {
        $partNum = $prefix ? "{$prefix}.{$key}" : ($key + 1);
        $subtype = strtoupper($part->subtype ?? '');
        $isText = ($subtype === 'PLAIN' || $subtype === 'HTML');
        $isMultipart = (isset($part->parts) && count($part->parts) > 0);
        
        if ($isMultipart) {
            $result .= extractAllText($inbox, $msgNum, $part->parts, $partNum);
        } elseif ($isText) {
            $content = imap_fetchbody($inbox, $msgNum, $partNum);
            if (isset($part->encoding)) {
                if ($part->encoding == 3) $content = base64_decode($content);
                elseif ($part->encoding == 4) $content = quoted_printable_decode($content);
            }
            $content = convertToUtf8($content);
            if ($subtype === 'HTML') {
                $content = extractTextFromHtml($content);
            }
            $result .= "\n" . $content;
        }
    }
    return $result;
}

function getAttachments($inbox, $msgNum, $structure, $partNum = '') {
    $attachments = [];
    if (isset($structure->parts) && count($structure->parts)) {
        foreach ($structure->parts as $key => $part) {
            $currentPart = $partNum ? "{$partNum}.{$key}" : ($key + 1);
            if (isset($part->disposition) && (strtolower($part->disposition) === 'attachment' || strtolower($part->disposition) === 'inline')) {
                $content = imap_fetchbody($inbox, $msgNum, $currentPart);
                if (isset($part->encoding)) { if ($part->encoding == 3) $content = base64_decode($content); elseif ($part->encoding == 4) $content = quoted_printable_decode($content); }
                $filename = $part->dparameters[0]->value ?? 'attachment';
                if (in_array(strtolower(pathinfo($filename, PATHINFO_EXTENSION)), ['txt', 'csv', 'html', 'htm', 'eml'])) $attachments[] = $content;
            }
            if (isset($part->parts)) $attachments = array_merge($attachments, getAttachments($inbox, $msgNum, $part, $currentPart));
        }
    }
    return $attachments;
}

function parseReceiptWithAI($text) {
    if (!defined('DEEPSEEK_API_KEY') || !DEEPSEEK_API_KEY) { echo "  ERROR: No DeepSeek API key\n"; return []; }
    $systemPrompt = "Ты — ассистент по распознаванию чеков. Извлеки товары из чека.

Формат JSON (строго, без markdown-разметки, без пояснений):
{\"items\":[{\"name\":\"Название\",\"quantity\":1,\"unit\":\"шт\",\"cost\":99.90,\"storage_temp\":\"холодильник\",\"shelf_life_days\":7}]}

Правила:
- name — название товара (как в чеке). Например: \"Молоко\", \"Хлеб\", \"Сыр Российский\", \"Курица (бедро)\"
- quantity — количество
- unit — единица измерения: шт, кг, г, л, мл
- cost — цена за ОДНУ единицу в рублях
- storage_temp — ОБЯЗАТЕЛЬНО укажи правильное место хранения:
  * \"холодильник\" — молоко, кефир, сметана, йогурт, творог, сыр, масло сливочное, яйца, мясо охлаждённое, колбаса, овощи свежие (помидоры, огурцы и т.д.)
  * \"морозилка\" — мясо замороженное, курица замороженная, пельмени, рыба замороженная, мороженое
  * \"комнатная\" — крупы, макароны, хлеб, консервы, масло растительное, чай, кофе, сахар, соль, мука, сладости, напитки
- shelf_life_days — срок годности в днях (стандартно: молоко 7, кефир 7, сыр 30, яйца 21, мясо 180, хлеб 5, крупы 730, масло раст. 365)

ВАЖНО:
- Игнорируй: ИТОГ, СУММА, СДАЧА, НДС, кассир, дату, адрес магазина, скидки, бонусы, штрихкоды, карты, подписи
- Игнорируй товары с нулевой ценой
- Если товар повторяется — объедини строки и сложи quantity
- НЕ используй тему письма как название товара
- Ответ должен быть ТОЛЬКО в формате JSON, начинаться с { и заканчиваться }";

    $data = ['model' => 'deepseek-chat', 'messages' => [
        ['role' => 'system', 'content' => $systemPrompt],
        ['role' => 'user', 'content' => mb_substr($text, 0, 6000)]
    ], 'temperature' => 0.05, 'max_tokens' => 2000];
    
    $ch = curl_init('https://api.deepseek.com/v1/chat/completions');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . DEEPSEEK_API_KEY, 'Content-Type: application/json'], CURLOPT_POSTFIELDS => json_encode($data), CURLOPT_TIMEOUT => 30]);
    $response = curl_exec($ch); $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    if ($httpCode !== 200 || empty($response)) {
        echo "  AI API error: HTTP $httpCode\n";
        return [];
    }
    $result = json_decode($response, true);
    $content = preg_replace('/```json\s*|\s*```/i', '', $result['choices'][0]['message']['content'] ?? '');
    $content = trim($content);
    $parsed = json_decode($content, true);
    
    if (!$parsed || !isset($parsed['items']) || !is_array($parsed['items'])) {
        echo "  AI parse failed. Raw response: " . mb_substr($content, 0, 200) . "\n";
        return [];
    }
    
    return $parsed['items'];
}

function addProductToDB($conn, $item) {
    $id = uniqid();
    $name = $conn->real_escape_string($item['name'] ?? 'Неизвестно');
    $quantity = floatval($item['quantity'] ?? 1);
    $unit = $conn->real_escape_string($item['unit'] ?? 'шт');
    $cost = floatval($item['cost'] ?? 0);
    $date = date('Y-m-d');
    $storage_temp = $conn->real_escape_string($item['storage_temp'] ?? 'комнатная');
    $shelf_life_days = intval($item['shelf_life_days'] ?? 7);
    if ($shelf_life_days <= 0) $shelf_life_days = 7;
    
    // Определяем категорию по температуре хранения и названию
    $category = 'общее';
    $nameLower = mb_strtolower($name);
    if ($storage_temp === 'холодильник') {
        if (mb_strpos($nameLower, 'молок') !== false || mb_strpos($nameLower, 'кефир') !== false || 
            mb_strpos($nameLower, 'сметан') !== false || mb_strpos($nameLower, 'творог') !== false ||
            mb_strpos($nameLower, 'йогурт') !== false || mb_strpos($nameLower, 'сливк') !== false ||
            mb_strpos($nameLower, 'сыр') !== false || mb_strpos($nameLower, 'масло слив') !== false ||
            mb_strpos($nameLower, 'яйц') !== false || mb_strpos($nameLower, 'молоч') !== false) {
            $category = 'молочные';
        } elseif (mb_strpos($nameLower, 'мяс') !== false || mb_strpos($nameLower, 'свин') !== false ||
                  mb_strpos($nameLower, 'говяд') !== false || mb_strpos($nameLower, 'куриц') !== false ||
                  mb_strpos($nameLower, 'колбас') !== false || mb_strpos($nameLower, 'сосис') !== false) {
            $category = 'мясо';
        } elseif (mb_strpos($nameLower, 'помидор') !== false || mb_strpos($nameLower, 'огурец') !== false ||
                  mb_strpos($nameLower, 'морков') !== false || mb_strpos($nameLower, 'капуст') !== false ||
                  mb_strpos($nameLower, 'лук') !== false || mb_strpos($nameLower, 'свекл') !== false ||
                  mb_strpos($nameLower, 'салат') !== false || mb_strpos($nameLower, 'зелен') !== false ||
                  mb_strpos($nameLower, 'овощ') !== false) {
            $category = 'овощи';
        } elseif (mb_strpos($nameLower, 'яблок') !== false || mb_strpos($nameLower, 'банан') !== false ||
                  mb_strpos($nameLower, 'фрукт') !== false || mb_strpos($nameLower, 'апельсин') !== false ||
                  mb_strpos($nameLower, 'виноград') !== false) {
            $category = 'фрукты';
        }
    } elseif ($storage_temp === 'морозилка') {
        if (mb_strpos($nameLower, 'мяс') !== false || mb_strpos($nameLower, 'свин') !== false ||
            mb_strpos($nameLower, 'говяд') !== false || mb_strpos($nameLower, 'куриц') !== false ||
            mb_strpos($nameLower, 'фарш') !== false) {
            $category = 'мясо';
        } elseif (mb_strpos($nameLower, 'пельмен') !== false || mb_strpos($nameLower, 'вареник') !== false ||
                  mb_strpos($nameLower, 'морожен') !== false || mb_strpos($nameLower, 'полуфабрикат') !== false) {
            $category = 'мясо';
        } elseif (mb_strpos($nameLower, 'рыб') !== false || mb_strpos($nameLower, 'кревет') !== false ||
                  mb_strpos($nameLower, 'морепродукт') !== false) {
            $category = 'рыба';
        }
    } else { // комнатная
        if (mb_strpos($nameLower, 'хлеб') !== false || mb_strpos($nameLower, 'батон') !== false ||
            mb_strpos($nameLower, 'багет') !== false) {
            $category = 'бакалея';
        } elseif (mb_strpos($nameLower, 'рис') !== false || mb_strpos($nameLower, 'гречк') !== false ||
                  mb_strpos($nameLower, 'макарон') !== false || mb_strpos($nameLower, 'паст') !== false ||
                  mb_strpos($nameLower, 'мук') !== false || mb_strpos($nameLower, 'сахар') !== false ||
                  mb_strpos($nameLower, 'соль') !== false || mb_strpos($nameLower, 'круп') !== false ||
                  mb_strpos($nameLower, 'овсян') !== false || mb_strpos($nameLower, 'пшен') !== false ||
                  mb_strpos($nameLower, 'чечевиц') !== false || mb_strpos($nameLower, 'горох') !== false) {
            $category = 'бакалея';
        } elseif (mb_strpos($nameLower, 'масло') !== false || mb_strpos($nameLower, 'подсолнеч') !== false ||
                  mb_strpos($nameLower, 'оливков') !== false) {
            $category = 'бакалея';
        } elseif (mb_strpos($nameLower, 'консерв') !== false || mb_strpos($nameLower, 'тушен') !== false ||
                  mb_strpos($nameLower, 'паштет') !== false) {
            $category = 'бакалея';
        } elseif (mb_strpos($nameLower, 'чай') !== false || mb_strpos($nameLower, 'кофе') !== false ||
                  mb_strpos($nameLower, 'какао') !== false) {
            $category = 'бакалея';
        } elseif (mb_strpos($nameLower, 'конфет') !== false || mb_strpos($nameLower, 'шоколад') !== false ||
                  mb_strpos($nameLower, 'печень') !== false || mb_strpos($nameLower, 'вафл') !== false ||
                  mb_strpos($nameLower, 'пряник') !== false || mb_strpos($nameLower, 'зефир') !== false ||
                  mb_strpos($nameLower, 'мармелад') !== false) {
            $category = 'бакалея';
        } elseif (mb_strpos($nameLower, 'напит') !== false || mb_strpos($nameLower, 'вод') !== false ||
                  mb_strpos($nameLower, 'сок') !== false || mb_strpos($nameLower, 'компот') !== false ||
                  mb_strpos($nameLower, 'лимонад') !== false) {
            $category = 'напитки';
        } elseif (mb_strpos($nameLower, 'фрукт') !== false || mb_strpos($nameLower, 'яблок') !== false ||
                  mb_strpos($nameLower, 'банан') !== false || mb_strpos($nameLower, 'апельсин') !== false) {
            $category = 'фрукты';
        } elseif (mb_strpos($nameLower, 'картофел') !== false || mb_strpos($nameLower, 'картошк') !== false ||
                  mb_strpos($nameLower, 'лук') !== false || mb_strpos($nameLower, 'чеснок') !== false) {
            $category = 'овощи';
        }
    }

    $stmt = $conn->prepare("INSERT INTO purchased_products (id,name,quantity,unit,purchase_date,cost,shelf_life_days,storage_temp,category)
        VALUES (?,?,?,?,?,?,?,?,?)");
    $stmt->bind_param("ssdsdisss", $id, $name, $quantity, $unit, $date, $cost, $shelf_life_days, $storage_temp, $category);
    $stmt->execute();

    $isCold = ($storage_temp === 'холодильник' || $storage_temp === 'морозилка');
    $invTable = $isCold ? 'inventory_fridge' : 'inventory_room';
    $stmt2 = $conn->prepare("INSERT INTO $invTable (id,name,quantity,unit,purchase_date,cost,shelf_life_days,storage_temp,category)
        VALUES (?,?,?,?,?,?,?,?,?)");
    $stmt2->bind_param("ssdsdisss", $id, $name, $quantity, $unit, $date, $cost, $shelf_life_days, $storage_temp, $category);
    $stmt2->execute();
}

echo date('Y-m-d H:i:s') . " IMAP check completed\n";