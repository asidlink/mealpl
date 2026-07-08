import React, { useState, useEffect, useRef } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonList, IonItem, IonLabel, IonButton, IonIcon, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonBadge, IonSearchbar, IonInput, IonSelect, IonSelectOption, IonGrid, IonRow, IonCol, IonTextarea } from '@ionic/react';
import { getFridgeInventory, updateInventoryItem, deleteInventoryItem, addPurchasedProduct, Product } from '../services/database';
import { createOutline, trash, checkmark, close, add, snow, thermometer } from 'ionicons/icons';

const Inventory: React.FC = () => {
  const [items, setItems] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editCost, setEditCost] = useState('0');
  const [editShelfLife, setEditShelfLife] = useState('7');
  const [editStorage, setEditStorage] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editName, setEditName] = useState('');
  const [editPurchaseDate, setEditPurchaseDate] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState('');
  const [addQty, setAddQty] = useState('1');
  const [addUnit, setAddUnit] = useState('шт');
  const [addCost, setAddCost] = useState('0');
  const [addCategory, setAddCategory] = useState('общее');
  const [addStorage, setAddStorage] = useState('холодильник');
  const [addShelfLife, setAddShelfLife] = useState('7');
  const addNameRef = useRef('');
  const [keyboardResetKey, setKeyboardResetKey] = useState(0);

  useEffect(() => { loadItems(); }, []);

  useEffect(() => {
    const handler = () => setKeyboardResetKey(k => k + 1);
    window.addEventListener('keyboarddidhide', handler);
    return () => window.removeEventListener('keyboarddidhide', handler);
  }, []);

  const loadItems = async () => {
    const data = await getFridgeInventory();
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
      shelf_life_days: isNaN(shelfLife) ? 7 : shelfLife,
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

  const handleAddProduct = async () => {
    const name = addNameRef.current.trim();
    if (!name) return;
    await addPurchasedProduct({
      name,
      quantity: parseFloat(addQty) || 1,
      unit: addUnit,
      purchase_date: new Date().toISOString().split('T')[0],
      cost: parseFloat(addCost) || 0,
      shelf_life_days: parseInt(addShelfLife) || 7,
      storage_temp: addStorage,
      category: addCategory
    });
    setAddName('');
    setAddQty('1');
    setAddCost('0');
    setShowAdd(false);
    loadItems();
  };

  const getStorageIcon = (storage: string) => {
    if (storage === 'морозилка') return <IonIcon icon={snow} style={{ color: '#4fc3f7', marginLeft: 5 }} />;
    return <IonIcon icon={thermometer} style={{ color: '#81c784', marginLeft: 5 }} />;
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>В холодильнике</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonSearchbar value={search} onIonChange={e => setSearch(e.detail.value || '')} placeholder="Поиск в холодильнике..." />
        
        <IonButton expand="block" onClick={() => setShowAdd(!showAdd)} color="primary" style={{ marginBottom: '10px' }}>
          <IonIcon icon={add} /> {showAdd ? 'Отменить' : 'Добавить продукт'}
        </IonButton>

        {showAdd && (
          <IonCard>
            <IonCardHeader><IonCardTitle>Добавить продукт</IonCardTitle></IonCardHeader>
            <IonCardContent>
              <IonGrid>
                <IonRow>
                  <IonCol size="12">
                    <IonInput label="Название" labelPlacement="stacked" value={addName} onIonChange={e => { const val = e.detail.value || ''; setAddName(val); addNameRef.current = val; }} placeholder="Молоко, сыр, мясо..." />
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
                  <IonCol size="6">
                    <IonInput label="Стоимость (руб)" labelPlacement="stacked" type="number" value={addCost} onIonChange={e => setAddCost(e.detail.value || '0')} />
                  </IonCol>
                  <IonCol size="6">
                    <IonInput label="Срок хранения (дней)" labelPlacement="stacked" type="number" value={addShelfLife} onIonChange={e => setAddShelfLife(e.detail.value || '7')} />
                  </IonCol>
                </IonRow>
                <IonRow>
                  <IonCol size="6">
                    <IonSelect label="Место хранения" labelPlacement="stacked" value={addStorage} onIonChange={e => setAddStorage(e.detail.value)}>
                      <IonSelectOption value="холодильник">Холодильник</IonSelectOption>
                      <IonSelectOption value="морозилка">Морозилка</IonSelectOption>
                    </IonSelect>
                  </IonCol>
                  <IonCol size="6">
                    <IonSelect label="Категория" labelPlacement="stacked" value={addCategory} onIonChange={e => setAddCategory(e.detail.value)}>
                      <IonSelectOption value="общее">Общее</IonSelectOption>
                      <IonSelectOption value="молочные">Молочные</IonSelectOption>
                      <IonSelectOption value="мясо">Мясо</IonSelectOption>
                      <IonSelectOption value="овощи">Овощи</IonSelectOption>
                      <IonSelectOption value="фрукты">Фрукты</IonSelectOption>
                      <IonSelectOption value="рыба">Рыба</IonSelectOption>
                      <IonSelectOption value="соусы">Соусы</IonSelectOption>
                    </IonSelect>
                  </IonCol>
                </IonRow>
                <IonRow>
                  <IonCol size="12">
                    <IonButton key={keyboardResetKey} expand="block" onClick={handleAddProduct}>Добавить</IonButton>
                  </IonCol>
                </IonRow>
              </IonGrid>
            </IonCardContent>
          </IonCard>
        )}

        <IonCard>
          <IonCardHeader><IonCardTitle>В холодильнике</IonCardTitle></IonCardHeader>
          <IonCardContent>
            {filtered.length === 0 ? (
              <p>Нет продуктов в холодильнике</p>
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
                              <IonCol size="4"><IonInput type="number" value={editShelfLife} onIonChange={e => setEditShelfLife(e.detail.value || '7')} label="Срок (дн)" labelPlacement="stacked" /></IonCol>
                              <IonCol size="4">
                                <IonSelect label="Хранение" labelPlacement="stacked" value={editStorage} onIonChange={e => setEditStorage(e.detail.value)}>
                                  <IonSelectOption value="холодильник">Холодильник</IonSelectOption>
                                  <IonSelectOption value="морозилка">Морозилка</IonSelectOption>
                                </IonSelect>
                              </IonCol>
                              <IonCol size="4"><IonInput value={editCategory} onIonChange={e => setEditCategory(e.detail.value || 'общее')} label="Категория" labelPlacement="stacked" /></IonCol>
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
                            <h2 style={{ whiteSpace: 'normal' }}>{item.name} {getStorageIcon(item.storage_temp)}</h2>
                            <p style={{ fontSize: '12px', color: '#aaa' }}>{item.quantity} {item.unit} · {item.cost}₽ · {item.purchase_date && item.purchase_date !== '0000-00-00' ? item.purchase_date : '—'}</p>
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
                      <IonBadge slot="end" color="medium">{item.category}</IonBadge>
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

export default Inventory;