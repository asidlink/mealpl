import axios from 'axios';
import { getPreference, getInventory } from './database';

const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

export async function generateMealPlan(
  mealTime: string,
  persons: number,
  restrictions: string,
  cuisinePref: string,
  history: { role: string; content: string }[],
  dishDescription?: string
): Promise<{ recipe: string; ingredients: { name: string; quantity: number; unit: string }[]; suggestions: string[] }> {
  
  const apiKey = await getPreference('deepseek_api_key');
  if (!apiKey) {
    return {
      recipe: 'Ошибка: Не удалось загрузить API ключ DeepSeek. Проверьте логин и пароль на сервере.',
      ingredients: [],
      suggestions: []
    };
  }

  // Get available inventory to suggest cheapest products
  let inventoryHint = '';
  try {
    const inventory = await getInventory();
    if (inventory && inventory.length > 0) {
      // Find the cheapest items by cost per unit
      const sortedByPrice = [...inventory].sort((a, b) => {
        const costA = a.quantity > 0 ? a.cost / a.quantity : Infinity;
        const costB = b.quantity > 0 ? b.cost / b.quantity : Infinity;
        return costA - costB;
      });
      const cheapestItems = sortedByPrice.slice(0, 15);
      inventoryHint = '\n\nВот какие продукты уже есть в наличии (отсортированы от самых дешевых к дорогим):\n' +
        cheapestItems.map(item => 
          `- ${item.name}: ${item.quantity} ${item.unit} (${item.quantity > 0 ? (item.cost / item.quantity).toFixed(2) : 0} руб/ед, всего ${item.cost} руб)`
        ).join('\n');
      inventoryHint += '\n\nВАЖНО: Используй в первую очередь те продукты, которые есть в наличии. Начинай с самых дешевых. Старайся минимизировать дополнительные покупки. Если в наличии достаточно продуктов для блюда, НЕ требуй докупать их.\n';
      inventoryHint += 'ВАЖНО про единицы измерения: Если продукт есть в наличии в шт (бутылка, пачка), а в рецепте нужны мл или г, то используй стандартные объёмы: 1 шт водки = 500 мл, 1 шт вина = 750 мл, 1 шт пива = 500 мл, 1 шт молока = 1 л, 1 шт масла раст. = 1 л, 1 шт масла слив. = 180 г. ПРОСТО используй продукт из наличия, не требуй покупать ещё одну единицу того же самого.';
    }
  } catch(e) {
    // Ignore inventory fetch errors
  }

  const systemPrompt = `Ты — профессиональный шеф-повар и диетолог. Сгенерируй рецепт блюда для ${mealTime} на ${persons} персон.
${restrictions ? `Учти следующие ограничения: ${restrictions}` : ''}
${cuisinePref !== 'любая' ? `Предпочтительная кухня: ${cuisinePref}` : ''}
${dishDescription ? `Пожелания пользователя к блюду: ${dishDescription}` : ''}
${inventoryHint}

Формат ответа (строго соблюдай):
НАЗВАНИЕ: [Название блюда]

ИНГРЕДИЕНТЫ:
- [Название ингредиента]: [количество] [единица измерения]
- ...

РЕЦЕПТ:
1. [Шаг 1]
2. [Шаг 2]
...

СОВЕТЫ:
- [Совет 1]
- [Совет 2]

ВРЕМЯ ПРИГОТОВЛЕНИЯ: [время в минутах] мин`;

  try {
    const response = await axios.post(DEEPSEEK_API_URL, {
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        ...history.map(m => ({ role: m.role, content: m.content })),
        { role: 'user', content: `Предложи рецепт на ${mealTime} для ${persons} человек.${restrictions ? ` Учти: ${restrictions}` : ''}${dishDescription ? ` Хочется: ${dishDescription}` : ''}` }
      ],
      temperature: 0.7,
      max_tokens: 2000
    }, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      }
    });

    const text = response.data.choices[0].message.content;
    return parseRecipeResponse(text);
    
  } catch (error: any) {
    console.error('DeepSeek API error:', error);
    return {
      recipe: `Ошибка при обращении к DeepSeek API: ${error.message}. Пожалуйста, проверьте API ключ и подключение к интернету.`,
      ingredients: [],
      suggestions: []
    };
  }
}

function parseRecipeResponse(text: string): { recipe: string; ingredients: { name: string; quantity: number; unit: string }[]; suggestions: string[] } {
  const ingredients: { name: string; quantity: number; unit: string }[] = [];
  const suggestions: string[] = [];
  
  const lines = text.split('\n');
  let inIngredients = false;
  let inSuggestions = false;
  let recipeParts: string[] = [];
  
  for (const line of lines) {
    if (line.toUpperCase().startsWith('ИНГРЕДИЕНТЫ') || line.toUpperCase().startsWith('- ИНГРЕДИЕНТЫ')) {
      inIngredients = true;
      inSuggestions = false;
      recipeParts.push(line);
      continue;
    }
    if (line.toUpperCase().startsWith('РЕЦЕПТ') || line.toUpperCase().startsWith('- РЕЦЕПТ')) {
      inIngredients = false;
      inSuggestions = false;
      recipeParts.push(line);
      continue;
    }
    if (line.toUpperCase().startsWith('СОВЕТЫ') || line.toUpperCase().startsWith('- СОВЕТЫ')) {
      inIngredients = false;
      inSuggestions = true;
      recipeParts.push(line);
      continue;
    }
    
    if (inIngredients && line.trim().startsWith('-')) {
      const match = line.match(/-\s*(.+?)\s*:\s*([\d.]+)\s*(.+)/);
      if (match) {
        ingredients.push({
          name: match[1].trim(),
          quantity: parseFloat(match[2]),
          unit: match[3].trim()
        });
      }
    }
    
    if (inSuggestions && line.trim().startsWith('-')) {
      suggestions.push(line.replace(/^-\s*/, '').trim());
    }
    
    recipeParts.push(line);
  }
  
  return {
    recipe: recipeParts.join('\n'),
    ingredients,
    suggestions
  };
}

export async function parseReceiptWithAI(
  rawText: string
): Promise<{ name: string; quantity: number; unit: string; cost: number }[]> {
  const apiKey = await getPreference('deepseek_api_key');
  if (!apiKey) return [];

  const systemPrompt = `Ты — ассистент по распознаванию чеков. Извлеки из текста товары.
Ответь строго в формате JSON (без markdown, без пояснений):
{"items":[{"name":"Название","quantity":1,"unit":"шт","cost":99.90}]}

Правила:
- name — название товара. Если это алкоголь, пиши как есть (Водка Граф Ледофф ЛА)
- quantity — количество (число)
- unit — единица: шт, кг, г, л, мл. Если неясно — "шт"
- cost — цена одной единицы в рублях (число)
- Игнорируй: ИТОГ, СУММА, СДАЧА, НДС, кассир, дату, адрес, скидки, бонусы, штрихкоды
- Игнорируй товары с нулевой ценой
- Если товар повторяется — объедини`;

  try {
    const response = await axios.post(DEEPSEEK_API_URL, {
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: rawText }
      ],
      temperature: 0.1,
      max_tokens: 2000
    }, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      }
    });

    const text = response.data.choices[0].message.content;
    const cleaned = text.replace(/```json\\n?|```\\n?/gi, '').trim();
    const parsed = JSON.parse(cleaned);
    if (parsed && parsed.items && Array.isArray(parsed.items)) {
      return parsed.items.map((item: any) => ({
        name: item.name?.trim() || 'Неизвестно',
        quantity: parseFloat(item.quantity) || 1,
        unit: item.unit || 'шт',
        cost: parseFloat(item.cost) || 0
      }));
    }
    return [];
  } catch (error: any) {
    console.error('AI receipt parsing error:', error);
    return [];
  }
}

export async function modifyRecipe(
  feedback: string,
  mealTime: string,
  persons: number,
  restrictions: string,
  history: { role: string; content: string }[],
  dishDescription?: string
): Promise<{ recipe: string; ingredients: { name: string; quantity: number; unit: string }[]; suggestions: string[] }> {
  
  const apiKey = await getPreference('deepseek_api_key');
  if (!apiKey) {
    return {
      recipe: 'Ошибка: Не указан API ключ DeepSeek.',
      ingredients: [],
      suggestions: []
    };
  }

  // Get available inventory
  let inventoryHint = '';
  try {
    const inventory = await getInventory();
    if (inventory && inventory.length > 0) {
      const sortedByPrice = [...inventory].sort((a, b) => {
        const costA = a.quantity > 0 ? a.cost / a.quantity : Infinity;
        const costB = b.quantity > 0 ? b.cost / b.quantity : Infinity;
        return costA - costB;
      });
      const cheapestItems = sortedByPrice.slice(0, 15);
      inventoryHint = '\n\nВот какие продукты уже есть в наличии (от cheapest):\n' +
        cheapestItems.map(item => 
          `- ${item.name}: ${item.quantity} ${item.unit} (${item.quantity > 0 ? (item.cost / item.quantity).toFixed(2) : 0} руб/ед)`
        ).join('\n');
      inventoryHint += '\n\nВАЖНО: Предпочитай продукты из списка выше. Минимизируй докупку новых продуктов.';
    }
  } catch(e) {}

  try {
    const response = await axios.post(DEEPSEEK_API_URL, {
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: `Ты профессиональный шеф-повар. Измени рецепт согласно пожеланиям пользователя. Сохрани тот же формат ответа.${dishDescription ? ` Описание блюда: ${dishDescription}` : ''}${inventoryHint}` },
        ...history.map(m => ({ role: m.role, content: m.content })),
        { role: 'user', content: feedback }
      ],
      temperature: 0.8,
      max_tokens: 2000
    }, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      }
    });

    const text = response.data.choices[0].message.content;
    return parseRecipeResponse(text);
    
  } catch (error: any) {
    return {
      recipe: `Ошибка: ${error.message}`,
      ingredients: [],
      suggestions: []
    };
  }
}