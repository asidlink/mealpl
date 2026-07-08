<?php
echo "=== Детальный анализ письма с чеком ===\n\n";

$server = 'pishikod.ru';
$port = 993;
$user = 'check2@pishikod.ru';
$pass = '123';

$inbox = @imap_open("{{$server}:{$port}/imap/ssl/novalidate-cert}INBOX", $user, $pass, OP_READONLY, 0);
if (!$inbox) {
    echo "ERROR: " . implode(', ', imap_errors()) . "\n"; exit(1);
}

$since = date('d-M-Y', strtotime('-30 days'));
$emails = imap_search($inbox, 'SINCE "' . $since . '" ALL');

foreach ($emails as $msgNum) {
    $header = imap_headerinfo($inbox, $msgNum);
    $subject = @mb_decode_mimeheader($header->subject ?? '');
    $from = ($header->from[0]->mailbox ?? '') . '@' . ($header->from[0]->host ?? '');
    
    // Ищем письма от OFD или с темой "Кассовый чек"
    if (stripos($from, 'ofd.ru') === false && stripos($from, 'ofd-magnit') === false && stripos($subject, 'Кассовый') === false && stripos($subject, 'Чек') === false) {
        continue;
    }
    
    echo "=== Письмо: {$subject} (От: {$from}) ===\n";
    echo "MsgNum: {$msgNum}\n";
    
    // Получаем структуру письма
    $structure = imap_fetchstructure($inbox, $msgNum);
    
    // Показываем структуру
    echo "\nСТРУКТУРА ПИСЬМА:\n";
    printStructure($structure);
    
    // Пробуем разные способы получения тела
    echo "\n\nСПОСОБ 1: imap_body (raw):\n";
    $rawBody = imap_body($inbox, $msgNum);
    echo "  Длина: " . strlen($rawBody) . "\n";
    echo "  Первые 300 символов: " . mb_substr($rawBody, 0, 300) . "\n";
    
    echo "\nСПОСОБ 2: imap_fetchbody с пустой строкой:\n";
    $body0 = imap_fetchbody($inbox, $msgNum, "");
    echo "  Длина: " . strlen($body0) . "\n";
    if (strlen($body0) > 0) {
        echo "  Первые 500 символов: " . mb_substr($body0, 0, 500) . "\n";
    }
    
    echo "\nСПОСОБ 3: imap_fetchbody частей 1,2,3:\n";
    for ($i = 1; $i <= 3; $i++) {
        $part = imap_fetchbody($inbox, $msgNum, $i);
        echo "  Часть {$i}: длина=" . strlen($part);
        if (strlen($part) > 0) {
            echo ", первые 100=" . mb_substr($part, 0, 100);
        }
        echo "\n";
    }
    
    // Пробуем multipart
    if (isset($structure->parts)) {
        echo "\nСПОСОБ 4: multipart рекурсивно:\n";
        walkParts($inbox, $msgNum, $structure->parts);
    }
    
    break; // Только первое найденное
}

imap_close($inbox);

function printStructure($s, $indent = 0) {
    $p = str_repeat("  ", $indent);
    echo "{$p}type={$s->type}, subtype={$s->subtype}, encoding={$s->encoding}\n";
    if (isset($s->parameters)) {
        foreach ($s->parameters as $param) {
            echo "{$p}  param: {$param->attribute} = {$param->value}\n";
        }
    }
    if (isset($s->dparameters)) {
        foreach ($s->dparameters as $param) {
            echo "{$p}  dparam: {$param->attribute} = {$param->value}\n";
        }
    }
    if (isset($s->parts) && count($s->parts)) {
        foreach ($s->parts as $k => $part) {
            echo "{$p}Part[{$k}]:\n";
            printStructure($part, $indent + 1);
        }
    }
}

function walkParts($inbox, $msgNum, $parts, $prefix = '') {
    foreach ($parts as $key => $part) {
        $partNum = $prefix ? "{$prefix}.{$key}" : ($key + 1);
        $contentType = $part->subtype ?? '';
        $isText = ($contentType === 'PLAIN' || $contentType === 'HTML');
        $isMultipart = (isset($part->parts) && count($part->parts) > 0);
        
        echo "  Part {$partNum}: type={$part->type}, subtype={$contentType}, encoding={$part->encoding}, multipart=" . ($isMultipart ? 'yes' : 'no') . "\n";
        
        if ($isMultipart) {
            walkParts($inbox, $msgNum, $part->parts, $partNum);
        } elseif ($isText) {
            $content = imap_fetchbody($inbox, $msgNum, $partNum);
            if (isset($part->encoding)) {
                switch ($part->encoding) {
                    case 3: $content = base64_decode($content); break;
                    case 4: $content = quoted_printable_decode($content); break;
                }
            }
            echo "    Raw length: " . strlen($content) . "\n";
            echo "    Content preview: " . mb_substr($content, 0, 500) . "\n";
            
            // Проверяем ключевые слова
            $lower = mb_strtolower($content);
            foreach (['итог', 'сумма', 'чек', 'касса', 'руб', 'цена', 'наименование'] as $kw) {
                if (mb_strpos($lower, $kw) !== false) {
                    echo "    ^^ KEYWORD: {$kw}\n";
                }
            }
        } elseif ($part->type === 3) { // application/octet-stream или вложение
            echo "    Вложение (type=3)\n";
            if (isset($part->dparameters)) {
                foreach ($part->dparameters as $dp) {
                    if ($dp->attribute === 'filename' || $dp->attribute === 'name') {
                        echo "    Файл: {$dp->value}\n";
                    }
                }
            }
            // Пробуем прочитать как текст
            $content = imap_fetchbody($inbox, $msgNum, $partNum);
            if (isset($part->encoding)) {
                switch ($part->encoding) {
                    case 3: $content = base64_decode($content); break;
                    case 4: $content = quoted_printable_decode($content); break;
                }
            }
            echo "    Size: " . strlen($content) . "\n";
            echo "    Preview: " . mb_substr($content, 0, 300) . "\n";
        }
    }
}