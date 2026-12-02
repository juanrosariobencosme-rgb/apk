import React from 'react';
import {
  ArrowLeft,
  BarChart3,
  Compass,
  Home,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  ReceiptText,
  ShoppingBag,
  Sprout,
  User,
} from 'lucide-react';
import { AppView, UserRole, UserSession } from '../types';
import { isAndroidDemoBuild } from '../utils/api';
import { OfflineIndicator } from './OfflineIndicator';

interface AppShellProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onBack: () => void;
  role: UserRole;
  session: UserSession;
  cartCount: number;
  unreadMessagesCount?: number;
  children: React.ReactNode;
}

const STACK_VIEWS: AppView[] = [
  'checkout',
  'order-success',
  'order-tracking',
  'product-detail',
  'producer-publish',
];

const STACK_TITLES: Partial<Record<AppView, string>> = {
  checkout: 'Finalizar Compra',
  'order-success': 'Compra Exitosa',
  'order-tracking': 'Seguimiento en vivo',
  'product-detail': 'Detalle del Producto',
  'producer-publish': 'Publicar Cosecha',
};

export const AppShell: React.FC<AppShellProps> = ({
  currentView,
  onNavigate,
  onBack,
  role,
  session,
  cartCount,
  unreadMessagesCount = 0,
  children,
}) => {
  const isAuth = currentView === 'login' || currentView === 'register';
  const isStack = STACK_VIEWS.includes(currentView);
  const isProducer = role === 'producer';

  const buyerNavItems: { view: AppView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { view: 'home', label: 'Inicio', icon: <Home className="w-5 h-5" /> },
    { view: 'explore', label: 'Explorar', icon: <Compass className="w-5 h-5" /> },
    { view: 'buyer-orders', label: 'Pedidos', icon: <ReceiptText className="w-5 h-5" /> },
    {
      view: 'chat',
      label: 'Mensajes',
      icon: <MessageCircle className="w-5 h-5" />,
      badge: unreadMessagesCount,
    },
    { view: 'profile', label: 'Perfil', icon: <User className="w-5 h-5" /> },
  ];

  const producerNavItems: {
    view: AppView;
    label: string;
    icon: React.ReactNode;
    primaryAction?: boolean;
  }[] = [
    { view: 'producer-dashboard', label: 'Panel', icon: <Home className="w-5 h-5" /> },
    { view: 'producer-inventory', label: 'Cosechas', icon: <Sprout className="w-5 h-5" /> },
    { view: 'producer-publish', label: 'Publicar', icon: <Plus className="w-6 h-6" />, primaryAction: true },
    { view: 'producer-orders', label: 'Pedidos', icon: <Package className="w-5 h-5" /> },
    { view: 'producer-analytics', label: 'Ventas', icon: <BarChart3 className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Compact Responsive Top App Bar */}
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-xl pt-safe border-b border-outline-variant/25">
        <div className="w-full max-w-5xl mx-auto h-14 px-3.5 sm:px-6 flex items-center justify-between gap-3">
          {isAuth ? (
            <div className="w-full flex items-center justify-center">
              <span className="text-base font-headline font-bold text-on-surface truncate">
                {currentView === 'register' ? 'Crear Cuenta' : 'Iniciar Sesión'}
              </span>
            </div>
          ) : isStack ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="w-10 h-10 -ml-1.5 rounded-full hover:bg-surface-container flex items-center justify-center text-on-surface active:scale-95 transition-transform cursor-pointer shrink-0"
                aria-label="Volver atrás"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <span className="text-base font-headline font-bold text-on-surface truncate">
                {STACK_TITLES[currentView] || 'Mano a Mano'}
              </span>
            </div>
          ) : isProducer ? (
            <button
              type="button"
              onClick={() => onNavigate('producer-dashboard')}
              className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-primary-container flex items-center justify-center text-pure-white font-headline font-bold text-xs shrink-0">
                {session.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-[11px] text-on-surface-variant">Buenos días,</span>
                <span className="text-sm font-headline font-bold text-on-surface truncate">
                  {session.farmName || session.name}
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
            >
              <MapPin className="w-5 h-5 text-leaf-green shrink-0" />
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-[11px] text-on-surface-variant">Ubicación</span>
                <span className="text-sm font-headline font-bold text-on-surface truncate">
                  {session.location}
                </span>
              </div>
            </button>
          )}

          {!isAuth && (
            <div className="flex items-center gap-2 relative shrink-0">
              {isProducer && !isStack && (
                <button
                  type="button"
                  onClick={() => onNavigate('chat')}
                  className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface relative cursor-pointer active:scale-95 transition-transform"
                  aria-label="Mensajes"
                >
                  <MessageCircle className="w-5 h-5" />
                  {unreadMessagesCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-warm-orange text-pure-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadMessagesCount}
                    </span>
                  )}
                </button>
              )}
              {!isProducer && !isStack && (
                <button
                  type="button"
                  onClick={() => onNavigate('cart')}
                  className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface relative cursor-pointer active:scale-95 transition-transform"
                  aria-label="Ver carrito"
                >
                  <ShoppingBag className="w-5 h-5" />
                  {cartCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-warm-orange text-pure-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {cartCount}
                    </span>
                  )}
                </button>
              )}
              {!isStack && (
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-pure-white cursor-pointer active:scale-95 transition-transform"
                  aria-label="Perfil de usuario"
                >
                  <User className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {isAndroidDemoBuild && (
        <div
          role="status"
          className="bg-warm-orange px-3 py-2 text-center text-xs font-semibold text-pure-white"
        >
          DEMO: pedidos, mensajes, reclamos e inventario no se sincronizan entre dispositivos.
        </div>
      )}

      <OfflineIndicator />

      {/* Main Responsive App Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-3.5 pb-6 flex flex-col">
        <div className="flex-1 flex flex-col">{children}</div>
      </main>

      {/* Responsive Bottom Navigation Bar */}
      {!isStack && !isAuth && (
        <nav
          className="sticky bottom-0 z-40 pb-safe bg-surface/95 backdrop-blur-xl border-t border-outline-variant/30 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
          aria-label="Navegación principal"
        >
          <div className="max-w-2xl mx-auto flex justify-around items-center h-16 px-1.5">
            {isProducer
              ? producerNavItems.map((item) => {
                  const active = currentView === item.view;
                  if (item.primaryAction) {
                    return (
                      <button
                        key={item.view}
                        type="button"
                        onClick={() => onNavigate(item.view)}
                        aria-label="Publicar cosecha"
                        className="w-12 h-12 rounded-2xl bg-primary text-pure-white shadow-md flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                      >
                        {item.icon}
                      </button>
                    );
                  }
                  return (
                    <button
                      key={item.view}
                      type="button"
                      onClick={() => onNavigate(item.view)}
                      className="flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] cursor-pointer"
                    >
                      <div
                        className={`px-3.5 py-1 rounded-full transition-colors flex items-center justify-center ${
                          active
                            ? 'bg-light-green text-forest-green'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {item.icon}
                      </div>
                      <span
                        className={`text-[11px] leading-none ${
                          active
                            ? 'text-forest-green font-semibold'
                            : 'text-on-surface-variant font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })
              : buyerNavItems.map((item) => {
                  const active = currentView === item.view;
                  return (
                    <button
                      key={item.view}
                      type="button"
                      onClick={() => onNavigate(item.view)}
                      className="relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] cursor-pointer"
                    >
                      <div
                        className={`relative px-3.5 py-1 rounded-full transition-colors flex items-center justify-center ${
                          active
                            ? 'bg-light-green text-forest-green'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {item.icon}
                        {item.badge && item.badge > 0 ? (
                          <span className="absolute -top-0.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-warm-orange text-pure-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                            {item.badge}
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`text-[11px] leading-none ${
                          active
                            ? 'text-forest-green font-semibold'
                            : 'text-on-surface-variant font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
          </div>
        </nav>
      )}
    </div>
  );
};
