import axios from 'axios';
import localforage from 'localforage';

let username = localStorage.getItem('mealpl_username') || '';
let password = localStorage.getItem('mealpl_password') || '';
let isPasswordVerified = !!localStorage.getItem('mealpl_verified');
let lastSyncTime = 0;
let pendingSyncTimer: any = null;
const API_BASE = 'https://pishikod.ru:4430/mealpl/PHP';

// ============ INDEXED DB (localforage) ============

const db = localforage.createInstance({
  name: 'mealpl',
  storeName: 'mealpl_cache'
});

function saveLocalCache(table: string, data: any): Promise<void> {
  return db.setItem(`mealpl_cache_${table}`, data).catch(e => {});
}

async function loadLocalCache(table: string): Promise<any[]> {
  try {
    const cached = await db.getItem<any[]>(`mealpl_cache_${table}`);
    return cached || [];
  } catch(e) {
    return [];
  }
}

// ============ AUTH & LOGIN ============

export function setCredentials(user: string, pass: string): void {
  username = user;
  password = pass;
  localStorage.setItem('mealpl_username', user);
  localStorage.setItem('mealpl_password', pass);
}

export function getCredentials(): { username: string; password: string } {
  return { username, password };
}

export function isLoggedIn(): boolean {
  return !!localStorage.getItem('mealpl_verified');
}

export async function verifyLogin(user: string, pass: string): Promise<{ success: boolean; error: string }> {
  try {
    const res = await axios.post(`${API_BASE}/mealpl.php?action=login`, 
      { username: user, password: pass },
      { timeout: 10000 }
    );
    const data = res.data;
    console.log('Login response:', JSON.stringify(data));
    if (data && data.success) {
      if (data.deepseek_api_key) {
        localStorage.setItem('pref_deepseek_api_key', data.deepseek_api_key);
      }
      setCredentials(user, pass);
      localStorage.setItem('mealpl_verified', 'true');
      isPasswordVerified = true;
      return { success: true, error: '' };
    }
    return { success: false, error: data?.error || 'Неверный логин или пароль' };
  } catch(e: any) {
    console.error('Login error:', e.message, e.response?.status, e.response?.data);
    if (e.code === 'ECONNABORTED') {
      return { success: false, error: 'Сервер не отвечает (таймаут). Проверьте подключение к интернету.' };
    }
    if (e.response?.status === 401) {
      return { success: false, error: 'Неверный логин или пароль' };
    }
    if (e.response?.status === 500) {
      return { success: false, error: 'Ошибка на сервере. Попробуйте позже.' };
    }
    if (!e.response) {
      return { success: false, error: 'Нет соединения с сервером. Проверьте интернет.' };
    }
    return { success: false, error: `Ошибка соединения: ${e.message}` };
  }
}

export function logout(): void {
  localStorage.removeItem('mealpl_verified');
  localStorage.removeItem('mealpl_username');
  localStorage.removeItem('mealpl_password');
  isPasswordVerified = false;
}

export function isVerified(): boolean {
  return isPasswordVerified || !!localStorage.getItem('mealpl_verified');
}

// ============ SELF-DESTRUCT ============

export async function destroyApp(): Promise<void> {
  try { window.localStorage.clear(); } catch(e) {}
  try { window.sessionStorage.clear(); } catch(e) {}
  try { await db.clear(); } catch(e) {}
  window.location.href = 'about:blank';
}

// ============ KNOWN PRODUCTS DATABASE ============

const KNOWN_PRODUCTS: { [key: string]: { canonical: string; defaultUnit: string; storage: string; shelfLife: number; category: string; synonyms: string[] } } = {
  'молоко': { canonical: 'Молоко', defaultUnit: 'л', storage: 'холодильник', shelfLife: 7, category: 'молочные', synonyms: ['молока', 'молочко', 'молочный', 'мол'] },
  'кефир': { canonical: 'Кефир', defaultUnit: 'л', storage: 'холодильник', shelfLife: 7, category: 'молочные', synonyms: ['кефирчик', 'кефирный'] },
  'ряженка': { canonical: 'Ряженка', defaultUnit: 'л', storage: 'холодильник', shelfLife: 7, category: 'молочные', synonyms: ['ряженочка'] },
  'йогурт': { canonical: 'Йогурт', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 14, category: 'молочные', synonyms: ['йогуртик', 'йогуртный'] },
  'сметана': { canonical: 'Сметана', defaultUnit: 'г', storage: 'холодильник', shelfLife: 14, category: 'молочные', synonyms: ['сметанка', 'сметанный'] },
  'творог': { canonical: 'Творог', defaultUnit: 'г', storage: 'холодильник', shelfLife: 7, category: 'молочные', synonyms: ['творожок', 'творожный'] },
  'масло сливочное': { canonical: 'Масло сливочное', defaultUnit: 'г', storage: 'холодильник', shelfLife: 30, category: 'молочные', synonyms: ['масло', 'сливочное масло', 'маслице'] },
  'сыр': { canonical: 'Сыр', defaultUnit: 'г', storage: 'холодильник', shelfLife: 30, category: 'молочные', synonyms: ['сырок', 'сырный', 'голландский', 'российский'] },
  'сыр плавленый': { canonical: 'Сыр плавленый', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 90, category: 'молочные', synonyms: ['плаленный сыр', 'дружба'] },
  'яйцо': { canonical: 'Яйцо куриное', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 21, category: 'молочные', synonyms: ['яйца', 'яичко', 'яичный', 'яйц'] },
  'перепелиное яйцо': { canonical: 'Яйцо перепелиное', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 30, category: 'молочные', synonyms: ['перепелиные яйца'] },
  'сливки': { canonical: 'Сливки', defaultUnit: 'л', storage: 'холодильник', shelfLife: 7, category: 'молочные', synonyms: ['сливочки', 'жирные сливки'] },
  'майонез': { canonical: 'Майонез', defaultUnit: 'г', storage: 'холодильник', shelfLife: 60, category: 'молочные', synonyms: ['майонезный'] },
  'свинина': { canonical: 'Свинина', defaultUnit: 'г', storage: 'морозилка', shelfLife: 180, category: 'мясо', synonyms: ['свиной', 'свиные ребра', 'шейка'] },
  'говядина': { canonical: 'Говядина', defaultUnit: 'г', storage: 'морозилка', shelfLife: 180, category: 'мясо', synonyms: ['говяжий', 'телятина', 'вырезка говяжья'] },
  'курица': { canonical: 'Курица', defaultUnit: 'г', storage: 'морозилка', shelfLife: 180, category: 'мясо', synonyms: ['курятина', 'курочка', 'куриный', 'грудка куриная', 'бедро', 'крылья', 'окорочок'] },
  'рис': { canonical: 'Рис', defaultUnit: 'г', storage: 'комнатная', shelfLife: 730, category: 'бакалея', synonyms: ['рисинки', 'рис белый', 'басмати', 'жасмин'] },
  'гречка': { canonical: 'Гречка', defaultUnit: 'г', storage: 'комнатная', shelfLife: 730, category: 'бакалея', synonyms: ['гречневая крупа', 'греча'] },
  'макароны': { canonical: 'Макароны', defaultUnit: 'г', storage: 'комнатная', shelfLife: 730, category: 'бакалея', synonyms: ['паста', 'спагетти', 'вермишель', 'рожки'] },
  'мука': { canonical: 'Мука пшеничная', defaultUnit: 'г', storage: 'комнатная', shelfLife: 365, category: 'бакалея', synonyms: ['мучка', 'мука ржаная'] },
  'сахар': { canonical: 'Сахар', defaultUnit: 'г', storage: 'комнатная', shelfLife: 730, category: 'бакалея', synonyms: ['сахарный песок', 'сахарок', 'сахарная пудра'] },
  'соль': { canonical: 'Соль', defaultUnit: 'г', storage: 'комнатная', shelfLife: 730, category: 'бакалея', synonyms: ['соль поваренная', 'соль морская', 'соль йодированная'] },
  'масло подсолнечное': { canonical: 'Масло подсолнечное', defaultUnit: 'л', storage: 'комнатная', shelfLife: 365, category: 'бакалея', synonyms: ['подсолнечное масло', 'растительное масло', 'оливковое масло'] },
  'картофель': { canonical: 'Картофель', defaultUnit: 'кг', storage: 'комнатная', shelfLife: 30, category: 'овощи', synonyms: ['картошка', 'картошечка'] },
  'лук репчатый': { canonical: 'Лук репчатый', defaultUnit: 'шт', storage: 'комнатная', shelfLife: 30, category: 'овощи', synonyms: ['лук', 'луковица'] },
  'морковь': { canonical: 'Морковь', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 30, category: 'овощи', synonyms: ['морковка', 'морковочка'] },
  'капуста белокочанная': { canonical: 'Капуста белокочанная', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 14, category: 'овощи', synonyms: ['капуста', 'капустка'] },
  'помидор': { canonical: 'Помидоры', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 7, category: 'овощи', synonyms: ['томат', 'помидорка', 'черри'] },
  'огурец': { canonical: 'Огурцы', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 7, category: 'овощи', synonyms: ['огурчик'] },
  'чеснок': { canonical: 'Чеснок', defaultUnit: 'шт', storage: 'комнатная', shelfLife: 60, category: 'овощи', synonyms: ['чесночок'] },
  'яблоко': { canonical: 'Яблоки', defaultUnit: 'шт', storage: 'холодильник', shelfLife: 21, category: 'фрукты', synonyms: ['яблочко'] },
  'банан': { canonical: 'Бананы', defaultUnit: 'шт', storage: 'комнатная', shelfLife: 5, category: 'фрукты', synonyms: ['бананчик'] },
  'фазан': { canonical: 'Фазан', defaultUnit: 'г', storage: 'морозилка', shelfLife: 180, category: 'мясо', synonyms: ['фазаний', 'фазанина', 'фазанчик'] },
  'хлеб': { canonical: 'Хлеб', defaultUnit: 'шт', storage: 'комнатная', shelfLife: 5, category: 'бакалея', synonyms: ['хлебушек', 'хлеб белый', 'хлеб черный', 'багет', 'хлеба', 'хлебный'] },
  'чай': { canonical: 'Чай', defaultUnit: 'шт', storage: 'комнатная', shelfLife: 365, category: 'бакалея', synonyms: ['чайный', 'черный чай', 'зеленый чай', 'пакетик чая'] },
  'кофе': { canonical: 'Кофе', defaultUnit: 'г', storage: 'комнатная', shelfLife: 365, category: 'бакалея', synonyms: ['кофейный', 'растворимый кофе', 'молотый'] },
};

// Calculate Levenshtein distance for fuzzy matching
function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = a[j - 1] === b[i - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[b.length][a.length];
}

export function getCanonicalProductName(input: string): { name: string; unit: string; storage: string; shelfLife: number; category: string } | null {
  const lower = input.toLowerCase().trim();
  if (!lower) return null;
  
  let bestMatch: { name: string; unit: string; storage: string; shelfLife: number; category: string } | null = null;
  let bestDistance = Infinity;
  
  for (const [, data] of Object.entries(KNOWN_PRODUCTS)) {
    // Exact match
    if (lower === data.canonical.toLowerCase()) return { name: data.canonical, unit: data.defaultUnit, storage: data.storage, shelfLife: data.shelfLife, category: data.category };
    
    // Check synonyms with exact/startsWith match (BOTH directions)
    for (const syn of data.synonyms) {
      const synLower = syn.toLowerCase();
      if (lower === synLower || lower.startsWith(synLower) || synLower.startsWith(lower)) return { name: data.canonical, unit: data.defaultUnit, storage: data.storage, shelfLife: data.shelfLife, category: data.category };
    }
    
    // Fuzzy match: check if canonical or any synonym is close to input
    const canonicalLower = data.canonical.toLowerCase();
    if (lower[0] === canonicalLower[0]) {
      const distCanonical = levenshteinDistance(lower, canonicalLower);
      const maxLen = Math.max(lower.length, canonicalLower.length);
      if (distCanonical <= Math.ceil(maxLen * 0.25) && distCanonical < bestDistance) {
        bestDistance = distCanonical;
        bestMatch = { name: data.canonical, unit: data.defaultUnit, storage: data.storage, shelfLife: data.shelfLife, category: data.category };
      }
    }
    
    for (const syn of data.synonyms) {
      const synLower = syn.toLowerCase();
      if (lower[0] !== synLower[0]) continue;
      const dist = levenshteinDistance(lower, synLower);
      const maxLenSync = Math.max(lower.length, synLower.length);
      if (dist <= Math.ceil(maxLenSync * 0.25) && dist < bestDistance) {
        bestDistance = dist;
        bestMatch = { name: data.canonical, unit: data.defaultUnit, storage: data.storage, shelfLife: data.shelfLife, category: data.category };
      }
    }
  }
  
  return bestMatch;
}

export function suggestProductNames(input: string): string[] {
  const lower = input.toLowerCase().trim();
  if (!lower) return [];
  const suggestions: string[] = [];
  const seen = new Set<string>();
  for (const [, data] of Object.entries(KNOWN_PRODUCTS)) {
    if (!seen.has(data.canonical) && data.canonical.toLowerCase().includes(lower)) {
      suggestions.push(data.canonical);
      seen.add(data.canonical);
    }
  }
  return suggestions.slice(0, 10);
}

export function suggestUnitsForProduct(name: string): string[] {
  const lower = name.toLowerCase().trim();
  for (const [, data] of Object.entries(KNOWN_PRODUCTS)) {
    if (data.canonical.toLowerCase().includes(lower) || data.synonyms.some(s => lower.includes(s.toLowerCase()))) {
      if (data.defaultUnit === 'шт') return ['шт', 'уп', 'г', 'кг'];
      if (data.defaultUnit === 'г') return ['г', 'кг', 'л'];
      if (data.defaultUnit === 'л') return ['л', 'мл', 'шт'];
      if (data.defaultUnit === 'кг') return ['кг', 'г', 'шт'];
      return [data.defaultUnit, 'шт'];
    }
  }
  return ['шт', 'кг', 'г', 'л', 'мл', 'уп'];
}

// ============ UNIT CONVERSION ============

const UNIT_CONVERSIONS: { [key: string]: { [fromUnit: string]: { toUnit: string; factor: number }[] } } = {
  'Водка': { 'шт': [{ toUnit: 'мл', factor: 500 }] },
  'Вино': { 'шт': [{ toUnit: 'мл', factor: 750 }] },
  'Пиво': { 'шт': [{ toUnit: 'мл', factor: 500 }] },
  'Молоко': { 'шт': [{ toUnit: 'л', factor: 1 }, { toUnit: 'мл', factor: 1000 }] },
  'Кефир': { 'шт': [{ toUnit: 'л', factor: 1 }, { toUnit: 'мл', factor: 1000 }] },
  'Ряженка': { 'шт': [{ toUnit: 'л', factor: 1 }, { toUnit: 'мл', factor: 1000 }] },
  'Сливки': { 'шт': [{ toUnit: 'мл', factor: 200 }] },
  'Масло подсолнечное': { 'шт': [{ toUnit: 'л', factor: 1 }, { toUnit: 'мл', factor: 1000 }] },
  'Масло сливочное': { 'шт': [{ toUnit: 'г', factor: 180 }] },
  'Яйцо куриное': { 'шт': [{ toUnit: 'г', factor: 50 }] },
  'Сметана': { 'шт': [{ toUnit: 'г', factor: 200 }] },
  'Майонез': { 'шт': [{ toUnit: 'г', factor: 200 }] },
  'Сок': { 'шт': [{ toUnit: 'л', factor: 1 }, { toUnit: 'мл', factor: 1000 }] },
};

function tryConvertUnit(name: string, qty: number, fromUnit: string, toUnit: string): { quantity: number; unit: string } | null {
  if (fromUnit === toUnit) return { quantity: qty, unit: toUnit };
  const canonical = getCanonicalProductName(name);
  const lookupName = canonical ? canonical.name : name;
  const productConv = UNIT_CONVERSIONS[lookupName];
  if (productConv) {
    const convRules = productConv[fromUnit];
    if (convRules) {
      for (const rule of convRules) {
        if (rule.toUnit === toUnit) return { quantity: qty * rule.factor, unit: toUnit };
      }
    }
  }
  return null;
}

// ============ API HELPERS ============

function getAuthHeader(): string {
  const encoded = btoa(`${username}:${password}`);
  return `Basic ${encoded}`;
}

async function apiRequest(method: string, table: string, data?: any): Promise<any> {
  try {
    const headers = { 
      'Authorization': getAuthHeader(),
      'Content-Type': 'application/json'
    };
    const url = `${API_BASE}/mealpl.php?table=${table}`;
    if (method === 'GET') {
      const res = await axios.get(url, { timeout: 10000, headers });
      return res.data;
    }
    if (method === 'POST') {
      const res = await axios.post(url, data, { timeout: 10000, headers });
      return res.data;
    }
    if (method === 'DELETE') {
      const res = await axios.delete(`${url}&id=${data.id}`, { timeout: 10000, headers });
      return res.data;
    }
  } catch (e: any) {
    console.error(`API ${method} ${table} error:`, e.message);
    if (e.response?.status === 401) {
      console.error('Auth failed - check username/password');
    }
    return null;
  }
}

async function syncAllData(): Promise<void> {
  try {
    const headers = { 'Authorization': getAuthHeader() };
    const res = await axios.get(`${API_BASE}/mealpl.php?action=sync`, { timeout: 15000, headers });
    if (res.data) {
      console.log('MySQL connected successfully');
      mergeSyncData('purchased_products', res.data.purchased_products);
      mergeSyncData('inventory_fridge', res.data.inventory_fridge);
      mergeSyncData('inventory_room', res.data.inventory_room);
      mergeSyncData('consumption', res.data.consumption);
      mergeSyncData('dishes', res.data.dishes);
      mergeSyncData('cooked_dishes', res.data.cooked_dishes);
      mergeSyncData('chat_history', res.data.chat_history);
    }
  } catch (e: any) {
    console.log('MySQL sync check:', e.message);
  }
}

function parseServerProduct(item: any): Product {
  return {
    id: item.id || '',
    name: item.name || '',
    quantity: parseFloat(item.quantity) || 0,
    unit: item.unit || 'шт',
    purchase_date: item.purchase_date || '',
    cost: parseFloat(item.cost) || 0,
    shelf_life_days: parseInt(item.shelf_life_days) || 7,
    storage_temp: item.storage_temp || 'комнатная',
    category: item.category || 'общее'
  };
}

async function mergeSyncData(table: string, remoteData: any[]): Promise<void> {
  const localData = await loadLocalCache(table);
  if (!remoteData || !Array.isArray(remoteData) || remoteData.length === 0) {
    if (localData && localData.length > 0) {
      console.log(`Keeping ${localData.length} local ${table} records (server is empty)`);
      return;
    }
    return;
  }
  // Parse server data to fix types (server may return numbers as strings)
  const isInventoryTable = table === 'inventory_fridge' || table === 'inventory_room';
  const parsedRemote = remoteData.map(item => isInventoryTable || table === 'purchased_products' ? parseServerProduct(item) : item);
  
  // Merge: LOCAL DATA HAS PRIORITY over remote.
  // Remote sync is background-only; local edits are the source of truth.
  const merged = new Map<string, any>();
  // Add remote data first
  for (const item of parsedRemote) {
    if (item.id) merged.set(item.id, item);
  }
  // Add local data second (overwrites remote with same id)
  for (const item of localData) {
    if (item.id) merged.set(item.id, item);
  }
  await saveLocalCache(table, Array.from(merged.values()));
  console.log(`Merged ${merged.size} ${table} records (local: ${localData.length}, remote: ${remoteData.length})`);
}

async function setupDatabaseTables(): Promise<void> {
  try {
    const headers = { 'Authorization': getAuthHeader() };
    const res = await axios.get(`${API_BASE}/mealpl.php?action=setup`, { timeout: 15000, headers });
    if (res.data?.status === 'Database ready') {
      console.log('MySQL tables ready:', res.data.tables);
    }
  } catch (e: any) {
    console.log('MySQL setup check:', e.message);
  }
}

// ============ INITIALIZATION ============

const DB_VERSION_KEY = 'mealpl_db_version';
const CURRENT_DB_VERSION = '3'; // Увеличивать при изменениях структуры (split inventory → fridge/room)

export async function initDatabase(): Promise<void> {
  console.log('Database initialized (IndexedDB + MySQL via PHP API)');
  
  // Проверяем версию и сбрасываем кеш если версия обновилась
  const storedVersion = localStorage.getItem(DB_VERSION_KEY);
  if (storedVersion !== CURRENT_DB_VERSION) {
    console.log('DB version changed, clearing local cache...');
    // Clear IndexedDB
    try { await db.clear(); } catch(e) {}
    // Clear relevant localStorage keys
    ['mealpl_cache_purchased_products', 'mealpl_cache_inventory_fridge', 'mealpl_cache_inventory_room', 
     'mealpl_cache_consumption', 'mealpl_cache_dishes', 'mealpl_cache_cooked_dishes', 'mealpl_cache_chat_history'].forEach(k => localStorage.removeItem(k));
    localStorage.setItem(DB_VERSION_KEY, CURRENT_DB_VERSION);
    console.log('Local cache cleared for new version');
  }
  
  await setupDatabaseTables();
  await syncAllData();
}

// ============ HELPERS ============

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

function todayStr(): string {
  return new Date().toISOString().split('T')[0];
}

// ============ SYNC INTERVAL ============

export async function getSyncInterval(): Promise<number> {
  const stored = localStorage.getItem('sync_interval_seconds');
  return stored ? parseInt(stored) : 60;
}

export async function setSyncInterval(seconds: number): Promise<void> {
  localStorage.setItem('sync_interval_seconds', seconds.toString());
}

async function triggerAutoSync(): Promise<void> {
  const intervalMs = (await getSyncInterval()) * 1000;
  const now = Date.now();
  if (now - lastSyncTime < intervalMs) {
    if (pendingSyncTimer) clearTimeout(pendingSyncTimer);
    pendingSyncTimer = setTimeout(() => { pendingSyncTimer = null; doSync(); }, intervalMs);
    return;
  }
  doSync();
}

async function doSync(): Promise<void> {
  try {
    lastSyncTime = Date.now();
    await syncAllData();
    console.log('Auto-sync completed');
  } catch (e) {
    console.log('Auto-sync failed:', e);
  }
}

export async function syncFromRemote(): Promise<void> {
  await syncAllData();
}

// ============ PURCHASED PRODUCTS ============

export interface Product {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  purchase_date: string;
  cost: number;
  shelf_life_days: number;
  storage_temp: string;
  category: string;
}

/**
 * Normalize product for matching: convert to canonical form
 */
function normalizeProductName(name: string): { name: string; unit: string; storage: string; shelfLife: number; category: string } {
  const result = getCanonicalProductName(name);
  if (result) return result;
  return { name, unit: 'шт', storage: 'комнатная', shelfLife: 7, category: 'общее' };
}

/**
 * Check if two products are the same (by canonical name)
 */
function isSameProduct(a: Partial<Product>, b: Partial<Product>): boolean {
  const normA = normalizeProductName(a.name || '');
  const normB = normalizeProductName(b.name || '');
  return normA.name.toLowerCase() === normB.name.toLowerCase();
}

/**
 * Merge quantities of identical products in a list
 */
function mergeSameProducts(products: Product[]): Product[] {
  const merged = new Map<string, Product>();
  
  for (const p of products) {
    const norm = normalizeProductName(p.name);
    const key = norm.name.toLowerCase();
    
    if (merged.has(key)) {
      const existing = merged.get(key)!;
      // Sum quantities (convert units if needed)
      const converted = tryConvertUnit(p.name, p.quantity, p.unit, existing.unit);
      if (converted) {
        existing.quantity += converted.quantity;
      } else if (p.unit === existing.unit) {
        existing.quantity += p.quantity;
      } else {
        // Can't convert - keep as separate entry with canonical name
        merged.set(key + '_' + p.id, { ...p, name: norm.name });
        continue;
      }
      // Keep the earliest purchase date, sum costs
      if (p.purchase_date < existing.purchase_date) {
        existing.purchase_date = p.purchase_date;
      }
      existing.cost += p.cost;
    } else {
      merged.set(key, { ...p, name: norm.name, unit: norm.unit, storage_temp: norm.storage, shelf_life_days: norm.shelfLife, category: norm.category });
    }
  }
  
  return Array.from(merged.values());
}

export async function addPurchasedProduct(product: Omit<Product, 'id'>): Promise<Product> {
  // Auto-correct product name
  const canonical = getCanonicalProductName(product.name);
  let finalProduct = { ...product };
  if (canonical) {
    finalProduct.name = canonical.name;
    if (!finalProduct.unit || finalProduct.unit === 'шт') finalProduct.unit = canonical.unit;
    if (!finalProduct.storage_temp || finalProduct.storage_temp === 'комнатная') finalProduct.storage_temp = canonical.storage;
    if (!finalProduct.shelf_life_days || finalProduct.shelf_life_days === 7) finalProduct.shelf_life_days = canonical.shelfLife;
    if (!finalProduct.category || finalProduct.category === 'общее') finalProduct.category = canonical.category;
  }
  
  const newProduct: Product = { id: generateId(), ...finalProduct };
  
  // ===== Save to local cache first (instant UI) =====
  
  // Save to purchased_products
  let purchasedCache = await loadLocalCache('purchased_products');
  purchasedCache.push(newProduct);
  purchasedCache = mergeSameProducts(purchasedCache);
  await saveLocalCache('purchased_products', purchasedCache);
  
  // Save to the correct dedicated table based on storage_temp
  const isCold = finalProduct.storage_temp === 'холодильник' || finalProduct.storage_temp === 'морозилка';
  const targetTable = isCold ? 'inventory_fridge' : 'inventory_room';
  const targetCacheKey = isCold ? 'inventory_fridge' : 'inventory_room';
  
  // Add to specific inventory cache (merge with existing)
  let invCache = await loadLocalCache(targetCacheKey);
  invCache.push({ ...newProduct });
  invCache = mergeSameProducts(invCache);
  await saveLocalCache(targetCacheKey, invCache);
  
  // ===== Try to sync to remote (background) =====
  try {
    await apiRequest('POST', 'purchased_products', newProduct);
    await apiRequest('POST', targetTable, { ...newProduct });
  } catch(e) {
    console.log('Remote sync deferred, saved locally');
  }
  
  triggerAutoSync();
  return newProduct;
}

export async function getPurchasedProducts(): Promise<Product[]> {
  // Try to sync from remote first to get latest data
  try {
    const data = await apiRequest('GET', 'purchased_products');
    if (data && Array.isArray(data) && data.length > 0) {
      await mergeSyncData('purchased_products', data);
    }
  } catch(e) {
    console.log('Remote fetch error, using local cache:', e);
  }
  
  // Always return from local cache (now merged with remote)
  const cached = await loadLocalCache('purchased_products');
  const merged = mergeSameProducts(cached);
  return merged.sort((a: Product, b: Product) => new Date(b.purchase_date).getTime() - new Date(a.purchase_date).getTime());
}

export async function updatePurchasedProduct(id: string, updates: Partial<Product>): Promise<void> {
  // Update local cache
  const cached = await loadLocalCache('purchased_products');
  const idx = cached.findIndex((p: Product) => p.id === id);
  if (idx >= 0) {
    cached[idx] = { ...cached[idx], ...updates };
    await saveLocalCache('purchased_products', cached);
  }
  // Also update both inventory caches
  for (const cacheKey of ['inventory_fridge', 'inventory_room']) {
    const invCache = await loadLocalCache(cacheKey);
    const invIdx = invCache.findIndex((p: Product) => p.id === id);
    if (invIdx >= 0) {
      invCache[invIdx] = { ...invCache[invIdx], ...updates };
      await saveLocalCache(cacheKey, invCache);
    }
  }
  
  await apiRequest('POST', 'purchased_products', { id, ...updates });
  triggerAutoSync();
}

export async function deletePurchasedProduct(id: string): Promise<void> {
  // Remove from local cache
  const cached = await loadLocalCache('purchased_products');
  await saveLocalCache('purchased_products', cached.filter((p: Product) => p.id !== id));
  
  // Also remove from both inventory caches
  for (const cacheKey of ['inventory_fridge', 'inventory_room']) {
    const invCache = await loadLocalCache(cacheKey);
    await saveLocalCache(cacheKey, invCache.filter((p: Product) => p.id !== id));
  }
  
  await apiRequest('DELETE', 'purchased_products', { id });
  triggerAutoSync();
}

// ============ INVENTORY ============

export async function getInventory(): Promise<Product[]> {
  // Merge data from both fridge and room tables
  const fridgeItems = await getFridgeInventory();
  const roomItems = await getRoomInventory();
  const allItems = [...fridgeItems, ...roomItems];
  const merged = mergeSameProducts(allItems);
  return merged.filter((p: Product) => p.quantity > 0).sort((a: Product, b: Product) => a.name.localeCompare(b.name));
}

export async function getFridgeInventory(): Promise<Product[]> {
  // Use local cache directly — sync happens at login/app start only
  const cached = await loadLocalCache('inventory_fridge');
  const merged = mergeSameProducts(cached);
  return merged.filter((p: Product) => p.quantity > 0).sort((a: Product, b: Product) => a.name.localeCompare(b.name));
}

export async function getRoomInventory(): Promise<Product[]> {
  // Use local cache directly — sync happens at login/app start only
  const cached = await loadLocalCache('inventory_room');
  const merged = mergeSameProducts(cached);
  return merged.filter((p: Product) => p.quantity > 0).sort((a: Product, b: Product) => a.name.localeCompare(b.name));
}

export async function deductFromInventory(name: string, quantity: number, unit: string, dishId?: string): Promise<{ cost: number; deducted: number; totalAvailable: number }> {
  const canonical = getCanonicalProductName(name);
  const searchName = canonical ? canonical.name : name;
  
  const items = await getInventory();
  const matchedItems = items.filter(item => {
    const itemLower = item.name.toLowerCase();
    const searchLower = searchName.toLowerCase();
    return itemLower.includes(searchLower) || searchLower.includes(itemLower) ||
           itemLower.split(' ').some((w: string) => searchLower.includes(w)) ||
           searchLower.split(' ').some((w: string) => itemLower.includes(w));
  });
  matchedItems.sort((a, b) => new Date(a.purchase_date).getTime() - new Date(b.purchase_date).getTime());
  
  let remaining = quantity;
  let totalCost = 0;
  let totalAvailable = 0;
  
  for (const item of matchedItems) totalAvailable += item.quantity;
  
  for (const item of matchedItems) {
    if (remaining <= 0) break;
    const deductQty = Math.min(remaining, item.quantity);
    const unitCost = item.quantity > 0 ? item.cost / item.quantity : 0;
    totalCost += unitCost * deductQty;
    remaining -= deductQty;
    item.quantity -= deductQty;
    
    // Update local inventory cache in the correct table
    const itemStorage = item.storage_temp;
    const isColdItem = itemStorage === 'холодильник' || itemStorage === 'морозилка';
    const itemCacheKey = isColdItem ? 'inventory_fridge' : 'inventory_room';
    const itemTable = isColdItem ? 'inventory_fridge' : 'inventory_room';
    const invCache = await loadLocalCache(itemCacheKey);
    const idx = invCache.findIndex((p: Product) => p.id === item.id);
    if (idx >= 0) {
      invCache[idx].quantity = item.quantity;
      await saveLocalCache(itemCacheKey, invCache);
    }
    
    await apiRequest('POST', itemTable, item);
    
    await apiRequest('POST', 'consumption', {
      id: generateId(),
      name: searchName,
      quantity: deductQty,
      unit: item.unit,
      purchase_date: item.purchase_date,
      cost: unitCost * deductQty,
      shelf_life_days: item.shelf_life_days,
      storage_temp: item.storage_temp,
      used_date: todayStr(),
      dish_id: dishId || ''
    });
  }
  
  triggerAutoSync();
  return { cost: totalCost, deducted: quantity - remaining, totalAvailable };
}

export async function updateInventoryItem(id: string, updates: Partial<Product>, storageTemp?: string): Promise<void> {
  // Determine which table(s) to update
  const tablesToUpdate: string[] = [];
  const cacheKeys: string[] = [];

  if (storageTemp) {
    // Update only the correct table
    const isCold = storageTemp === 'холодильник' || storageTemp === 'морозилка';
    const table = isCold ? 'inventory_fridge' : 'inventory_room';
    tablesToUpdate.push(table);
    cacheKeys.push(table);
  } else {
    // Legacy: try both (but only if record exists)
    tablesToUpdate.push('inventory_fridge', 'inventory_room');
    cacheKeys.push('inventory_fridge', 'inventory_room');
  }

  for (const cacheKey of cacheKeys) {
    const invCache = await loadLocalCache(cacheKey);
    const idx = invCache.findIndex((p: Product) => p.id === id);
    if (idx >= 0) {
      invCache[idx] = { ...invCache[idx], ...updates };
      await saveLocalCache(cacheKey, invCache);
    }
  }

  // Only update remote tables where the record actually exists
  for (const table of tablesToUpdate) {
    await apiRequest('POST', table, { id, ...updates });
  }

  // Update purchased_products cache too
  const ppCache = await loadLocalCache('purchased_products');
  const ppIdx = ppCache.findIndex((p: Product) => p.id === id);
  if (ppIdx >= 0) {
    ppCache[ppIdx] = { ...ppCache[ppIdx], ...updates };
    await saveLocalCache('purchased_products', ppCache);
    await apiRequest('POST', 'purchased_products', { id, ...updates });
  }

  // Reset sync timer to prevent immediate overwrite of local changes
  lastSyncTime = Date.now();
}

export async function deleteInventoryItem(id: string): Promise<void> {
  // Delete from both inventory caches
  for (const cacheKey of ['inventory_fridge', 'inventory_room']) {
    const invCache = await loadLocalCache(cacheKey);
    await saveLocalCache(cacheKey, invCache.filter((p: Product) => p.id !== id));
  }
  // Delete from both remote tables
  for (const table of ['inventory_fridge', 'inventory_room']) {
    await apiRequest('DELETE', table, { id });
  }
  triggerAutoSync();
}

// ============ CONSUMPTION ============

export async function getConsumption(): Promise<any[]> {
  const cached = await loadLocalCache('consumption');
  if (cached.length > 0) {
    return cached.sort((a: any, b: any) => new Date(b.used_date).getTime() - new Date(a.used_date).getTime());
  }
  const data = await apiRequest('GET', 'consumption');
  const items = (data || []).sort((a: any, b: any) => new Date(b.used_date).getTime() - new Date(a.used_date).getTime());
  await saveLocalCache('consumption', items);
  return items;
}

// ============ DISHES ============

export interface Dish {
  id: string;
  name: string;
  persons: number;
  meal_time: string;
  cook_date: string;
  total_cost: number;
  status: string;
  recipe_text?: string;
  ingredients?: string;
}

export async function createDish(dish: Omit<Dish, 'id'>): Promise<string> {
  const id = generateId();
  const newDish: Dish = { id, ...dish };
  await apiRequest('POST', 'dishes', newDish);
  await apiRequest('POST', 'cooked_dishes', { 
    id, 
    dish_name: newDish.name, 
    persons: newDish.persons, 
    meal_time: newDish.meal_time, 
    cook_date: newDish.cook_date, 
    total_cost: newDish.total_cost,
    recipe_text: newDish.recipe_text || '',
    ingredients_used: newDish.ingredients || ''
  });
  triggerAutoSync();
  return id;
}

export async function getDishes(): Promise<Dish[]> {
  const data = await apiRequest('GET', 'dishes');
  return (data || []).sort((a: Dish, b: Dish) => new Date(b.cook_date).getTime() - new Date(a.cook_date).getTime());
}

// ============ RECIPES ============

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  notes?: string;
}

export async function saveRecipe(dishId: string, ingredients: RecipeIngredient[]): Promise<void> {
  try {
    const existing = await apiRequest('GET', 'recipes');
    if (Array.isArray(existing)) {
      for (const rec of existing) {
        if (rec.dish_id === dishId) {
          await apiRequest('DELETE', 'recipes', { id: rec.id });
        }
      }
    }
  } catch(e) {}
  for (const ing of ingredients) {
    await apiRequest('POST', 'recipes', { dish_id: dishId, ingredient_name: ing.name, quantity: ing.quantity, unit: ing.unit, notes: ing.notes || '' });
  }
  triggerAutoSync();
}

export async function getRecipe(dishId: string): Promise<RecipeIngredient[]> {
  const data = await apiRequest('GET', 'recipes');
  return (data || []).filter((r: any) => r.dish_id === dishId);
}

// ============ PREFERENCES ============

export async function getPreference(key: string): Promise<string> {
  const localVal = localStorage.getItem(`pref_${key}`);
  if (localVal) return localVal;
  
  try {
    const headers = { 'Authorization': getAuthHeader() };
    const res = await axios.get(`${API_BASE}/mealpl.php?table=preferences&id=${key}`, { timeout: 5000, headers });
    const data = res.data;
    if (data?.pref_value) {
      localStorage.setItem(`pref_${key}`, data.pref_value);
      return data.pref_value;
    }
    return '';
  } catch(e) {
    return localStorage.getItem(`pref_${key}`) || '';
  }
}

export async function setPreference(key: string, value: string): Promise<void> {
  try {
    const headers = { 'Authorization': getAuthHeader(), 'Content-Type': 'application/json' };
    await axios.post(`${API_BASE}/mealpl.php?table=preferences`, { id: key, pref_key: key, pref_value: value }, { timeout: 5000, headers });
  } catch(e) {}
  localStorage.setItem(`pref_${key}`, value);
  triggerAutoSync();
}

// ============ COOKED DISHES ============

export async function getCookedDishes(): Promise<any[]> {
  const cached = await loadLocalCache('cooked_dishes');
  if (cached.length > 0) {
    return cached.sort((a: any, b: any) => new Date(b.cook_date).getTime() - new Date(a.cook_date).getTime());
  }
  const data = await apiRequest('GET', 'cooked_dishes');
  const items = (data || []).sort((a: any, b: any) => new Date(b.cook_date).getTime() - new Date(a.cook_date).getTime());
  await saveLocalCache('cooked_dishes', items);
  return items;
}

// ============ CHAT HISTORY ============

export async function saveChatMessage(sessionId: string, role: string, message: string): Promise<void> {
  await apiRequest('POST', 'chat_history', {
    id: generateId(),
    session_id: sessionId,
    role: role,
    message: message,
    timestamp: new Date().toISOString().slice(0, 19).replace('T', ' ')
  });
}

export async function getChatHistory(sessionId: string): Promise<any[]> {
  const data = await apiRequest('GET', 'chat_history');
  return (data || []).filter((h: any) => h.session_id === sessionId).sort((a: any, b: any) => a.id - b.id);
}

export async function clearChatHistory(sessionId: string): Promise<void> {
  const history = await getChatHistory(sessionId);
  for (const h of history) {
    await apiRequest('DELETE', 'chat_history', { id: h.id });
  }
}

// ============ INVENTORY CHECK ============

export async function checkProductAvailability(name: string, neededUnit?: string): Promise<{ available: boolean; quantity: number; unit: string }> {
  const items = await getInventory();
  const canonical = getCanonicalProductName(name);
  const searchName = canonical ? canonical.name.toLowerCase() : name.toLowerCase();
  
  let totalQty = 0;
  let unit = 'шт';
  let found = false;
  
  for (const item of items) {
    const itemLower = item.name.toLowerCase();
    const isMatch = itemLower.includes(searchName) || searchName.includes(itemLower) ||
                    itemLower.split(' ').some((w: string) => searchName.includes(w)) ||
                    searchName.split(' ').some((w: string) => itemLower.includes(w));
    if (isMatch) {
      totalQty += item.quantity;
      unit = item.unit;
      found = true;
    }
  }
  if (found && totalQty > 0 && neededUnit && neededUnit !== unit) {
    const converted = tryConvertUnit(name, totalQty, unit, neededUnit);
    if (converted && converted.quantity > 0) {
      return { available: true, quantity: converted.quantity, unit: converted.unit };
    }
  }
  return { available: found && totalQty > 0, quantity: totalQty, unit };
}

// ============ WIPE DATA ============

export async function wipeAllData(): Promise<void> {
  const wipeHeaders = { 'Authorization': getAuthHeader() };
  try { await axios.delete(`${API_BASE}/mealpl.php?table=purchased_products`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=inventory_fridge`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=inventory_room`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=consumption`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=dishes`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=recipes`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=cooked_dishes`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  try { await axios.delete(`${API_BASE}/mealpl.php?table=chat_history`, { timeout: 5000, headers: wipeHeaders }); } catch(e) {}
  localStorage.removeItem('mealpl_verified');
  ['purchased_products', 'inventory_fridge', 'inventory_room', 'consumption', 'dishes', 'cooked_dishes', 'chat_history'].forEach(t => db.removeItem(`mealpl_cache_${t}`));
}

export async function getAllProductNames(): Promise<string[]> {
  const names = new Set<string>();
  for (const [, data] of Object.entries(KNOWN_PRODUCTS)) names.add(data.canonical);
  const inv = await getInventory();
  inv.forEach(i => names.add(i.name));
  return Array.from(names).sort();
}