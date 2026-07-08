import React, { useState, useEffect, useRef } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonButton, IonIcon, IonToast, IonText, IonGrid, IonRow, IonCol, IonInput, IonSpinner, IonList, IonItem, IonLabel, IonModal, IonChip } from '@ionic/react';
import { camera, documentText, add, checkmarkCircle, mail, mailUnread, close, trash } from 'ionicons/icons';
import { addPurchasedProduct, getCanonicalProductName } from '../services/database';
import { createWorker } from 'tesseract.js';
import { parseReceiptWithAI } from '../services/aiService';

// Russian receipt garbage words
const RECEIPT_GARBAGE = [
  'итог', 'сумма', 'сдача', 'кассир', 'чек', 'дата', 'время', 'итого', 
  'наличные', 'безналичные', 'карта', 'подпись', 'спасибо', 'магазин', 
  'адрес', 'телефон', 'инн', 'фискальный', 'номер', 'кассовый', 'смена',
  'ооо', 'ooo', 'организация', 'приход', 'расход', 'ндс', 'ндс18', 'ндс20',
  'ндс10', 'ндс 18', 'ндс 20', 'ндс 10', 'без ндс', 'ставка ндс',
  'признак', 'предмета', 'предмет', 'расчета', 'агент', 'комиссионер',
  'адрес расчета', 'место расчета', 'место', 'сайт', 'www', 'http', 'https',
  'ответить', 'преслать', 'важное', 'написать', 'отправить', 'получить',
  'скидка', 'скидка на', 'бонус', 'кэшбэк', 'к оплате', 'электронный',
  'документ', 'кассиром', 'время операции', 'операция', 'фиск', 'фискальный',
  'заводской', 'смены', 'чека', 'документа', 'номер чека', 'email', 'e-mail',
  'телефон', 'факс', 'расчетный', 'счет', 'корреспондент', 'банк', 'бик',
  'казначейство', 'уфк', 'ифнс', 'фнс', 'р/с', 'к/с', 'л/с',
  'страна', 'происхождения', 'таможня', 'декларация', 'сертификат',
  'годен', 'до', 'изготовитель', 'производитель', 'упаковщик',
  'экспорт', 'импорт', 'вес', 'нетто', 'брутто', 'фасовка',
  'в том числе', 'штрихкод', 'код товара', 'артикул',
  'всего', 'позиций', 'количество', 'очередь', 'платежа',
  'ставка', 'система', 'налогообложения', 'осн', 'усн', 'енвд',
  'пароль', 'логин', 'авторизация', 'подтверждение',
  'акция', 'скидка', 'спецпредложение', 'купон',
  'оплачено', 'выдано', 'получено', 'состав', 'оплата',
  'предоплата', 'постоплата', 'кредит', 'рассрочка',
  'гарантия', 'возврат', 'обмен', 'претензия',
  'покупатель', 'продавец', 'исполнитель', 'заказчик',
  'договор', 'оферта', 'счет-фактура', 'накладная',
  'подпись', 'расшифровка', 'должность', 'фамилия',
  'перевод', 'конвертация', 'валюта', 'курс', 'доллар', 'евро',
  'печать', 'штамп', 'угловой', 'герб', 'логотип',
  'реквизит', 'доверенность', 'сертификат', 'лицензия',
  'регистрационный', 'свидетельство', 'огрн', 'огрнип', 'кпп',
  'водитель', 'удостоверение', 'паспорт', 'серия', 'номер',
  'заказ', 'наряд', 'талон', 'абонемент', 'пропуск',
  'благодарим', 'покупку', 'выгодных', 'ждем', 'снова',
  'пожалуйста', 'сохраняйте', 'сохранить', 'чека',
  'телефон', 'горячей', 'линии', 'поддержка',
  'техподдержка', 'техническая', 'поддержка',
  'частное', 'лицо', 'индивидуальный', 'предприниматель',
  'сегодня', 'завтра', 'вчера', 'число', 'месяц', 'год',
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
  'понедельник', 'вторник', 'среда', 'четверг', 'пятница',
  'суббота', 'воскресенье', 'выходной', 'праздник',
  'изменение', 'дополнение', 'аннулирование', 'отмена',
  'уточнение', 'исправление', 'корректировка',
  'пересчет', 'переоценка', 'инвентаризация',
  'списание', 'оприходование', 'оприходован',
  'час', 'минута', 'секунда', 'день', 'неделя',
];

interface MailBox {
  id: number;
  email: string;
  imap_server: string;
  port: number;
  tls: boolean;
  user: string;
  password: string;
}

const STORAGE_KEY = 'mealpl_mailboxes';
const API_BASE = 'https://pishikod.ru:4430/mealpl/PHP';

function loadMailBoxes(): MailBox[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch { return []; }
}

function saveMailBoxes(boxes: MailBox[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(boxes));
}

const Receipts: React.FC = () => {
  const [showToast, setShowToast] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const wasAutoParsed = useRef(false);
  const [loading, setLoading] = useState(false);
  const [parsedItems, setParsedItems] = useState<{ name: string; quantity: number; unit: string; cost: number }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showMailModal, setShowMailModal] = useState(false);
  const [mailBoxes, setMailBoxes] = useState<MailBox[]>(loadMailBoxes);
  const [editingMail, setEditingMail] = useState<Partial<MailBox> | null>(null);

  const handleCamera = () => {
    if (fileInputRef.current) {
      fileInputRef.current.accept = 'image/*';
      fileInputRef.current.capture = 'environment';
      fileInputRef.current.click();
    }
  };

  const handleFile = () => {
    if (fileInputRef.current) {
      fileInputRef.current.accept = 'image/*,application/pdf,text/*';
      fileInputRef.current.removeAttribute('capture');
      fileInputRef.current.click();
    }
  };

  const processWithOCRAndAI = async (file: File) => {
    setLoading(true);
    setParsedItems([]);
    wasAutoParsed.current = false;

    try {
      // Step 1: OCR
      setToastMsg('📷 Распознаю текст...');
      setShowToast(true);

      const worker = await createWorker('rus');
      const { data } = await worker.recognize(file);
      const text = data.text;
      await worker.terminate();

      setToastMsg('🤖 Анализирую через ИИ...');
      setShowToast(true);

      // Step 2: AI parse (skip built-in parser)
      const items = await parseReceiptWithAI(text);
      if (items.length > 0) {
        setParsedItems(items);
        setToastMsg(`✅ ИИ распознал ${items.length} товаров!`);
      } else {
        setToastMsg('❌ ИИ не смог распознать товары. Попробуйте другой чек.');
      }
    } catch (err) {
      console.error('Receipt error:', err);
      setToastMsg('Ошибка обработки. Попробуйте ещё раз.');
    }

    setShowToast(true);
    setLoading(false);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    const isImage = file.type.startsWith('image/');
    
    if (isImage) {
      await processWithOCRAndAI(file);
    } else {
      // Text file - parse directly with AI
      setLoading(true);
      setParsedItems([]);
      wasAutoParsed.current = false;
      try {
        const text = await file.text();
        setToastMsg('🤖 Анализирую текст через ИИ...');
        setShowToast(true);
        const items = await parseReceiptWithAI(text);
        if (items.length > 0) {
          setParsedItems(items);
          setToastMsg(`✅ ИИ распознал ${items.length} товаров!`);
        } else {
          setToastMsg('❌ ИИ не смог распознать товары.');
        }
      } catch (err) {
        setToastMsg('Ошибка при чтении файла.');
      }
      setShowToast(true);
      setLoading(false);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddAllItems = async () => {
    setLoading(true);
    let added = 0;
    for (const item of parsedItems) {
      try {
        await addPurchasedProduct({
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          purchase_date: new Date().toISOString().split('T')[0],
          cost: item.cost,
          shelf_life_days: 7,
          storage_temp: 'комнатная',
          category: 'общее'
        });
        added++;
      } catch(e) {}
    }
    setLoading(false);
    setToastMsg(`✅ Добавлено ${added} товаров`);
    setShowToast(true);
    setParsedItems([]);
  };

  const handleSaveMailBox = () => {
    if (!editingMail || !editingMail.email || !editingMail.imap_server || !editingMail.password) {
      setToastMsg('Заполните email, сервер, пароль');
      setShowToast(true);
      return;
    }
    const boxes = [...mailBoxes];
    if (editingMail.id) {
      const idx = boxes.findIndex(b => b.id === editingMail.id);
      if (idx >= 0) boxes[idx] = editingMail as MailBox;
    } else {
      editingMail.id = Date.now();
      boxes.push(editingMail as MailBox);
    }
    setMailBoxes(boxes);
    saveMailBoxes(boxes);
    setEditingMail(null);
    setToastMsg('📧 Почтовый ящик сохранён');
    setShowToast(true);
    setShowMailModal(false);
  };

  const handleDeleteMailBox = (id: number) => {
    const boxes = mailBoxes.filter(b => b.id !== id);
    setMailBoxes(boxes);
    saveMailBoxes(boxes);
    setToastMsg('🗑️ Ящик удалён');
    setShowToast(true);
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>Добавить чеки</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <input 
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={handleFileSelected}
          accept="image/*,application/pdf,text/*"
        />

        <IonCard>
          <IonCardHeader className="ion-text-center">
            <IonCardTitle>📄 Добавить чек</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonGrid>
              <IonRow>
                <IonCol size="12">
                  <IonButton expand="block" onClick={handleCamera} disabled={loading}>
                    <IonIcon icon={camera} slot="start" />
                    📸 Сфотографировать чек
                  </IonButton>
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="12">
                  <IonButton expand="block" color="tertiary" onClick={handleFile} disabled={loading}>
                    <IonIcon icon={documentText} slot="start" />
                    📁 Загрузить чек (PDF, фото, TXT)
                  </IonButton>
                </IonCol>
              </IonRow>
              {loading && (
                <IonRow>
                  <IonCol size="12" className="ion-text-center">
                    <IonSpinner />
                    <p>Распознавание через ИИ...</p>
                  </IonCol>
                </IonRow>
              )}
            </IonGrid>
          </IonCardContent>
        </IonCard>

        <IonCard color="secondary">
          <IonCardHeader>
            <IonCardTitle>📧 Привязать почтовые ящики</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonText>
              <p style={{ marginBottom: '10px' }}>
                Чеки из писем будут автоматически обрабатываться сервером
              </p>
            </IonText>
            {mailBoxes.length > 0 && (
              <IonList>
                {mailBoxes.map(box => (
                  <IonItem key={box.id}>
                    <IonIcon icon={mail} slot="start" color="primary" />
                    <IonLabel>
                      <h2>{box.email}</h2>
                      <p>{box.imap_server}:{box.port} {box.tls ? 'TLS' : 'нет TLS'}</p>
                    </IonLabel>
                    <IonButton fill="clear" color="danger" onClick={() => handleDeleteMailBox(box.id)}>
                      <IonIcon icon={trash} />
                    </IonButton>
                  </IonItem>
                ))}
              </IonList>
            )}
            <IonButton expand="block" fill="outline" onClick={() => { setEditingMail({ tls: true, port: 993 }); setShowMailModal(true); }}>
              <IonIcon icon={mailUnread} slot="start" />
              {mailBoxes.length > 0 ? 'Добавить ещё ящик' : 'Добавить почтовый ящик'}
            </IonButton>
          </IonCardContent>
        </IonCard>

        {parsedItems.length > 0 && (
          <IonCard color="success">
            <IonCardHeader>
              <IonCardTitle>✅ Распознанные товары ({parsedItems.length})</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <IonList>
                {parsedItems.map((item, i) => (
                  <IonItem key={i}>
                    <IonIcon icon={checkmarkCircle} color="success" slot="start" />
                    <IonLabel>
                      <h2>{item.name}</h2>
                      <p>{item.quantity} {item.unit} — {item.cost} руб</p>
                    </IonLabel>
                  </IonItem>
                ))}
              </IonList>
              <IonButton expand="block" onClick={handleAddAllItems} disabled={loading} style={{ marginTop: '10px' }}>
                <IonIcon icon={add} /> Добавить все в базу
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}

        <IonToast isOpen={showToast} message={toastMsg} duration={4000} onDidDismiss={() => setShowToast(false)} />

        {/* Mail box edit modal */}
        <IonModal isOpen={showMailModal} onDidDismiss={() => { setShowMailModal(false); setEditingMail(null); }}>
          <IonHeader>
            <IonToolbar>
              <IonButtons slot="start">
                <IonButton onClick={() => { setShowMailModal(false); setEditingMail(null); }}>
                  <IonIcon icon={close} />
                </IonButton>
              </IonButtons>
              <IonTitle>Почтовый ящик IMAP</IonTitle>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonInput 
              label="Email" labelPlacement="stacked"
              value={editingMail?.email || ''}
              onIonChange={e => setEditingMail(prev => ({ ...prev!, email: e.detail.value || '' }))}
              placeholder="cheki@example.com"
            />
            <IonInput 
              label="IMAP сервер" labelPlacement="stacked"
              value={editingMail?.imap_server || ''}
              onIonChange={e => setEditingMail(prev => ({ ...prev!, imap_server: e.detail.value || '' }))}
              placeholder="imap.example.com"
            />
            <IonInput 
              label="Пользователь (обычно email)" labelPlacement="stacked"
              value={editingMail?.user || ''}
              onIonChange={e => setEditingMail(prev => ({ ...prev!, user: e.detail.value || '' }))}
              placeholder="cheki@example.com"
            />
            <IonInput 
              label="Пароль" labelPlacement="stacked" type="password"
              value={editingMail?.password || ''}
              onIonChange={e => setEditingMail(prev => ({ ...prev!, password: e.detail.value || '' }))}
              placeholder="пароль от почты"
            />
            <IonInput 
              label="Порт" labelPlacement="stacked" type="number"
              value={editingMail?.port?.toString() || '993'}
              onIonChange={e => setEditingMail(prev => ({ ...prev!, port: parseInt(e.detail.value || '993') }))}
            />
            <div style={{ margin: '10px 0' }}>
              <IonChip 
                color={editingMail?.tls ? 'primary' : 'medium'}
                onClick={() => setEditingMail(prev => ({ ...prev!, tls: !prev?.tls }))}
              >
                {editingMail?.tls ? '🔒 TLS включён' : '🔓 TLS выключен'}
              </IonChip>
            </div>
            <IonButton expand="block" onClick={handleSaveMailBox}>
              <IonIcon icon={checkmarkCircle} slot="start" />
              Сохранить ящик
            </IonButton>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};

export default Receipts;