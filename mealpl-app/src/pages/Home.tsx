import React from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonIcon, IonGrid, IonRow, IonCol, IonFab, IonFabButton } from '@ionic/react';
import { cart, restaurant, analytics, settings, receipt, archive, add, camera } from 'ionicons/icons';
import { useHistory } from 'react-router-dom';

const Home: React.FC = () => {
  const history = useHistory();

  const menuItems = [
    { title: 'В холодильнике', icon: archive, path: '/inventory', color: 'primary', subtitle: 'Холодильник и морозилка' },
    { title: 'В шкафу', icon: cart, path: '/pantry', color: 'secondary', subtitle: 'Комнатные/сухие продукты' },
    { title: 'Создать меню', icon: restaurant, path: '/meal-planner', color: 'tertiary', subtitle: 'Планирование блюд' },
    { title: 'Чеки', icon: receipt, path: '/receipts', color: 'success', subtitle: 'Из фото, галереи, PDF' },
    { title: 'По фото', icon: camera, path: '/label-scanner', color: 'danger', subtitle: 'Сканер этикеток' },
    { title: 'История', icon: analytics, path: '/history', color: 'warning', subtitle: 'История покупок и блюд' },
    { title: 'Настройки', icon: settings, path: '/settings', color: 'medium', subtitle: 'Параметры приложения' },
  ];

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>MealPl</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonGrid>
          <IonRow>
            {menuItems.map((item, index) => (
              <IonCol size="6" key={index}>
                <IonCard button onClick={() => history.push(item.path)} style={{ height: '100%' }}>
                  <IonCardHeader className="ion-text-center">
                    <IonIcon icon={item.icon} style={{ fontSize: '40px', color: `var(--ion-color-${item.color})` }} />
                  </IonCardHeader>
                  <IonCardContent className="ion-text-center">
                    <IonCardTitle style={{ fontSize: '14px', fontWeight: 'bold' }}>{item.title}</IonCardTitle>
                    <p style={{ fontSize: '11px', color: 'var(--ion-color-medium)', marginTop: '4px' }}>{item.subtitle}</p>
                  </IonCardContent>
                </IonCard>
              </IonCol>
            ))}
          </IonRow>
        </IonGrid>
      </IonContent>
    </IonPage>
  );
};

export default Home;