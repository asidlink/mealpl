<?php
$conn = new mysqli('localhost','root','','mealpl',3306);
if (!$conn) { echo "DB error\n"; exit(1); }
$tables = ['purchased_products','inventory_fridge','inventory_room','processed_emails'];
foreach ($tables as $t) {
    echo $t . ": " . ($conn->query("TRUNCATE TABLE $t") ? 'OK' : 'FAIL') . "\n";
}
$conn->close();
echo "Done\n";