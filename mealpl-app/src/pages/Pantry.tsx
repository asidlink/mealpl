import React, { useState, useEffect, useRef } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonList, IonItem, IonLabel, IonButton, IonIcon, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonBadge, IonSearchbar, IonInput, IonSelect, IonSelectOption, IonGrid, IonRow, IonCol, IonTextarea } from '@ionic/react';
import { getRoomInventory, updateInventoryItem, deleteInventoryItem, addPurchasedProduct, Product } from '../services/database';
import { createOutline, trash, checkmark, close, add, archive } from 'ionicons/icons';

const Pantry: React.FC = () => {
  const [items, setItems] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editCost, setEditCost] = useState('0');
  const [editShelfLife, setEditShelfLife] = useState('365');
  const [editStorage, setEditStorage] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editName, setEditName] = useState('');
  const [editPurchaseDate, setEditPurchaseDate] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState('');
  const addNameRef = useRef('');
  const [addQty, setAddQty] = useState('1');
  const [addUnit, setAddUnit] = useState('шт');
  const [addCost, setAddCost] = useState('0');
  const [keyboardResetKey, setKeyboardResetKey] = useState(0);

  useEffect(() => { loadItems(); }, []);

  useEffect(() => {
    const handler = () => setKeyboardResetKey(k => k + 1);
    window.addEventListener('keyboarddidhide', handler);
    return () => window.removeEventListener('keyboarddidhide', handler);
  }, []);

  const loadItems = async () => {
    const data = await getRoomInventory();
    setItems(data);
  };

  const filtered = items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()));

  const getExpiryStatus = (item: Product): { color: string; text: string } => {
    const purchaseDate = new Date(item.purchase_date);
    const expiryDate = new Date(purchaseDate);
    expiryDate.setDate(expiryDate.getDate() + item.shelf_life_days);
    const daysLeft = Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (daysLeft < 0) return { color: 'danger', text: `Просрочен на ${Math.abs(daysLeft)} дн.` };
    if (daysLeft === 0) return { color: 'warning', text: 'Истекает сегодня' };
    if (daysLeft <= 3) return { color: 'warning', text: `Осталось ${daysLeft} дн.` };
    return { color: 'success', text: `${item.shelf_life_days} дн.` };
  };

  const handleEdit = (item: Product) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditQty(item.quantity.toString());
    setEditUnit(item.unit);
    setEditCost(item.cost.toString());
    setEditShelfLife(item.shelf_life_days.toString());
    setEditStorage(item.storage_temp);
    setEditCategory(item.category);
    setEditPurchaseDate(item.purchase_date || '');
  };

  const handleSaveEdit = async (id: string) => {
    const qty = parseFloat(editQty);
    const cost = parseFloat(editCost);
    const shelfLife = parseInt(editShelfLife);
    const updates = {
      name: editName.trim(),
      quantity: isNaN(qty) ? 0 : qty,
      unit: editUnit,
      cost: isNaN(cost) ? 0 : cost,
      shelf_life_days: isNaN(shelfLife) ? 365 : shelfLife,
      storage_temp: editStorage,
      category: editCategory,
      purchase_date: editPurchaseDate,
    };
    // Optimistic UI update
    setItems(prev => prev.map(i => i.id === id ? { ...i, ...updates } : i));
    // Save to server with correct storage table
    await updateInventoryItem(id, updates, editStorage);
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
    deleteInventoryItem(id).catch(() => {});
  };

  const handleAddToPantry = async () => {
    const name = addNameRef.current.trim();
    if (!name) return;
    await addPurchasedProduct({
      name,
      quantity: parseFloat(addQty) || 1,
      unit: addUnit,
      purchase_date: new Date().toISOString().split('T')[0],
      cost: parseFloat(addCost) || 0,
      shelf_life_days: 365,
      storage_temp: 'комнатная',
      category: 'бакалея'
    });
    setAddName('');
    setAddQty('1');
    setAddCost('0');
    setShowAdd(false);
    loadItems();
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>В шкафу</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonSearchbar value={search} onIonChange={e => setSearch(e.detail.value || '')} placeholder="Поиск в шкафу..." />
        
        <IonButton expand="block" onClick={() => setShowAdd(!showAdd)} color="secondary" style={{ marginBottom: '10px' }}>
          <IonIcon icon={add} /> {showAdd ? 'Отменить' : 'Добавить в шкаф'}
        </IonButton>

        {showAdd && (
          <IonCard>
            <IonCardHeader><IonCardTitle>Добавить в шкаф</IonCardTitle></IonCardHeader>
            <IonCardContent>
              <IonGrid>
                <IonRow>
                  <IonCol size="12">
                    <IonInput label="Название" labelPlacement="stacked" value={addName} onIonChange={e => { const val = e.detail.value || ''; setAddName(val); addNameRef.current = val; }} placeholder="Крупы, макароны, чай..." />
                  </IonCol>
                </IonRow>
                <IonRow>
                  <IonCol size="6">
                    <IonInput label="Количество" labelPlacement="stacked" type="number" value={addQty} onIonChange={e => setAddQty(e.detail.value || '1')} />
                  </IonCol>
                  <IonCol size="6">
                    <IonSelect label="Ед. изм." labelPlacement="stacked" value={addUnit} onIonChange={e => setAddUnit(e.detail.value)}>
                      <IonSelectOption value="шт">шт</IonSelectOption>
                      <IonSelectOption value="г">г</IonSelectOption>
                      <IonSelectOption value="кг">кг</IonSelectOption>
                      <IonSelectOption value="л">л</IonSelectOption>
                      <IonSelectOption value="мл">мл</IonSelectOption>
                      <IonSelectOption value="уп">уп</IonSelectOption>
                    </IonSelect>
                  </IonCol>
                </IonRow>
                <IonRow>
                  <IonCol size="12">
                    <IonInput label="Стоимость (руб)" labelPlacement="stacked" type="number" value={addCost} onIonChange={e => setAddCost(e.detail.value || '0')} />
                  </IonCol>
                </IonRow>
                <IonRow>
                  <IonCol size="12">
                    <IonButton key={keyboardResetKey} expand="block" onClick={handleAddToPantry}>Добавить</IonButton>
                  </IonCol>
                </IonRow>
              </IonGrid>
            </IonCardContent>
          </IonCard>
        )}

        <IonCard>
          <IonCardHeader><IonCardTitle>В шкафу</IonCardTitle></IonCardHeader>
          <IonCardContent>
            {filtered.length === 0 ? (
              <p>Нет продуктов в шкафу</p>
            ) : (
              <IonList>
                {filtered.map(item => {
                  const expiry = getExpiryStatus(item);
                  return (
                    <IonItem key={item.id}>
                      <IonLabel>
                        {editingId === item.id ? (
                          <>
                            <IonTextarea label="Название" labelPlacement="stacked" value={editName}
                              onIonChange={e => setEditName(e.detail.value || '')}
                              rows={2} style={{ marginBottom: 8 }} />
                            <IonRow>
                              <IonCol size="4"><IonInput type="number" value={editQty} onIonChange={e => setEditQty(e.detail.value || '0')} label="Кол-во" labelPlacement="stacked" /></IonCol>
                              <IonCol size="4">
                                <IonSelect label="Ед." labelPlacement="stacked" value={editUnit} onIonChange={e => setEditUnit(e.detail.value)}>
                                  <IonSelectOption value="шт">шт</IonSelectOption>
                                  <IonSelectOption value="г">г</IonSelectOption>
                                  <IonSelectOption value="кг">кг</IonSelectOption>
                                  <IonSelectOption value="л">л</IonSelectOption>
                                  <IonSelectOption value="мл">мл</IonSelectOption>
                                  <IonSelectOption value="уп">уп</IonSelectOption>
                                </IonSelect>
                              </IonCol>
                              <IonCol size="4"><IonInput type="number" value={editCost} onIonChange={e => setEditCost(e.detail.value || '0')} label="Цена (руб)" labelPlacement="stacked" /></IonCol>
                            </IonRow>
                            <IonRow>
                              <IonCol size="4"><IonInput type="number" value={editShelfLife} onIonChange={e => setEditShelfLife(e.detail.value || '365')} label="Срок (дн)" labelPlacement="stacked" /></IonCol>
                              <IonCol size="4"><IonInput value={editStorage} onIonChange={e => setEditStorage(e.detail.value || 'комнатная')} label="Хранение" labelPlacement="stacked" /></IonCol>
                              <IonCol size="4"><IonInput value={editCategory} onIonChange={e => setEditCategory(e.detail.value || 'бакалея')} label="Категория" labelPlacement="stacked" /></IonCol>
                            </IonRow>
                            <IonRow>
                              <IonCol size="6">
                                <IonInput label="Дата покупки" labelPlacement="stacked" type="date" value={editPurchaseDate}
                                  onIonChange={e => setEditPurchaseDate(e.detail.value || '')} />
                              </IonCol>
                            </IonRow>
                          </>
                        ) : (
                          <>
                            <h2 style={{ whiteSpace: 'normal' }}>{item.name}</h2>
                            <p>{item.quantity} {item.unit} | {item.cost} руб | {item.purchase_date && item.purchase_date !== '0000-00-00' ? item.purchase_date : '—'}</p>
                          </>
                        )}
                        <IonBadge color={expiry.color as any}>{expiry.text}</IonBadge>
                      </IonLabel>
                      {editingId === item.id ? (
                        <>
                          <IonButton fill="clear" color="success" onClick={() => handleSaveEdit(item.id)}>
                            <IonIcon icon={checkmark} />
                          </IonButton>
                          <IonButton fill="clear" onClick={() => setEditingId(null)}>
                            <IonIcon icon={close} />
                          </IonButton>
                        </>
                      ) : (
                        <>
                          <IonButton fill="clear" color="primary" onClick={() => handleEdit(item)}>
                            <IonIcon icon={createOutline} />
                          </IonButton>
                          <IonButton fill="clear" color="danger" onClick={() => handleDelete(item.id)}>
                            <IonIcon icon={trash} />
                          </IonButton>
                        </>
                      )}
                    </IonItem>
                  );
                })}
              </IonList>
            )}
          </IonCardContent>
        </IonCard>
      </IonContent>
    </IonPage>
  );
};

export default Pantry;