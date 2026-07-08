import React, { useState, useEffect, useCallback } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonList, IonItem, IonLabel, IonInput, IonButton, IonSelect, IonSelectOption, IonToast, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonIcon, IonButtons, IonBackButton, IonGrid, IonRow, IonCol, IonSearchbar, IonChip, IonText } from '@ionic/react';
import { addPurchasedProduct, getPurchasedProducts, updatePurchasedProduct, deletePurchasedProduct, Product, suggestProductNames, suggestUnitsForProduct, getCanonicalProductName, syncFromRemote } from '../services/database';
import { trash, createOutline, checkmark, close, sync } from 'ionicons/icons';

const Purchases: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('шт');
  const [cost, setCost] = useState('0');
  const [shelfLife, setShelfLife] = useState('7');
  const [storageTemp, setStorageTemp] = useState('комнатная');
  const [category, setCategory] = useState('общее');
  const [showToast, setShowToast] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState('');
  const [syncing, setSyncing] = useState(false);
  // Счётчик для принудительного ререндера кнопки после закрытия клавиатуры
  const [keyboardResetKey, setKeyboardResetKey] = useState(0);



  useEffect(() => { loadProducts(); }, []);
  // Слушаем событие скрытия клавиатуры для обновления кнопки
  useEffect(() => {
    const handler = () => setKeyboardResetKey(k => k + 1);
    window.addEventListener('keyboarddidhide', handler);
    return () => window.removeEventListener('keyboarddidhide', handler);
  }, []);



  const loadProducts = async () => {
    const data = await getPurchasedProducts();
    setProducts(data);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    // Auto-suggest products
    const suggs = suggestProductNames(val);
    setSuggestions(suggs);
    
    // Auto-correct product name
    const canonical = getCanonicalProductName(val);
    if (canonical) {
      setSuggestions([canonical.name]);
      setUnit(canonical.unit);
      setStorageTemp(canonical.storage);
      setShelfLife(canonical.shelfLife.toString());
      setCategory(canonical.category);
    }
  };

  const handleSelectSuggestion = (suggestion: string) => {
    setName(suggestion);
    setSuggestions([]);
    // Auto-set unit based on selected product
    const units = suggestUnitsForProduct(suggestion);
    if (units.length > 0) setUnit(units[0]);
    const canonical = getCanonicalProductName(suggestion);
    if (canonical) {
      setStorageTemp(canonical.storage);
      setShelfLife(canonical.shelfLife.toString());
      setCategory(canonical.category);
      setUnit(canonical.unit);
    }
  };

  const handleAdd = async () => {
    if (!name.trim()) {
      setToastMsg('Введите название продукта');
      setShowToast(true);
      return;
    }
    
    // Auto-correct name if possible
    let finalName = name.trim();
    const canonical = getCanonicalProductName(finalName);
    if (canonical) {
      finalName = canonical.name;
      if (!unit || unit === 'шт') setUnit(canonical.unit);
    }
    
    await addPurchasedProduct({
      name: finalName,
      quantity: parseFloat(quantity) || 1,
      unit,
      purchase_date: new Date().toISOString().split('T')[0],
      cost: parseFloat(cost) || 0,
      shelf_life_days: parseInt(shelfLife) || 7,
      storage_temp: storageTemp,
      category
    });
    setToastMsg(`"${finalName}" добавлен!`);
    setShowToast(true);
    setName(''); setQuantity('1'); setCost('0'); setUnit('шт'); setSuggestions([]);
    loadProducts();
  };

  const handleEdit = (product: Product) => {
    setEditingId(product.id);
    setEditQty(product.quantity.toString());
  };

  const handleSaveEdit = async (id: string) => {
    await updatePurchasedProduct(id, { quantity: parseFloat(editQty) || 0 });
    setEditingId(null);
    loadProducts();
  };

  const handleDelete = async (id: string) => {
    // Immediately remove from local state for instant UI feedback
    setProducts(prev => prev.filter(p => p.id !== id));
    // Then delete from server in background
    deletePurchasedProduct(id).catch(() => {});
  };

  const handleSync = async () => {
    setSyncing(true);
    setToastMsg('Синхронизация с сервером...');
    setShowToast(true);
    try {
      await syncFromRemote();
      await loadProducts();
      setToastMsg('Синхронизация завершена!');
    } catch (e) {
      setToastMsg('Ошибка синхронизации');
    }
    setShowToast(true);
    setSyncing(false);
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>Добавить покупки</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonButton expand="block" onClick={handleSync} color="light" style={{ marginBottom: '10px' }} disabled={syncing}>
          <IonIcon icon={sync} slot="start" />
          {syncing ? 'Синхронизация...' : 'Синхронизировать с сервером'}
        </IonButton>

        <IonCard>
          <IonCardHeader><IonCardTitle>Новая покупка</IonCardTitle></IonCardHeader>
          <IonCardContent>
            <IonGrid>
              <IonRow>
                <IonCol size="12">
                  <IonInput label="Название продукта" labelPlacement="stacked" value={name} onIonChange={e => handleNameChange(e.detail.value || '')} placeholder="Например: Молоко" />
                  {suggestions.length > 0 && (
                    <div style={{ marginTop: '5px' }}>
                      {suggestions.map((s, i) => (
                        <IonChip key={i} onClick={() => handleSelectSuggestion(s)} color="primary">
                          <IonLabel>{s}</IonLabel>
                        </IonChip>
                      ))}
                    </div>
                  )}
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="6">
                  <IonInput label="Количество" labelPlacement="stacked" type="number" value={quantity} onIonChange={e => setQuantity(e.detail.value || '1')} />
                </IonCol>
                <IonCol size="6">
                  <IonSelect label="Ед. изм." labelPlacement="stacked" value={unit} onIonChange={e => setUnit(e.detail.value)}>
                    {suggestUnitsForProduct(name).map(u => <IonSelectOption key={u} value={u}>{u}</IonSelectOption>)}
                  </IonSelect>
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="6">
                  <IonInput label="Стоимость (руб)" labelPlacement="stacked" type="number" value={cost} onIonChange={e => setCost(e.detail.value || '0')} />
                </IonCol>
                <IonCol size="6">
                  <IonInput label="Срок хранения (дней)" labelPlacement="stacked" type="number" value={shelfLife} onIonChange={e => setShelfLife(e.detail.value || '7')} />
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="6">
                  <IonSelect label="Темп. хранения" labelPlacement="stacked" value={storageTemp} onIonChange={e => setStorageTemp(e.detail.value)}>
                    <IonSelectOption value="комнатная">Комнатная</IonSelectOption>
                    <IonSelectOption value="холодильник">Холодильник</IonSelectOption>
                    <IonSelectOption value="морозилка">Морозилка</IonSelectOption>
                  </IonSelect>
                </IonCol>
                <IonCol size="6">
                  <IonSelect label="Категория" labelPlacement="stacked" value={category} onIonChange={e => setCategory(e.detail.value)}>
                    <IonSelectOption value="общее">Общее</IonSelectOption>
                    <IonSelectOption value="молочные">Молочные</IonSelectOption>
                    <IonSelectOption value="мясо">Мясо</IonSelectOption>
                    <IonSelectOption value="овощи">Овощи</IonSelectOption>
                    <IonSelectOption value="фрукты">Фрукты</IonSelectOption>
                    <IonSelectOption value="бакалея">Бакалея</IonSelectOption>
                    <IonSelectOption value="напитки">Напитки</IonSelectOption>
                  </IonSelect>
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="12">
                  <IonButton key={keyboardResetKey} expand="block" onClick={handleAdd}>Добавить продукт</IonButton>
                </IonCol>
              </IonRow>
            </IonGrid>
          </IonCardContent>
        </IonCard>

        <IonCard>
          <IonCardHeader><IonCardTitle>История покупок</IonCardTitle></IonCardHeader>
          <IonCardContent>
            {products.length === 0 ? (
              <p>Нет записей о покупках</p>
            ) : (
              <IonList>
                {products.map(p => (
                  <IonItem key={p.id}>
                    <IonLabel>
                      <h2>{p.name}</h2>
                      {editingId === p.id ? (
                        <IonInput type="number" value={editQty} onIonChange={e => setEditQty(e.detail.value || '0')} style={{ display: 'inline-block', width: '80px' }} />
                      ) : (
                        <p>{p.quantity} {p.unit} | {p.cost} руб | {p.purchase_date}</p>
                      )}
                    </IonLabel>
                    {editingId === p.id ? (
                      <>
                        <IonButton fill="clear" color="success" onClick={() => handleSaveEdit(p.id)}>
                          <IonIcon icon={checkmark} />
                        </IonButton>
                        <IonButton fill="clear" onClick={() => setEditingId(null)}>
                          <IonIcon icon={close} />
                        </IonButton>
                      </>
                    ) : (
                      <>
                        <IonButton fill="clear" color="primary" onClick={() => handleEdit(p)}>
                          <IonIcon icon={createOutline} />
                        </IonButton>
                        <IonButton fill="clear" color="danger" onClick={() => handleDelete(p.id)}>
                          <IonIcon icon={trash} />
                        </IonButton>
                      </>
                    )}
                  </IonItem>
                ))}
              </IonList>
            )}
          </IonCardContent>
        </IonCard>

        <IonToast isOpen={showToast} message={toastMsg} duration={2000} onDidDismiss={() => setShowToast(false)} />
      </IonContent>
    </IonPage>
  );
};

export default Purchases;