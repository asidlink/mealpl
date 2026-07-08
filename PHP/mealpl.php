<?php
/**
 * MealPl API Router
 */
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Authorization, Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_NAME', 'mealpl');
define('DB_PORT', '3306');

$conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME, DB_PORT);
if ($conn->connect_error) { http_response_code(500); echo json_encode(['error'=>'DB connect failed']); exit; }
$conn->set_charset("utf8mb4");

$action = $_GET['action'] ?? '';
$table  = $_GET['table'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// Login & setup — no auth required
if ($method === 'POST' && $action === 'login')  { handleLogin($conn);  exit; }
if ($method === 'GET'  && $action === 'setup')  { handleSetup($conn);  exit; }

// All other requests require Basic Auth
if (!authenticate($conn)) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); exit; }

if ($method === 'GET'    && $action === 'sync')  handleSync($conn);
elseif ($method === 'GET'    && $table)           handleGet($conn, $table, $_GET['id']??null);
elseif ($method === 'POST'   && $table)           handlePost($conn, $table);
elseif ($method === 'DELETE' && $table)           handleDelete($conn, $table, $_GET['id']??null);
else { http_response_code(404); echo json_encode(['error'=>'Not found']); }

$conn->close();

// ============ AUTH ============

function authenticate($conn) {
    if (!isset($_SERVER['PHP_AUTH_USER'], $_SERVER['PHP_AUTH_PW'])) return false;
    $u = $_SERVER['PHP_AUTH_USER']; $p = $_SERVER['PHP_AUTH_PW'];
    // Try app_users (plaintext)
    $s = $conn->prepare("SELECT password FROM app_users WHERE username=?");
    $s->bind_param("s",$u); $s->execute(); $r=$s->get_result();
    if ($row=$r->fetch_assoc()) return ($p===$row['password']);
    // Fallback: old users table with bcrypt
    if ($conn->query("SHOW TABLES LIKE 'users'")->num_rows>0) {
        $s2=$conn->prepare("SELECT password_hash FROM users WHERE username=?");
        $s2->bind_param("s",$u); $s2->execute(); $r2=$s2->get_result();
        if ($row2=$r2->fetch_assoc()) return password_verify($p,$row2['password_hash']);
    }
    return false;
}

function ensureAppUsersTable($conn) {
    $conn->query("CREATE TABLE IF NOT EXISTS app_users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Migrate from old users table if it exists and app_users is empty
    $cnt=$conn->query("SELECT COUNT(*) as c FROM app_users");
    $cr=$cnt?$cnt->fetch_assoc():null;
    if ($cr && $cr['c']==0 && $conn->query("SHOW TABLES LIKE 'users'")->num_rows>0) {
        $old=$conn->query("SELECT username, password_hash FROM users");
        while ($or=$old->fetch_assoc()) {
            // Store password_hash as-is (will be treated as plaintext in new system)
            $eu=$conn->real_escape_string($or['username']);
            $ep=$conn->real_escape_string($or['password_hash']);
            $conn->query("INSERT IGNORE INTO app_users (username, password) VALUES ('$eu','$ep')");
        }
    }
    // Default admin if still empty
    $cnt2=$conn->query("SELECT COUNT(*) as c FROM app_users");
    $cr2=$cnt2?$cnt2->fetch_assoc():null;
    if ($cr2 && $cr2['c']==0) {
        $conn->query("INSERT INTO app_users (username, password) VALUES ('admin','admin123')");
    }
}

function handleLogin($conn) {
    ensureAppUsersTable($conn);
    $input=json_decode(file_get_contents('php://input'),true);
    $username=$input['username']??''; $password=$input['password']??'';
    if (!$username||!$password){ http_response_code(400); echo json_encode(['success'=>false,'error'=>'Username and password required']); return; }
    
    $ok=false;
    // Try app_users (plaintext)
    $s=$conn->prepare("SELECT password FROM app_users WHERE username=?");
    $s->bind_param("s",$username); $s->execute(); $r=$s->get_result();
    if ($row=$r->fetch_assoc()) { $ok=($password===$row['password']); }
    // Fallback: old users table with bcrypt
    if (!$ok && $conn->query("SHOW TABLES LIKE 'users'")->num_rows>0) {
        $s2=$conn->prepare("SELECT password_hash FROM users WHERE username=?");
        $s2->bind_param("s",$username); $s2->execute(); $r2=$s2->get_result();
        if ($row2=$r2->fetch_assoc()) { $ok=password_verify($password,$row2['password_hash']); }
    }
    
    if ($ok) {
        $kr=$conn->query("SELECT pref_value FROM preferences WHERE pref_key='deepseek_api_key'");
        $apiKey=($kr&&$krow=$kr->fetch_assoc())?$krow['pref_value']:'';
        echo json_encode(['success'=>true,'deepseek_api_key'=>$apiKey]);
    } else {
        http_response_code(401);
        echo json_encode(['success'=>false,'error'=>'Неверный логин или пароль']);
    }
}

// ============ SETUP ============

function handleSetup($conn) {
    ensureAppUsersTable($conn);
    $tables=[
        "preferences"=>"CREATE TABLE IF NOT EXISTS preferences (id VARCHAR(255) PRIMARY KEY, pref_key VARCHAR(255) NOT NULL, pref_value TEXT, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "purchased_products"=>"CREATE TABLE IF NOT EXISTS purchased_products (id VARCHAR(50) PRIMARY KEY, name VARCHAR(500) NOT NULL, quantity DECIMAL(10,3) DEFAULT 1, unit VARCHAR(20) DEFAULT 'шт', purchase_date DATE, cost DECIMAL(10,2) DEFAULT 0, shelf_life_days INT DEFAULT 7, storage_temp VARCHAR(50) DEFAULT 'комнатная', category VARCHAR(100) DEFAULT 'общее', created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "inventory_fridge"=>"CREATE TABLE IF NOT EXISTS inventory_fridge (id VARCHAR(50) PRIMARY KEY, name VARCHAR(500) NOT NULL, quantity DECIMAL(10,3) DEFAULT 1, unit VARCHAR(20) DEFAULT 'шт', purchase_date DATE, cost DECIMAL(10,2) DEFAULT 0, shelf_life_days INT DEFAULT 7, storage_temp VARCHAR(50) DEFAULT 'холодильник', category VARCHAR(100) DEFAULT 'общее', created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "inventory_room"=>"CREATE TABLE IF NOT EXISTS inventory_room (id VARCHAR(50) PRIMARY KEY, name VARCHAR(500) NOT NULL, quantity DECIMAL(10,3) DEFAULT 1, unit VARCHAR(20) DEFAULT 'шт', purchase_date DATE, cost DECIMAL(10,2) DEFAULT 0, shelf_life_days INT DEFAULT 7, storage_temp VARCHAR(50) DEFAULT 'комнатная', category VARCHAR(100) DEFAULT 'общее', created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "consumption"=>"CREATE TABLE IF NOT EXISTS consumption (id VARCHAR(50) PRIMARY KEY, name VARCHAR(500) NOT NULL, quantity DECIMAL(10,3) DEFAULT 1, unit VARCHAR(20) DEFAULT 'шт', purchase_date DATE, cost DECIMAL(10,2) DEFAULT 0, shelf_life_days INT DEFAULT 7, storage_temp VARCHAR(50) DEFAULT 'комнатная', used_date DATE, dish_id VARCHAR(50) DEFAULT '', created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "dishes"=>"CREATE TABLE IF NOT EXISTS dishes (id VARCHAR(50) PRIMARY KEY, name VARCHAR(500) NOT NULL, persons INT DEFAULT 1, meal_time VARCHAR(50) DEFAULT 'обед', cook_date DATE, total_cost DECIMAL(10,2) DEFAULT 0, status VARCHAR(50) DEFAULT 'planned', recipe_text TEXT, ingredients TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "cooked_dishes"=>"CREATE TABLE IF NOT EXISTS cooked_dishes (id VARCHAR(50) PRIMARY KEY, dish_name VARCHAR(500) NOT NULL, persons INT DEFAULT 1, meal_time VARCHAR(50) DEFAULT 'обед', cook_date DATE, total_cost DECIMAL(10,2) DEFAULT 0, recipe_text TEXT, ingredients_used TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "recipes"=>"CREATE TABLE IF NOT EXISTS recipes (id INT AUTO_INCREMENT PRIMARY KEY, dish_id VARCHAR(50) NOT NULL, ingredient_name VARCHAR(500) NOT NULL, quantity DECIMAL(10,3) DEFAULT 1, unit VARCHAR(20) DEFAULT 'шт', notes TEXT, INDEX idx_dish_id (dish_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "chat_history"=>"CREATE TABLE IF NOT EXISTS chat_history (id VARCHAR(50) PRIMARY KEY, session_id VARCHAR(100) NOT NULL, role VARCHAR(50) NOT NULL, message TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP, INDEX idx_session (session_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    ];
    $created=[];
    foreach($tables as $n=>$sql){ if($conn->query($sql)) $created[]=$n; }
    echo json_encode(['status'=>'Database ready','tables'=>$created]);
}

// ============ SYNC ============

function handleSync($conn) {
    $tables=['purchased_products','inventory_fridge','inventory_room','consumption','dishes','cooked_dishes','chat_history'];
    $data=[];
    foreach($tables as $t){ $r=$conn->query("SELECT * FROM $t"); $data[$t]=[]; if($r) while($row=$r->fetch_assoc()) $data[$t][]=$row; }
    echo json_encode($data);
}

// ============ CRUD ============

$ALLOWED=['purchased_products','inventory_fridge','inventory_room','consumption','dishes','cooked_dishes','recipes','chat_history','preferences'];

function handleGet($conn,$table,$id) {
    global $ALLOWED;
    if(!in_array($table,$ALLOWED)){ http_response_code(400); echo json_encode(['error'=>'Invalid table']); return; }
    if($table==='preferences'&&$id){ $s=$conn->prepare("SELECT * FROM preferences WHERE pref_key=?"); $s->bind_param("s",$id); $s->execute(); $r=$s->get_result(); echo json_encode($r->fetch_assoc()?:[]); return; }
    $r=$conn->query("SELECT * FROM $table"); $rows=[]; if($r) while($row=$r->fetch_assoc()) $rows[]=$row;
    echo json_encode($rows);
}

function handlePost($conn,$table) {
    global $ALLOWED;
    if(!in_array($table,$ALLOWED)){ http_response_code(400); echo json_encode(['error'=>'Invalid table']); return; }
    $input=json_decode(file_get_contents('php://input'),true);
    if(!$input||!isset($input['id'])){ http_response_code(400); echo json_encode(['error'=>'Missing id']); return; }
    $id=$conn->real_escape_string($input['id']);
    $check=$conn->query("SELECT id FROM $table WHERE id='$id'");
    if($check&&$check->num_rows>0){ $sets=[]; foreach($input as $k=>$v){ if($k==='id') continue; $sets[]="`$k`='".$conn->real_escape_string($v)."'"; } if($sets) $conn->query("UPDATE $table SET ".implode(', ',$sets)." WHERE id='$id'"); }
    else { $cols=[]; $vals=[]; foreach($input as $k=>$v){ $cols[]="`$k`"; $vals[]="'".$conn->real_escape_string($v)."'"; } $conn->query("INSERT INTO $table (".implode(', ',$cols).") VALUES (".implode(', ',$vals).")"); }
    echo json_encode(['success'=>true,'id'=>$id]);
}

function handleDelete($conn,$table,$id) {
    global $ALLOWED;
    if(!in_array($table,$ALLOWED)){ http_response_code(400); echo json_encode(['error'=>'Invalid table']); return; }
    if(!$id){ $conn->query("DELETE FROM $table"); echo json_encode(['success'=>true,'deleted'=>'all']); return; }
    $conn->query("DELETE FROM $table WHERE id='".$conn->real_escape_string($id)."'");
    echo json_encode(['success'=>true,'id'=>$id]);
}