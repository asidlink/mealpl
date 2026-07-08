import React, { useState, useRef } from 'react';
import { IonContent, IonPage, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonInput, IonButton, IonToast, IonText, IonGrid, IonRow, IonCol } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { verifyLogin, isLoggedIn, destroyApp, syncFromRemote, initDatabase } from '../services/database';

const Login: React.FC = () => {
  const history = useHistory();
  // Use refs to read values directly — avoids Ionic onIonChange lag on Android
  const usernameRef = useRef('');
  const passwordRef = useRef('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const loginInProgress = useRef(false); // Ref to prevent double-tap on Android

  const handleLogin = async () => {
    const userVal = usernameRef.current.trim();
    const passVal = passwordRef.current.trim();
    if (!userVal || !passVal) {
      setError('Введите имя пользователя и пароль');
      return;
    }
    if (loginInProgress.current || loading) return; // Prevent double-click (ref + state)
    loginInProgress.current = true;
    setError('');
    setLoading(true);
    const result = await verifyLogin(userVal, passVal);
    if (result.success) {
      // Synchronize in background, navigate immediately
      initDatabase().catch(() => {});
      syncFromRemote().catch(() => {});
      history.replace('/home');
    } else {
      loginInProgress.current = false;
      setLoading(false);
      // Показываем конкретную ошибку вместо общего сообщения
      setError(result.error || 'Ошибка авторизации');
      // Закрываем приложение только если действительно неверный пароль (не сетевая ошибка)
      if (result.error.includes('Неверный') || result.error.includes('пароль')) {
        setTimeout(async () => {
          await destroyApp();
        }, 5000); // Увеличил до 5 секунд, чтобы пользователь успел прочитать ошибку
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loginInProgress.current && !loading) {
      handleLogin();
    }
  };

  // If already logged in, auto-redirect to home immediately (no render of login page)
  if (isLoggedIn()) {
    history.replace('/home');
    return null;
  }

  return (
    <IonPage>
      <IonContent className="ion-padding" onKeyDown={handleKeyDown}>
        <IonGrid style={{ height: '100%' }}>
          <IonRow className="ion-justify-content-center" style={{ marginTop: '20vh' }}>
            <IonCol size="12" sizeMd="6">
              <IonCard>
                <IonCardHeader className="ion-text-center">
                  <IonCardTitle>🍽️ MealPl</IonCardTitle>
                  <IonText color="medium"><p>Войдите для доступа к приложению</p></IonText>
                </IonCardHeader>
                <IonCardContent>
                  <IonInput
                    label="Имя пользователя"
                    labelPlacement="stacked"
                    onIonChange={e => { usernameRef.current = e.detail.value || ''; setError(''); }}
                    placeholder="Введите имя пользователя..."
                  />
                  <div style={{ height: '15px' }} />
                  <IonInput
                    label="Пароль"
                    labelPlacement="stacked"
                    type="password"
                    onIonChange={e => { passwordRef.current = e.detail.value || ''; setError(''); }}
                    placeholder="Введите пароль..."
                  />
                  {error && (
                    <IonText color="danger">
                      <p style={{ textAlign: 'center', fontWeight: 'bold' }}>{error}</p>
                    </IonText>
                  )}
                  <div style={{ height: '20px' }} />
                  <IonButton 
                    expand="block" 
                    id="login-button"
                    onClick={handleLogin} 
                    disabled={loading}>
                    {loading ? 'Проверка...' : 'Войти'}
                  </IonButton>
                </IonCardContent>
              </IonCard>
            </IonCol>
          </IonRow>
        </IonGrid>
        <IonToast isOpen={showToast} message={toastMsg} duration={2000} onDidDismiss={() => setShowToast(false)} />
      </IonContent>
    </IonPage>
  );
};

export default Login;