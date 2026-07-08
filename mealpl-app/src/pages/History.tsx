import React, { useState, useEffect } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonList, IonItem, IonLabel, IonBadge, IonSegment, IonSegmentButton, IonIcon, IonAccordion, IonAccordionGroup } from '@ionic/react';
import { getCookedDishes, getConsumption, getDishes } from '../services/database';
import { restaurant, flame } from 'ionicons/icons';

const History: React.FC = () => {
  const [segment, setSegment] = useState('dishes');
  const [dishes, setDishes] = useState<any[]>([]);
  const [consumption, setConsumption] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const d = await getCookedDishes();
    setDishes(d);
    const c = await getConsumption();
    setConsumption(c);
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('ru-RU');
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>История</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonSegment value={segment} onIonChange={e => setSegment(e.detail.value as string)}>
          <IonSegmentButton value="dishes">
            <IonIcon icon={restaurant} />
            <IonLabel>Блюда</IonLabel>
          </IonSegmentButton>
          <IonSegmentButton value="consumption">
            <IonIcon icon={flame} />
            <IonLabel>Расход</IonLabel>
          </IonSegmentButton>
        </IonSegment>

        {segment === 'dishes' && (
          <IonCard>
            <IonCardHeader><IonCardTitle>Приготовленные блюда</IonCardTitle></IonCardHeader>
            <IonCardContent>
              {dishes.length === 0 ? (
                <p>Нет записей</p>
              ) : (
                <IonList>
                  {dishes.map((d: any) => (
                    <IonItem key={d.id}>
                      <IonLabel>
                        <h2>{d.dish_name}</h2>
                        <p>{d.meal_time} | {d.persons} персон | {formatDate(d.cook_date)}</p>
                      </IonLabel>
                      <IonBadge color="success" slot="end">{d.total_cost?.toFixed(0)} руб</IonBadge>
                    </IonItem>
                  ))}
                </IonList>
              )}
            </IonCardContent>
          </IonCard>
        )}

        {segment === 'consumption' && (
          <IonCard>
            <IonCardHeader><IonCardTitle>Расход продуктов</IonCardTitle></IonCardHeader>
            <IonCardContent>
              {consumption.length === 0 ? (
                <p>Нет записей</p>
              ) : (
                <IonList>
                  {consumption.map((c: any) => (
                    <IonItem key={c.id}>
                      <IonLabel>
                        <h2>{c.name}</h2>
                        <p>{c.quantity} {c.unit} | Использовано: {formatDate(c.used_date)}</p>
                      </IonLabel>
                      <IonBadge color="medium" slot="end">{c.cost?.toFixed(2)} руб</IonBadge>
                    </IonItem>
                  ))}
                </IonList>
              )}
            </IonCardContent>
          </IonCard>
        )}
      </IonContent>
    </IonPage>
  );
};

export default History;