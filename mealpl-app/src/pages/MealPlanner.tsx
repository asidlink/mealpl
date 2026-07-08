import React, { useState, useEffect, useRef } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar, IonButtons, IonBackButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonSelect, IonSelectOption, IonInput, IonButton, IonTextarea, IonSpinner, IonText, IonBadge, IonToast, IonIcon, IonGrid, IonRow, IonCol, IonAccordion, IonAccordionGroup, IonChip, IonLabel, IonList, IonItem } from '@ionic/react';
import { generateMealPlan, modifyRecipe } from '../services/aiService';
import { createDish, saveRecipe, deductFromInventory, getInventory, saveChatMessage, getChatHistory, clearChatHistory, checkProductAvailability, getPreference, getAllProductNames } from '../services/database';
import { checkmarkCircle, closeCircle, cart, refresh, send, thumbsUp, thumbsDown } from 'ionicons/icons';

const MEAL_TIMES = ['завтрак', 'обед', 'ужин', 'полдник', 'сонник'];

function getDefaultMealTime(): string {
  const hour = new Date().getHours();
  if (hour >= 20 || hour < 9) return 'завтрак';
  if (hour >= 9 && hour < 13) return 'обед';
  if (hour >= 13 && hour < 16) return 'полдник';
  if (hour >= 16 && hour < 18) return 'ужин';
  if (hour >= 18 && hour < 20) return 'сонник';
  return 'обед';
}

const MealPlanner: React.FC = () => {
  const [mealTime, setMealTime] = useState(getDefaultMealTime());
  const [dishDescription, setDishDescription] = useState('');
  const [persons, setPersons] = useState('2');
  const [loading, setLoading] = useState(false);
  const [recipe, setRecipe] = useState('');
  const [ingredients, setIngredients] = useState<{ name: string; quantity: number; unit: string }[]>([]);
  const [missingIngredients, setMissingIngredients] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [userFeedback, setUserFeedback] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: string; content: string }[]>([]);
  const [sessionId] = useState(() => Date.now().toString());
  const [showToast, setShowToast] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [totalCost, setTotalCost] = useState(0);
  const [dishSaved, setDishSaved] = useState(false);
  const [ingredientStatus, setIngredientStatus] = useState<Map<string, boolean>>(new Map());

  // Load default persons, inventory, and dietary preferences from settings
  useEffect(() => {
    const loadDefaults = async () => {
      const defaultPersons = await getPreference('default_persons');
      if (defaultPersons) setPersons(defaultPersons);
    };
    loadDefaults();
    loadChatHistory();
  }, []);

  const loadChatHistory = async () => {
    const history = await getChatHistory(sessionId);
    setChatHistory(history.map((h: any) => ({ role: h.role, content: h.message })));
  };

  const handleGenerate = async () => {
    setLoading(true);
    setDishSaved(false);
    setRecipe('');
    setIngredients([]);
    setMissingIngredients([]);
    setSuggestions([]);
    setTotalCost(0);
    
    const result = await generateMealPlan(mealTime, parseInt(persons), '', 'любая', chatHistory, dishDescription);
    
    setRecipe(result.recipe);
    setIngredients(result.ingredients);
    setSuggestions(result.suggestions);
    
    await saveChatMessage(sessionId, 'assistant', result.recipe);
    
    // Check missing ingredients with unit conversion awareness
    const missing: string[] = [];
    const statusMap = new Map<string, boolean>();
    for (const ing of result.ingredients) {
      const avail = await checkProductAvailability(ing.name, ing.unit);
      // Convert units for comparison: ml->l, g->kg, etc.
      const neededQtyInBase = convertToBaseUnit(ing.quantity, ing.unit);
      const availableQtyInBase = convertToBaseUnit(avail.quantity, avail.unit);
      const isEnough = avail.available && availableQtyInBase >= neededQtyInBase * 0.95; // 5% tolerance
      statusMap.set(ing.name, isEnough);
      if (!isEnough) {
        const needed = `${ing.name} (нужно ${formatQuantity(ing.quantity, ing.unit)}, ${avail.available ? 'доступно только ' + formatQuantity(avail.quantity, avail.unit) : 'нет в наличии'})`;
        missing.push(needed);
      }
    }
    setMissingIngredients(missing);
    setIngredientStatus(statusMap);
    
    setLoading(false);
  };

  // Convert various unit types to a common base unit for comparison
  function convertToBaseUnit(qty: number, unit: string): number {
    const u = unit.toLowerCase().trim();
    if (u === 'г') return qty;
    if (u === 'кг') return qty * 1000;
    if (u === 'мл') return qty;
    if (u === 'л') return qty * 1000;
    if (u === 'шт') return qty;
    if (u === 'уп') return qty;
    return qty;
  }

  function formatQuantity(qty: number, unit: string): string {
    const u = unit.toLowerCase().trim();
    if (u === 'г' && qty >= 1000) return `${(qty / 1000).toFixed(2)} кг`;
    if (u === 'мл' && qty >= 1000) return `${(qty / 1000).toFixed(2)} л`;
    if (u === 'кг' && qty < 1) return `${(qty * 1000).toFixed(0)} г`;
    if (u === 'л' && qty < 1) return `${(qty * 1000).toFixed(0)} мл`;
    return `${qty} ${unit}`;
  }

  const handleModify = async () => {
    if (!userFeedback.trim()) return;
    setLoading(true);
    setDishSaved(false);
    
    const newHistory = [...chatHistory, { role: 'user', content: userFeedback }];
    setChatHistory(newHistory);
    await saveChatMessage(sessionId, 'user', userFeedback);
    
    const result = await modifyRecipe(userFeedback, mealTime, parseInt(persons), '', newHistory, dishDescription);
    
    setRecipe(result.recipe);
    setIngredients(result.ingredients);
    setSuggestions(result.suggestions);
    await saveChatMessage(sessionId, 'assistant', result.recipe);
    
    // Re-check missing ingredients with unit conversion
    const missing: string[] = [];
    const statusMap = new Map<string, boolean>();
    for (const ing of result.ingredients) {
      const avail = await checkProductAvailability(ing.name, ing.unit);
      const neededQtyInBase = convertToBaseUnit(ing.quantity, ing.unit);
      const availableQtyInBase = convertToBaseUnit(avail.quantity, avail.unit);
      const isEnough = avail.available && availableQtyInBase >= neededQtyInBase * 0.95;
      statusMap.set(ing.name, isEnough);
      if (!isEnough) {
        missing.push(`${ing.name} (нужно ${formatQuantity(ing.quantity, ing.unit)}, ${avail.available ? 'доступно только ' + formatQuantity(avail.quantity, avail.unit) : 'нет в наличии'})`);
      }
    }
    setMissingIngredients(missing);
    setIngredientStatus(statusMap);
    
    setUserFeedback('');
    setLoading(false);
  };

  const handleNewRecipe = async () => {
    setLoading(true);
    setDishSaved(false);
    
    await clearChatHistory(sessionId);
    setChatHistory([]);
    
    const result = await generateMealPlan(mealTime, parseInt(persons), '', 'любая', [], dishDescription);
    
    setRecipe(result.recipe);
    setIngredients(result.ingredients);
    setSuggestions(result.suggestions);
    await saveChatMessage(sessionId, 'assistant', result.recipe);
    
    const missing: string[] = [];
    const statusMap = new Map<string, boolean>();
    for (const ing of result.ingredients) {
      const avail = await checkProductAvailability(ing.name, ing.unit);
      const neededQtyInBase = convertToBaseUnit(ing.quantity, ing.unit);
      const availableQtyInBase = convertToBaseUnit(avail.quantity, avail.unit);
      const isEnough = avail.available && availableQtyInBase >= neededQtyInBase * 0.95;
      statusMap.set(ing.name, isEnough);
      if (!isEnough) {
        missing.push(`${ing.name} (нужно ${formatQuantity(ing.quantity, ing.unit)}, ${avail.available ? 'доступно только ' + formatQuantity(avail.quantity, avail.unit) : 'нет в наличии'})`);
      }
    }
    setMissingIngredients(missing);
    setIngredientStatus(statusMap);
    
    setLoading(false);
  };

  const handleAcceptMenu = async () => {
    if (!recipe || !ingredients.length) {
      setToastMsg('Сначала сгенерируйте рецепт');
      setShowToast(true);
      return;
    }
    
    setLoading(true);
    
    try {
      let total = 0;
      for (const ing of ingredients) {
        const result = await deductFromInventory(ing.name, ing.quantity, ing.unit);
        total += result.cost;
      }
      
      setTotalCost(total);
      
      const dishId = await createDish({
        name: recipe.split('\n')[0]?.replace('НАЗВАНИЕ:', '').trim() || 'Блюдо',
        persons: parseInt(persons),
        meal_time: mealTime,
        cook_date: new Date().toISOString().split('T')[0],
        total_cost: total,
        status: 'cooked',
        recipe_text: recipe,
        ingredients: JSON.stringify(ingredients)
      });
      
      await saveRecipe(dishId, ingredients);
      setDishSaved(true);
      setToastMsg(`Меню принято! Расход продуктов: ${total.toFixed(2)} руб`);
      setShowToast(true);
    } catch (error) {
      setToastMsg('Ошибка при сохранении меню');
      setShowToast(true);
    }
    
    setLoading(false);
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton /></IonButtons>
          <IonTitle>Создать меню</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonCard>
          <IonCardHeader><IonCardTitle>Параметры меню</IonCardTitle></IonCardHeader>
          <IonCardContent>
            <IonGrid>
              <IonRow>
                <IonCol size="6">
                  <IonSelect label="Время дня" labelPlacement="stacked" value={mealTime} onIonChange={e => setMealTime(e.detail.value)}>
                    {MEAL_TIMES.map(t => <IonSelectOption key={t} value={t}>{t}</IonSelectOption>)}
                  </IonSelect>
                </IonCol>
                <IonCol size="6">
                  <IonInput label="Количество персон" labelPlacement="stacked" type="number" value={persons} onIonChange={e => setPersons(e.detail.value || '2')} />
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="12">
                  <IonTextarea
                    label="Описание желаемого блюда"
                    labelPlacement="stacked"
                    value={dishDescription}
                    onIonChange={e => setDishDescription(e.detail.value || '')}
                    placeholder="Например: сытный суп, легкий салат, паста с морепродуктами, что-то из курицы..."
                    rows={2}
                  />
                </IonCol>
              </IonRow>
              <IonRow>
                <IonCol size="12">
                  <IonButton expand="block" onClick={handleGenerate} disabled={loading}>
                    {loading ? <><IonSpinner /> Генерация...</> : 'Сгенерировать рецепт'}
                  </IonButton>
                </IonCol>
              </IonRow>
            </IonGrid>
          </IonCardContent>
        </IonCard>

        {recipe && (
          <>
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>Рецепт</IonCardTitle>
                <IonButton fill="clear" size="small" onClick={handleNewRecipe}>
                  <IonIcon icon={refresh} /> Другое блюдо
                </IonButton>
              </IonCardHeader>
              <IonCardContent>
                <IonText><pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{recipe}</pre></IonText>
              </IonCardContent>
            </IonCard>

            <IonCard>
              <IonCardHeader><IonCardTitle>Ингредиенты</IonCardTitle></IonCardHeader>
              <IonCardContent>
                <IonList>
                  {ingredients.map((ing, i) => {
                    const isAvailable = ingredientStatus.get(ing.name);
                    return (
                      <IonItem key={i}>
                        <IonIcon slot="start" icon={isAvailable ? checkmarkCircle : closeCircle} color={isAvailable ? 'success' : 'danger'} />
                        <IonLabel>
                          {ing.name}: {formatQuantity(ing.quantity, ing.unit)}
                        </IonLabel>
                      </IonItem>
                    );
                  })}
                </IonList>
              </IonCardContent>
            </IonCard>

            {missingIngredients.length > 0 && (
              <IonCard color="warning">
                <IonCardHeader><IonCardTitle>Необходимо купить</IonCardTitle></IonCardHeader>
                <IonCardContent>
                  <IonList>
                    {missingIngredients.map((m, i) => (
                      <IonItem key={i} color="warning">
                        <IonIcon icon={cart} slot="start" />
                        <IonLabel>{m}</IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                </IonCardContent>
              </IonCard>
            )}

            {suggestions.length > 0 && (
              <IonCard>
                <IonCardHeader><IonCardTitle>Советы</IonCardTitle></IonCardHeader>
                <IonCardContent>
                  <IonList>
                    {suggestions.map((s, i) => (
                      <IonItem key={i}>
                        <IonIcon icon={thumbsUp} slot="start" color="tertiary" />
                        <IonLabel>{s}</IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                </IonCardContent>
              </IonCard>
            )}

            <IonCard>
              <IonCardHeader><IonCardTitle>Изменить рецепт</IonCardTitle></IonCardHeader>
              <IonCardContent>
                <IonTextarea
                  label="Что изменить?"
                  labelPlacement="stacked"
                  placeholder="Например: уберите лук, добавьте больше мяса, сделайте менее острым..."
                  value={userFeedback}
                  onIonChange={e => setUserFeedback(e.detail.value || '')}
                  rows={3}
                />
                <IonGrid>
                  <IonRow>
                    <IonCol size="12">
                      <IonButton expand="block" onClick={handleModify} disabled={loading || !userFeedback.trim()}>
                        <IonIcon icon={send} /> Применить изменения
                      </IonButton>
                    </IonCol>
                  </IonRow>
                </IonGrid>
              </IonCardContent>
            </IonCard>

            <IonCard>
              <IonCardHeader><IonCardTitle>Принять меню</IonCardTitle></IonCardHeader>
              <IonCardContent>
                {totalCost > 0 && (
                  <IonText color="success">
                    <h2>Итого: {totalCost.toFixed(2)} руб</h2>
                  </IonText>
                )}
                {dishSaved ? (
                  <IonText color="success"><h3>✓ Меню сохранено!</h3></IonText>
                ) : (
                  <IonButton expand="block" color="success" onClick={handleAcceptMenu} disabled={loading}>
                    <IonIcon icon={checkmarkCircle} /> Принять меню
                  </IonButton>
                )}
              </IonCardContent>
            </IonCard>
          </>
        )}

        <IonToast isOpen={showToast} message={toastMsg} duration={3000} onDidDismiss={() => setShowToast(false)} />
      </IonContent>
    </IonPage>
  );
};

export default MealPlanner;