import React, { useState, useEffect, useRef } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonButton, IonIcon, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonText, IonSpinner, IonToast, IonInput, IonSelect, IonSelectOption } from '@ionic/react';
import { closeCircle, add, camera, createOutline, saveOutline } from 'ionicons/icons';
import { addPurchasedProduct } from '../services/database';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import Tesseract from 'tesseract.js';

const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

function getDeepSeekKey(): string {
  return localStorage.getItem('pref_deepseek_api_key') || '';
}

interface ProductResult {
  name: string;
  quantity: number;
  unit: string;
  storage_temp: string;
  shelf_life_days: number;
  category: string;
  barcode?: string;
  production_date?: string;
  expiry_date?: string;
  weight_volume?: string;
}

const LabelScanner: React.FC = () => {
  const [step, setStep] = useState<'idle' | 'capturing' | 'ocr' | 'ai' | 'editing' | 'error' | 'manual'>('idle');
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [progress, setProgress] = useState('');
  const workerRef = useRef<Tesseract.Worker | null>(null);
  const [workerReady, setWorkerReady] = useState(false);

  const [editName, setEditName] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editUnit, setEditUnit] = useState('шт');
  const [editStorage, setEditStorage] = useState('комнатная');
  const [editShelfLife, setEditShelfLife] = useState('30');
  const [editCategory, setEditCategory] = useState('общее');
  const [editExpiry, setEditExpiry] = useState('');
  const [editBarcode, setEditBarcode] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const worker = await Tesseract.createWorker('rus', 1, {
          logger: m => {
            if (m.status === 'loading tesseract core') setProgress('Загрузка движка...');
            else if (m.status === 'initializing tesseract') setProgress('Инициализация...');
            else if (m.status === 'loading language traineddata') setProgress('Загрузка языка...');
          },
        });
        if (!cancelled) { workerRef.current = worker; setWorkerReady(true); setProgress(''); }
      } catch (e) { console.error('Tesseract init error:', e); }
    })();
    return () => { cancelled = true; workerRef.current?.terminate(); };
  }, []);

  const captureAndOCR = async () => {
    setStep('capturing');
    setProgress('');

    // Higher resolution for small text readability
    let photoDataUrl: string;
    try {
      const photo = await Camera.getPhoto({
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
        quality: 92,
        width: 1200,
      });
      photoDataUrl = photo.dataUrl!;
    } catch (e: any) {
      if (e.message?.includes('cancel') || e.message?.includes('Cancelled')) { setStep('idle'); return; }
      setStep('idle');
      setToastMsg('Не удалось открыть камеру. Проверьте разрешения.');
      setShowToast(true);
      return;
    }

    setStep('ocr');
    setProgress('Распознавание текста...');
    let text = '';
    try {
      const worker = workerRef.current;
      if (!worker) { setStep('error'); setToastMsg('Модуль распознавания не загружен.'); setShowToast(true); return; }
      const result = await worker.recognize(photoDataUrl);
      text = result.data.text.trim();
    } catch (e: any) { setStep('error'); setToastMsg('Ошибка распознавания текста.'); setShowToast(true); return; }

    if (!text || text.length < 2) { setStep('error'); setToastMsg('Текст не распознан. Попробуйте ещё раз при хорошем освещении.'); setShowToast(true); return; }

    setOcrText(text);

    setStep('ai');
    setProgress('Анализ через ИИ...');
    const apiKey = getDeepSeekKey();
    if (!apiKey) { setStep('error'); setToastMsg('Не задан DeepSeek API ключ.'); setShowToast(true); return; }

    try {
      const parsed = await parseWithAI(apiKey, text.substring(0, 5000));
      if (parsed) {
        setEditName(parsed.name);
        setEditWeight(parsed.weight_volume || '');
        setEditQty(String(parsed.quantity));
        setEditUnit(parsed.unit);
        setEditStorage(parsed.storage_temp);
        setEditShelfLife(String(parsed.shelf_life_days));
        setEditCategory(parsed.category);
        setEditExpiry(parsed.expiry_date || '');
        setEditBarcode(parsed.barcode || '');
        setStep('editing');
      } else {
        setStep('error');
        setToastMsg('Не удалось извлечь данные. Проверьте распознанный текст.');
        setShowToast(true);
      }
    } catch (e: any) { setStep('error'); setToastMsg('Ошибка связи с ИИ. Проверьте интернет.'); setShowToast(true); }
  };

  const parseWithAI = async (apiKey: string, text: string): Promise<ProductResult | null> => {
    const systemPrompt = `Ты — ассистент для извлечения данных о продукте из текста этикетки.
Распознанный текст может содержать OCR-ошибки.

Верни ТОЛЬКО JSON (без markdown, без пояснений):
{
  "name": "название продукта",
  "quantity": 1,
  "unit": "шт",
  "barcode": "4606222113595 или null",
  "weight_volume": "500г или null",
  "storage_temp": "холодильник",
  "shelf_life_days": 30,
  "category": "молочные",
  "production_date": "2026-01-15 или null",
  "expiry_date": "2026-02-15 или null"
}

Правила:
- name — точное название продукта с этикетки
- quantity — количество. Если указан вес/объём (500г, 1л и т.п.), то quantity=1, unit="шт" (одна упаковка). Если продукт весовой/развесной и указан точный вес в граммах/кг — укажи это количество и соответствующую единицу.
- unit — шт (для упаковок), кг, г, л, мл. Определяй по контексту: если вес/объём указан как характеристика упаковки — unit=шт; если как фактическое количество — соответствующий unit.
- weight_volume — вес или объём упаковки ("500г", "1л") если указан, иначе null
- barcode — цифровой штрихкод (12-14 цифр подряд) если есть, иначе null
- storage_temp — "холодильник" (молочные,сыр,яйца,майонез,соусы,свежие овощи/мясо/рыба), "морозилка" (замороженные), "комнатная" (бакалея,крупы,хлеб,консервы,масло,сладости,напитки)
- shelf_life_days — срок годности в днях (стандартно: молочные 7-14, соусы/майонез 90-180, мясо замор. 180, крупы 365, консервы 730, хлеб 5)
- category: "молочные","мясо","овощи","фрукты","бакалея","напитки","рыба","соусы","заморозка","хлеб","сладости","общее"
- production_date/expiry_date — даты если указаны, иначе null`;

    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Распознанный текст (с OCR-ошибками):\n\`\`\`\n${text}\n\`\`\`` },
        ],
        temperature: 0.05,
        max_tokens: 600,
      }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const content = (data.choices?.[0]?.message?.content || '').replace(/```json\s*|\s*```/gi, '').trim();
    let parsed: any;
    try { parsed = JSON.parse(content); } catch {
      const m = content.match(/\{[\s\S]*\}/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch { return null; } } else return null;
    }
    if (!parsed.name) return null;
    return {
      name: parsed.name, quantity: parsed.quantity || 1, unit: parsed.unit || 'шт',
      barcode: parsed.barcode || undefined, weight_volume: parsed.weight_volume || undefined,
      storage_temp: parsed.storage_temp || 'комнатная', shelf_life_days: parsed.shelf_life_days || 30,
      category: parsed.category || 'общее', production_date: parsed.production_date || undefined,
      expiry_date: parsed.expiry_date || undefined,
    };
  };

  const saveEditedProduct = async () => {
    const name = editName.trim();
    if (!name) { setToastMsg('Введите название'); setShowToast(true); return; }
    try {
      await addPurchasedProduct({
        name,
        quantity: parseFloat(editQty) || 1,
        unit: editUnit,
        purchase_date: new Date().toISOString().split('T')[0],
        cost: 0,
        shelf_life_days: parseInt(editShelfLife) || 30,
        storage_temp: editStorage,
        category: editCategory,
      });
      const label = editStorage === 'холодильник' ? 'Холодильник' : editStorage === 'морозилка' ? 'Морозилка' : 'Шкаф';
      setToastMsg(`"${name}" добавлен в ${label}!`);
      setShowToast(true);
      resetState();
    } catch (e: any) { setToastMsg(`Ошибка: ${e.message}`); setShowToast(true); }
  };

  const resetState = () => { setStep('idle'); setOcrText(''); setProgress(''); };

  const storageToLabel = (s: string) => s === 'холодильник' ? 'Холодильник' : s === 'морозилка' ? 'Морозилка' : 'Шкаф';

  return (
    <IonPage>
      <IonHeader><IonToolbar><IonButtons slot="start"><IonBackButton /></IonButtons><IonTitle>Сканер этикетки</IonTitle></IonToolbar></IonHeader>
      <IonContent className="ion-padding">

        {step === 'idle' && (
          <IonCard style={{ marginTop: 30 }}>
            <IonCardHeader className="ion-text-center"><IonCardTitle>Сканировать этикетку</IonCardTitle></IonCardHeader>
            <IonCardContent className="ion-text-center">
              <p style={{ marginBottom: 24, color: '#666' }}>
                Сфотографируйте этикетку продукта.<br />
                {!workerReady ? 'Загрузка модуля распознавания...' : 'Текст распознается на телефоне, ИИ определит данные.'}
              </p>
              {!workerReady && <IonSpinner name="dots" style={{ marginBottom: 16 }} />}
              <IonButton expand="block" size="large" onClick={captureAndOCR} disabled={!workerReady} style={{ marginBottom: 16 }}>
                <IonIcon icon={camera} slot="start" /> Сфотографировать
              </IonButton>
              <IonButton expand="block" fill="outline" onClick={() => setStep('manual')}>
                <IonIcon icon={add} slot="start" /> Ввести вручную
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}

        {(step === 'capturing' || step === 'ocr' || step === 'ai') && (
          <IonCard><IonCardContent className="ion-text-center" style={{ padding: '40px 20px' }}>
            <IonSpinner name="crescent" style={{ width: 64, height: 64 }} />
            <IonText><h3>{step === 'capturing' ? 'Камера...' : step === 'ocr' ? 'Распознавание...' : 'Анализ ИИ...'}</h3></IonText>
            <IonText color="medium"><p>{progress || 'Подождите...'}</p></IonText>
            <IonButton expand="block" fill="outline" color="danger" onClick={resetState} style={{ marginTop: 16 }}>
              <IonIcon icon={closeCircle} slot="start" /> Отмена
            </IonButton>
          </IonCardContent></IonCard>
        )}

        {step === 'editing' && (
          <>
            <IonCard color="warning">
              <IonCardHeader><IonCardTitle><IonIcon icon={createOutline} /> Проверьте данные</IonCardTitle></IonCardHeader>
              <IonCardContent>
                <p style={{ marginBottom: 12, color: '#666', fontSize: '0.9em' }}>ИИ определил товар. Исправьте если нужно.</p>
                <IonInput label="Название" labelPlacement="stacked" value={editName}
                  onIonChange={e => setEditName(e.detail.value || '')} style={{ marginBottom: 12 }} />
                <IonInput label="Вес/объём" labelPlacement="stacked" value={editWeight}
                  onIonChange={e => setEditWeight(e.detail.value || '')} placeholder="500г, 1л" style={{ marginBottom: 12 }} />
                <IonInput label="Штрихкод" labelPlacement="stacked" value={editBarcode}
                  onIonChange={e => setEditBarcode(e.detail.value || '')} placeholder="4606222113595" style={{ marginBottom: 12 }} />
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <div style={{ flex: 1 }}><IonInput label="Кол-во" labelPlacement="stacked" type="number" value={editQty} onIonChange={e => setEditQty(e.detail.value || '1')} /></div>
                  <div style={{ flex: 1 }}>
                    <IonSelect label="Ед." labelPlacement="stacked" value={editUnit} onIonChange={e => setEditUnit(e.detail.value)}>
                      <IonSelectOption value="шт">шт</IonSelectOption><IonSelectOption value="кг">кг</IonSelectOption>
                      <IonSelectOption value="г">г</IonSelectOption><IonSelectOption value="л">л</IonSelectOption>
                      <IonSelectOption value="мл">мл</IonSelectOption><IonSelectOption value="уп">уп</IonSelectOption>
                    </IonSelect>
                  </div>
                </div>
                <IonSelect label="Хранение" labelPlacement="stacked" value={editStorage} onIonChange={e => setEditStorage(e.detail.value)} style={{ marginBottom: 12 }}>
                  <IonSelectOption value="холодильник">Холодильник</IonSelectOption>
                  <IonSelectOption value="морозилка">Морозилка</IonSelectOption>
                  <IonSelectOption value="комнатная">Шкаф</IonSelectOption>
                </IonSelect>
                <IonInput label="Срок годности (дней)" labelPlacement="stacked" type="number" value={editShelfLife}
                  onIonChange={e => setEditShelfLife(e.detail.value || '30')} style={{ marginBottom: 12 }} />
                <IonInput label="Категория" labelPlacement="stacked" value={editCategory}
                  onIonChange={e => setEditCategory(e.detail.value || '')} style={{ marginBottom: 12 }} />
                <IonInput label="Годен до" labelPlacement="stacked" value={editExpiry}
                  onIonChange={e => setEditExpiry(e.detail.value || '')} placeholder="2026-02-15" />
              </IonCardContent>
            </IonCard>
            {ocrText && (
              <IonCard style={{ marginTop: 8 }}>
                <IonCardHeader><IonCardTitle style={{ fontSize: '0.9em' }}>Распознанный текст</IonCardTitle></IonCardHeader>
                <IonCardContent><IonText color="medium"><p style={{ fontSize: '0.8em', whiteSpace: 'pre-wrap', maxHeight: 120, overflowY: 'auto' }}>{ocrText}</p></IonText></IonCardContent>
              </IonCard>
            )}
            <IonButton expand="block" size="large" onClick={saveEditedProduct} style={{ marginTop: 16 }}>
              <IonIcon icon={saveOutline} slot="start" /> Сохранить в {storageToLabel(editStorage)}
            </IonButton>
            <IonButton expand="block" fill="outline" onClick={resetState} style={{ marginTop: 8 }}>Отмена</IonButton>
          </>
        )}

        {step === 'error' && (
          <IonCard color="danger">
            <IonCardHeader><IonCardTitle><IonIcon icon={closeCircle} /> Ошибка</IonCardTitle></IonCardHeader>
            <IonCardContent className="ion-text-center">
              <p>{toastMsg}</p>
              {ocrText && <div style={{ marginTop: 12, textAlign: 'left' }}><IonText color="medium"><p style={{ fontWeight: 'bold' }}>Текст:</p></IonText><p style={{ fontSize: '0.8em', whiteSpace: 'pre-wrap', maxHeight: 150, overflowY: 'auto', background: '#f5f5f5', padding: 8, borderRadius: 4 }}>{ocrText}</p></div>}
              <IonButton expand="block" onClick={resetState} style={{ marginTop: 12 }}>Назад</IonButton>
              <IonButton expand="block" fill="outline" onClick={() => setStep('manual')} style={{ marginTop: 8 }}>Ввести вручную</IonButton>
            </IonCardContent>
          </IonCard>
        )}

        {step === 'manual' && (
          <IonCard style={{ marginTop: 20 }}>
            <IonCardHeader><IonCardTitle>Ручной ввод</IonCardTitle></IonCardHeader>
            <IonCardContent>
              <IonInput id="manName" label="Название" labelPlacement="stacked" placeholder="Майонез, молоко..." style={{ marginBottom: 12 }} />
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <div style={{ flex: 1 }}><IonInput id="manQty" label="Кол-во" labelPlacement="stacked" type="number" value="1" /></div>
                <div style={{ flex: 1 }}>
                  <IonSelect id="manUnit" label="Ед." labelPlacement="stacked" value="шт">
                    <IonSelectOption value="шт">шт</IonSelectOption><IonSelectOption value="кг">кг</IonSelectOption>
                    <IonSelectOption value="г">г</IonSelectOption><IonSelectOption value="л">л</IonSelectOption>
                    <IonSelectOption value="мл">мл</IonSelectOption><IonSelectOption value="уп">уп</IonSelectOption>
                  </IonSelect>
                </div>
              </div>
              <IonSelect id="manStorage" label="Хранение" labelPlacement="stacked" value="комнатная" style={{ marginBottom: 16 }}>
                <IonSelectOption value="комнатная">Шкаф</IonSelectOption>
                <IonSelectOption value="холодильник">Холодильник</IonSelectOption>
                <IonSelectOption value="морозилка">Морозилка</IonSelectOption>
              </IonSelect>
              <IonButton expand="block" onClick={async () => {
                const n = (document.getElementById('manName') as HTMLInputElement)?.value?.trim();
                if (!n) { setToastMsg('Введите название'); setShowToast(true); return; }
                const q = parseFloat((document.getElementById('manQty') as HTMLInputElement)?.value || '1');
                const u = (document.getElementById('manUnit') as HTMLSelectElement)?.value || 'шт';
                const s = (document.getElementById('manStorage') as HTMLSelectElement)?.value || 'комнатная';
                await addPurchasedProduct({
                  name: n, quantity: q, unit: u, purchase_date: new Date().toISOString().split('T')[0], cost: 0,
                  shelf_life_days: s === 'холодильник' ? 7 : s === 'морозилка' ? 180 : 365,
                  storage_temp: s, category: s === 'комнатная' ? 'бакалея' : s === 'морозилка' ? 'мясо' : 'молочные',
                });
                setToastMsg(`"${n}" добавлен!`); setShowToast(true); resetState();
              }}>Добавить</IonButton>
              <IonButton expand="block" fill="outline" onClick={resetState} style={{ marginTop: 8 }}>Назад</IonButton>
            </IonCardContent>
          </IonCard>
        )}

        <IonToast isOpen={showToast} message={toastMsg} duration={2500} onDidDismiss={() => setShowToast(false)} />
      </IonContent>
    </IonPage>
  );
};

export default LabelScanner;