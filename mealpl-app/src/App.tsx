import { useEffect } from 'react';
import { Redirect, Route } from 'react-router-dom';
import { IonApp, IonRouterOutlet, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Keyboard } from '@capacitor/keyboard';
import { isLoggedIn } from './services/database';
import Home from './pages/Home';
import Purchases from './pages/Purchases';
import Inventory from './pages/Inventory';
import Pantry from './pages/Pantry';
import Receipts from './pages/Receipts';
import LabelScanner from './pages/LabelScanner';
import MealPlanner from './pages/MealPlanner';
import History from './pages/History';
import Settings from './pages/Settings';
import Login from './pages/Login';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';

/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* Optional CSS utils that can be commented out */
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

import '@ionic/react/css/palettes/dark.system.css';

/* Theme variables */
import './theme/variables.css';

setupIonicReact();

const ProtectedRoute: React.FC<{ component: React.FC; path: string; exact?: boolean }> = ({ component: Component, path, exact }) => {
  return (
    <Route exact={exact} path={path}>
      {isLoggedIn() ? <Component /> : <Redirect to="/login" />}
    </Route>
  );
};

const App: React.FC = () => {
  // Глобальный обработчик клавиатуры для Android
  // Исправляет проблему "двойного нажатия" после закрытия клавиатуры
  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const setupKeyboard = async () => {
      try {
        // При показе клавиатуры — скроллим активное поле в видимую область
        await Keyboard.addListener('keyboardWillShow', (info) => {
          if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
          setTimeout(() => {
            const active = document.activeElement;
            if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
              setTimeout(() => {
                active.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 100);
            }
          }, 50);
        });

        // При скрытии клавиатуры — принудительно обновляем layout
        await Keyboard.addListener('keyboardWillHide', () => {
          // Даём время на завершение анимации закрытия
          hideTimer = setTimeout(() => {
            // Принудительный resize, чтобы Ionic пересчитал позиции кнопок
            window.dispatchEvent(new Event('resize'));
            
            // Дополнительный скролл для принудительного пересчёта layout
            const scrollY = window.scrollY;
            window.scrollTo(0, scrollY + 1);
            setTimeout(() => {
              window.scrollTo(0, Math.max(0, scrollY));
            }, 10);

            // Событие для компонентов
            window.dispatchEvent(new CustomEvent('keyboarddidhide'));
            hideTimer = null;
          }, 200);
        });
      } catch (e) {
        // Keyboard plugin may not be available (web)
      }
    };

    setupKeyboard();

    return () => {
      if (hideTimer) { clearTimeout(hideTimer); }
      try { Keyboard.removeAllListeners(); } catch (e) {}
    };
  }, []);

  return (
    <IonApp>
      <IonReactRouter>
        <IonRouterOutlet>
          <Route exact path="/login">
            <Login />
          </Route>
          <ProtectedRoute exact path="/home" component={Home} />
          <ProtectedRoute exact path="/purchases" component={Purchases} />
          <ProtectedRoute exact path="/inventory" component={Inventory} />
          <ProtectedRoute exact path="/pantry" component={Pantry} />
          <ProtectedRoute exact path="/receipts" component={Receipts} />
          <ProtectedRoute exact path="/meal-planner" component={MealPlanner} />
          <ProtectedRoute exact path="/history" component={History} />
          <ProtectedRoute exact path="/settings" component={Settings} />
          <ProtectedRoute exact path="/label-scanner" component={LabelScanner} />
          <Route exact path="/">
            <Redirect to={isLoggedIn() ? "/home" : "/login"} />
          </Route>
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
};

export default App;