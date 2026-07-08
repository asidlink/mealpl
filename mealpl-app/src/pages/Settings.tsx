import React, { useState, useEffect, useRef } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonInput, IonTextarea, IonButton, IonToast, IonText, IonSelect, IonSelectOption, IonGrid, IonRow, IonCol } from '@ionic/react';
import { getPreference, setPreference, logout, getCredentials, getSyncInterval, setSyncInterval } from '../services/database';

const Settings: React.FC = () => {
  const [defaultPersons, setDefaultPersons] = useState('4');
  const [dietaryRestrictions, setDietaryRestrictions] = useState('');
  const [cuisinePref, setCuisinePref] = useState('любая');
  const [syncInterval, setSyncIntervalState] = useState(60);
  const [showToast, setShowToast] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const creds = getCredentials();

  // Simple approach: update ref synchronously in onChange
  const defaultPersonsRef = useRef(defaultPersons);
  const dietaryRestrictionsRef = useRef(dietaryRestrictions);
  const cuisinePrefRef = useRef(cuisinePref);
  const syncIntervalRef = useRef(syncInterval);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    const persons = await getPreference('default_persons') || '4';
    setDefaultPersons(persons);
    defaultPersonsRef.current = persons;
    const diet = await getPreference('dietary_restrictions');
    setDietaryRestrictions(diet);
    dietaryRestrictionsRef.current = diet;
    const cuisine = await getPreference('cuisine_preference') || 'любая';
    setCuisinePref(cuisine);
    cuisinePrefRef.current = cuisine;
    const interval = await getSyncInterval();
    setSyncIntervalState(interval);
    syncIntervalRef.current = interval;
  };

  const handleSave = () => {
    // Use refs which are always up-to-date
    setPreference('default_persons', defaultPersonsRef.current);
    setPreference('dietary_restrictions', dietaryRestrictionsRef.current);
    setPreference('cuisine_preference', cuisinePrefRef.current);
    setSyncInterval(syncIntervalRef.current);
    setToastMsg('Настройки сохранены');
    setShowToast(true);
  };

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>Настройки</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {creds.username && (
          <IonCard color="light">
            <IonCardHeader><IonCardTitle>👤 Вход выполнен</IonCardTitle></IonCardHeader>
            <IonCardContent>
              <IonText>
                <p>Пользователь: <strong>{creds.username}</strong></p>
              </IonText>
              <IonButton expand="block" color="danger" fill="outline" onClick={handleLogout} style={{ marginTop: '10px' }}>
                Выйти
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}

        <IonCard>
          <IonCardHeader><IonCardTitle>⚙️ Предпочтения по умолчанию</IonCardTitle></IonCardHeader>
          <IonCardContent>
            <IonText color="medium">
              <p>Эти значения будут автоматически подставляться при создании меню</p>
            </IonText>
            <IonInput
              label="Количество персон"
              labelPlacement="stacked"
              type="number"
              value={defaultPersons}
              onIonChange={e => { 
                const val = e.detail.value || '4';
                setDefaultPersons(val);
                defaultPersonsRef.current = val;
              }}
            />
            <IonTextarea
              label="Предпочтения кухни"
              labelPlacement="stacked"
              value={cuisinePref}
              onIonChange={e => { 
                const val = e.detail.value || 'любая';
                setCuisinePref(val);
                cuisinePrefRef.current = val;
              }}
              placeholder="итальянская, азиатская, русская..."
              rows={3}
              autoGrow={true}
            />
            <IonTextarea
              label="Диетические ограничения"
              labelPlacement="stacked"
              value={dietaryRestrictions}
              onIonChange={e => { 
                const val = e.detail.value || '';
                setDietaryRestrictions(val);
                dietaryRestrictionsRef.current = val;
              }}
              placeholder="без глютена, вегетарианское, без острого..."
              rows={3}
              autoGrow={true}
            />
            <div style={{ height: '10px' }} />
            <IonSelect label="Интервал синхронизации" labelPlacement="stacked" value={syncInterval} onIonChange={e => { 
              setSyncIntervalState(e.detail.value);
              syncIntervalRef.current = e.detail.value;
            }}>
              <IonSelectOption value={10}>10 секунд</IonSelectOption>
              <IonSelectOption value={30}>30 секунд</IonSelectOption>
              <IonSelectOption value={60}>1 минута</IonSelectOption>
              <IonSelectOption value={120}>2 минуты</IonSelectOption>
              <IonSelectOption value={300}>5 минут</IonSelectOption>
              <IonSelectOption value={600}>10 минут</IonSelectOption>
            </IonSelect>
            <div style={{ height: '20px' }} />
            <IonButton expand="block" onClick={handleSave}>Сохранить настройки</IonButton>
          </IonCardContent>
        </IonCard>

        <IonToast isOpen={showToast} message={toastMsg} duration={3000} onDidDismiss={() => setShowToast(false)} />
      </IonContent>
    </IonPage>
  );
};

export default Settings;