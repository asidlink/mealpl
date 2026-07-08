<?php
$files = glob('TEMP/*.eml');
echo "Found " . count($files) . " EML files\n\n";

foreach ($files as $emlFile) {
    echo "=== " . basename($emlFile) . " ===\n";
    $raw = file_get_contents($emlFile);
    
    // Extract subject
    preg_match('/^Subject:\s*(.*)$/mi', $raw, $m);
    echo "Subject: " . ($m[1] ?? 'N/A') . "\n";
    
    // Extract Content-Type
    preg_match('/^Content-Type:\s*(.*)$/mi', $raw, $m);
    echo "Content-Type: " . ($m[1] ?? 'N/A') . "\n";
    
    // Find boundaries
    preg_match('/boundary="?([^"\s;]+)"?/i', $raw, $m);
    $boundary = $m[1] ?? '';
    echo "Boundary: " . ($boundary ?: 'N/A') . "\n";
    
    // Find the HTML/Text part
    $body = '';
    if ($boundary) {
        $parts = explode('--' . $boundary, $raw);
        foreach ($parts as $part) {
            if (stripos($part, 'Content-Type: text/plain') !== false) {
                // Extract body after double newline
                $p = explode("\n\n", $part, 2);
                if (count($p) > 1) {
                    $body = trim($p[1]);
                }
                break;
            }
            if (stripos($part, 'Content-Type: text/html') !== false) {
                $p = explode("\n\n", $part, 2);
                if (count($p) > 1) {
                    $body = trim($p[1]);
                }
                // Don't break - prefer text/plain if found later
            }
        }
    }
    
    // Check encoding
    if (preg_match('/Content-Transfer-Encoding:\s*base64/i', $raw)) {
        $body = base64_decode($body ?: '');
    } elseif (preg_match('/Content-Transfer-Encoding:\s*quoted-printable/i', $raw)) {
        $body = quoted_printable_decode($body ?: '');
    }
    
    // Extract text from HTML
    $plainText = strip_tags($body ?: '');
    $plainText = html_entity_decode($plainText, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $plainText = preg_replace('/\s+/', ' ', $plainText);
    $plainText = trim($plainText);
    
    echo "Body length: " . mb_strlen($plainText ?: 'No body found') . "\n";
    echo "Body preview: " . mb_substr($plainText, 0, 500) . "\n";
    
    // Check for receipt keywords
    $keywords = ['итог', 'сумма', 'чек', 'касса', 'магазин', 'покупка', 'товар', 'цена', 'руб', 'шт', '₽', 'спасибо', 'кассовый', 'фискальный', 'наименование', 'кол-во', 'количество'];
    $found = [];
    $lower = mb_strtolower($plainText ?: '');
    foreach ($keywords as $kw) {
        if (mb_strpos($lower, $kw) !== false) {
            $found[] = $kw;
        }
    }
    echo "Keywords found (" . count($found) . "): " . implode(', ', $found) . "\n";
    echo "\n";
}