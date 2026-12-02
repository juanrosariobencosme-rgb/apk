import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Check,
  ChevronRight,
  Edit3,
  FileText,
  Heart,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Package,
  Phone,
  Plus,
  ReceiptText,
  RotateCcw,
  ShieldAlert,
  Sprout,
  TrendingUp,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { DR_PROVINCES, getMunicipalitiesByProvince } from '../data/dominicanLocations';
import { AppView, Driver, Order, OrderItem, OrderStatus, Product, UserSession } from '../types';
import { formatCurrency, formatCurrencyCompact } from '../utils/format';
import { isProductAvailableForPurchase } from '../utils/productAvailability';
import { hasValidOffer } from '../utils/offers';
import { formatDominicanCedula, isValidDominicanCedula } from '../utils/drivers';
import {
  formatDominicanPhone,
  isValidDominicanPhone,
  normalizeDominicanPhone,
} from '../utils/phone';
import { MediaCard } from '../components/MediaCard';

/* -------------------- FAVORITES VIEW -------------------- */
interface FavoritesViewProps {
  products: Product[];
  favorites: string[];
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (productId: string) => void;
  onSelectProduct: (productId: string) => void;
  onExplore: () => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  products,
  favorites,
  onToggleFavorite,
  onAddToCart,
  onSelectProduct,
  onExplore,
}) => {
  const favProducts = products.filter((p) => favorites.includes(p.id));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-headline font-bold text-on-surface">
          Mis Favoritos
        </h1>
        <span className="text-xs font-semibold text-leaf-green tabular-nums">
          {favProducts.length} guardados
        </span>
      </div>

      {favProducts.length === 0 ? (
        <div className="bg-surface-container-low rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-light-green text-leaf-green flex items-center justify-center">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="text-base font-headline font-bold text-on-surface">
            Todavía no tienes favoritos
          </h2>
          <p className="text-sm text-on-surface-variant max-w-sm">
            Guarda tus cosechas preferidas tocando el corazón en cualquier producto del mercado.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="mt-1 px-5 py-2.5 rounded-xl bg-primary text-pure-white text-sm font-semibold cursor-pointer"
          >
            Explorar catálogo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {favProducts.map((product) => {
            const isAvailable = isProductAvailableForPurchase(product);
            return (
            <article
              key={product.id}
              className={`bg-pure-white rounded-2xl overflow-hidden shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col justify-between ${
                isAvailable ? '' : 'opacity-70'
              }`}
            >
              <div className="relative aspect-[4/3]">
                <button
                  type="button"
                  onClick={() => onSelectProduct(product.id)}
                  className="w-full h-full block cursor-pointer"
                >
                  <MediaCard
                    imageUrl={product.imageUrl}
                    illustration={product.illustration}
                    alt={product.name}
                    grayscale={!isAvailable}
                    className="w-full h-full"
                  />
                </button>
                {!isAvailable && (
                  <span className="absolute bottom-2.5 left-2.5 rounded-md bg-surface-container-high px-2 py-1 text-[10px] font-semibold text-on-surface">
                    {product.paused ? 'Actualizando' : 'No disponible'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onToggleFavorite(product.id)}
                  aria-label="Quitar de favoritos"
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-pure-white/90 text-warm-orange flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <Heart className="w-4 h-4 fill-warm-orange" />
                </button>
              </div>
              <div className="p-3.5 flex flex-col gap-2">
                <div>
                  <p className="text-xs text-on-surface-variant truncate">
                    {product.producerName} · {product.province}
                  </p>
                  <h3 className="text-sm font-headline font-bold text-on-surface truncate">
                    {product.name}
                  </h3>
                </div>
                <div className="flex items-center justify-between tabular-nums">
                  <span className="text-sm font-headline font-bold text-leaf-green">
                    {formatCurrency(product.price)}
                    {hasValidOffer(product) && (
                      <span className="ml-1 text-xs font-semibold text-warm-orange">
                        -{product.discountPercent}%
                      </span>
                    )}
                    {hasValidOffer(product) && (
                      <span className="ml-1 text-xs font-normal text-outline line-through">
                        {formatCurrency(product.originalPrice)}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAddToCart(product.id)}
                    disabled={!isAvailable}
                    className="w-8 h-8 rounded-lg bg-leaf-green text-pure-white flex items-center justify-center hover:bg-primary cursor-pointer disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:cursor-not-allowed"
                    aria-label="Agregar al carrito"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* -------------------- BUYER ORDERS VIEW -------------------- */
interface BuyerOrdersViewProps {
  orders: Order[];
  products: Product[];
  onExplore: () => void;
  onTrackOrder: (orderId: string) => void;
  onChatOrder: (order: Order) => void;
  onReorder: (order: Order) => void;
  onDeleteOrder: (orderId: string) => void;
  onUpdateOrder: (orderId: string, items: OrderItem[]) => boolean;
  onViewInvoice?: (order: Order) => void;
}

const STATUS_DISPLAY: Record<OrderStatus, { label: string; tone: string }> = {
  nuevo: { label: 'Confirmado', tone: 'bg-warm-orange/15 text-warm-orange' },
  preparacion: { label: 'En preparación', tone: 'bg-light-green text-leaf-green' },
  enviado: { label: 'En camino', tone: 'bg-secondary-fixed text-on-secondary-fixed' },
  completado: { label: 'Entregado', tone: 'bg-surface-container-high text-on-surface' },
  cancelado: { label: 'Cancelado', tone: 'bg-error-container text-error' },
};

export const BuyerOrdersView: React.FC<BuyerOrdersViewProps> = ({
  orders,
  products,
  onExplore,
  onTrackOrder,
  onChatOrder,
  onReorder,
  onDeleteOrder,
  onUpdateOrder,
  onViewInvoice,
}) => {
  const [filter, setFilter] = useState<
    'todos' | 'activos' | 'completado' | 'cancelado'
  >('todos');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);
  const [newProductId, setNewProductId] = useState('');
  const [editError, setEditError] = useState('');

  const filteredOrders = useMemo(() => {
    if (filter === 'activos') {
      return orders.filter(
        (o) => o.status !== 'completado' && o.status !== 'cancelado'
      );
    }
    if (filter === 'completado') return orders.filter((o) => o.status === 'completado');
    if (filter === 'cancelado') return orders.filter((o) => o.status === 'cancelado');
    return orders;
  }, [orders, filter]);

  const startEditingOrder = (order: Order) => {
    setEditingOrderId(order.id);
    setDraftItems(order.items.map((item) => ({ ...item })));
    setNewProductId(products.find(isProductAvailableForPurchase)?.id || '');
    setEditError('');
  };

  const addProductToDraft = () => {
    const product = products.find((entry) => entry.id === newProductId);
    if (!product || !isProductAvailableForPurchase(product)) {
      setEditError('Ese producto no está disponible en este momento.');
      return;
    }

    setDraftItems((current) => {
      const existing = current.find((item) => item.productId === product.id);
      if (existing) {
        return current.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
                subtotal: (item.quantity + 1) * item.unitPrice,
              }
            : item
        );
      }

      return [
        ...current,
        {
          productId: product.id,
          productName: product.name,
          producerName: product.producerName,
          quantity: 1,
          unit: product.unit,
          unitPrice: product.price,
          subtotal: product.price,
          imageUrl: product.imageUrl,
          illustration: product.illustration,
        },
      ];
    });
    setEditError('');
  };

  const saveEditedOrder = () => {
    if (!editingOrderId || draftItems.length === 0) {
      setEditError('El pedido debe conservar al menos un producto.');
      return;
    }
    if (onUpdateOrder(editingOrderId, draftItems)) {
      setEditingOrderId(null);
    }
  };
  const editingOrder = orders.find((order) => order.id === editingOrderId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Mis Pedidos
          </h1>
          <p className="text-sm text-on-surface-variant">
            Seguimiento en tiempo real de tus compras directas al campo
          </p>
        </div>

        {orders.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'todos' as const, label: `Todos (${orders.length})` },
              {
                id: 'activos' as const,
                label: `En curso (${orders.filter((o) => o.status !== 'completado' && o.status !== 'cancelado').length})`,
              },
              {
                id: 'completado' as const,
                label: `Entregados (${orders.filter((o) => o.status === 'completado').length})`,
              },
              {
                id: 'cancelado' as const,
                label: `Cancelados (${orders.filter((o) => o.status === 'cancelado').length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  filter === tab.id
                    ? 'bg-primary text-pure-white'
                    : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-variant'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="bg-surface-container-low rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <Package className="w-10 h-10 text-leaf-green" />
          <p className="text-base font-headline font-bold text-on-surface">
            {orders.length === 0 ? 'Aún no has realizado pedidos' : 'No hay pedidos en esta categoría'}
          </p>
          <button
            type="button"
            onClick={orders.length === 0 ? onExplore : () => setFilter('todos')}
            className="px-5 py-2.5 rounded-xl bg-primary text-pure-white text-sm font-semibold cursor-pointer"
          >
            {orders.length === 0 ? 'Explorar productos' : 'Ver todos los pedidos'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredOrders.map((order) => {
            const st = STATUS_DISPLAY[order.status];
            return (
              <article
                key={order.id}
                className="bg-pure-white rounded-2xl p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-surface-container">
                  <div>
                    <span className="font-mono text-sm font-bold text-primary">
                      #{order.id}
                    </span>
                    <p className="text-xs text-on-surface-variant">
                      {order.createdAtLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${st.tone}`}
                    >
                      {st.label}
                    </span>
                    {order.status === 'nuevo' && (
                      <button
                        type="button"
                        onClick={() => startEditingOrder(order)}
                        aria-label={`Modificar pedido ${order.id}`}
                        title="Modificar pedido"
                        className="w-8 h-8 rounded-lg bg-surface-container text-on-surface-variant hover:bg-light-green hover:text-forest-green flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {(order.status === 'nuevo' ||
                      order.status === 'completado' ||
                      order.status === 'cancelado') && (
                      <button
                        type="button"
                        onClick={() => {
                          const message =
                            order.status === 'nuevo'
                              ? `¿Rechazar y cancelar el pedido #${order.id}?`
                              : `¿Eliminar el pedido #${order.id} de tu historial?`;
                          if (window.confirm(message)) onDeleteOrder(order.id);
                        }}
                        aria-label={
                          order.status === 'nuevo'
                            ? `Rechazar pedido ${order.id}`
                            : `Eliminar pedido ${order.id} del historial`
                        }
                        title={
                          order.status === 'nuevo'
                            ? 'Rechazar pedido'
                            : 'Eliminar del historial'
                        }
                        className="w-8 h-8 rounded-lg bg-error-container/70 text-error hover:bg-error-container flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.id}-${idx}`}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="text-on-surface truncate">
                        {item.quantity} {item.unit} · {item.productName}
                      </span>
                      <span className="font-semibold text-on-surface tabular-nums shrink-0 ml-2">
                        {formatCurrency(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-surface-container flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-leaf-green" />
                    {order.tracking && order.tracking.etaMinutes > 0
                      ? `Llega en ${order.tracking.etaMinutes} min · ${order.tracking.distanceKm} km`
                      : order.estimatedDelivery}
                  </span>
                  <div className="flex items-center gap-2">
                    {onViewInvoice && (
                      <button
                        type="button"
                        onClick={() => onViewInvoice(order)}
                        className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Ver y descargar factura oficial"
                      >
                        <FileText className="w-3.5 h-3.5 text-forest-green" />
                        <span>Factura</span>
                      </button>
                    )}
                    <span className="text-base font-headline font-bold text-primary tabular-nums">
                      {formatCurrency(order.total)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onChatOrder(order)}
                    className="h-10 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-forest-green" />
                    <span>Chatear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReorder(order)}
                    className="h-10 rounded-xl bg-light-green/75 hover:bg-light-green text-forest-green text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Repetir</span>
                  </button>
                  <button
                    type="button"
                    disabled={order.status === 'cancelado'}
                    onClick={() => onTrackOrder(order.id)}
                    className="h-10 rounded-xl bg-forest-green hover:bg-primary disabled:bg-surface-container-high disabled:text-on-surface-variant text-pure-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>
                      {order.status === 'cancelado'
                        ? 'Cancelado'
                        : order.status === 'completado'
                        ? 'Ruta'
                        : 'Seguir'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingOrder && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-order-title"
          onClick={() => setEditingOrderId(null)}
        >
          <div
            className="bg-pure-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-order-title" className="text-lg font-headline font-bold">
                  Modificar pedido #{editingOrder.id}
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Disponible antes de que el productor lo acepte.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrderId(null)}
                aria-label="Cerrar edición"
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {draftItems.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center gap-2 rounded-xl bg-surface-container-low p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface truncate">
                      {item.productName}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {formatCurrency(item.unitPrice)} / {item.unit}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    aria-label={`Cantidad de ${item.productName}`}
                    onChange={(event) => {
                      const quantity = Math.max(1, Number(event.target.value) || 1);
                      setDraftItems((current) =>
                        current.map((entry) =>
                          entry.productId === item.productId
                            ? {
                                ...entry,
                                quantity,
                                subtotal: quantity * entry.unitPrice,
                              }
                            : entry
                        )
                      );
                    }}
                    className="w-16 h-9 rounded-lg bg-pure-white text-center text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((current) =>
                        current.filter((entry) => entry.productId !== item.productId)
                      )
                    }
                    aria-label={`Quitar ${item.productName} del pedido`}
                    className="w-9 h-9 rounded-lg bg-error-container text-error flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <select
                value={newProductId}
                onChange={(event) => setNewProductId(event.target.value)}
                aria-label="Producto para agregar al pedido"
                className="flex-1 h-10 rounded-xl bg-surface-container-low px-3 text-xs"
              >
                {products.filter(isProductAvailableForPurchase).map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} · {formatCurrency(product.price)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addProductToDraft}
                disabled={!newProductId}
                className="h-10 px-3 rounded-xl bg-light-green text-forest-green text-xs font-semibold disabled:opacity-40"
              >
                <Plus className="w-4 h-4 inline mr-1" />
                Agregar
              </button>
            </div>

            {editError && (
              <p role="alert" className="text-xs text-error">
                {editError}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrderId(null)}
                className="flex-1 h-11 rounded-xl bg-surface-container text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={saveEditedOrder}
                disabled={draftItems.length === 0}
                className="flex-1 h-11 rounded-xl bg-primary text-pure-white text-sm font-semibold disabled:opacity-40"
              >
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------- PROFILE VIEW -------------------- */
interface ProfileViewProps {
  session: UserSession;
  products: Product[];
  orders: Order[];
  favoritesCount: number;
  unreadMessagesCount: number;
  onNavigate: (view: AppView) => void;
  onSelectProduct: (productId: string) => void;
  onUpdateProfile: (updates: Partial<UserSession>) => void;
  onLogout: () => void;
}

function parseLocationString(loc: string): { province: string; municipality: string } {
  const parts = loc.split(',').map((s) => s.trim());
  if (parts.length >= 2) {
    const maybeProv = parts[parts.length - 1];
    const maybeMuni = parts.slice(0, -1).join(', ');
    if (maybeProv === 'D.N.' || maybeProv === 'Distrito Nacional') {
      return { province: 'Distrito Nacional', municipality: 'Santo Domingo de Guzmán' };
    }
    const matched = DR_PROVINCES.find((p) => p.name.toLowerCase() === maybeProv.toLowerCase());
    if (matched) {
      const muniMatch = matched.municipalities.find(
        (m) => m.toLowerCase() === maybeMuni.toLowerCase()
      );
      return {
        province: matched.name,
        municipality: muniMatch || matched.municipalities[0],
      };
    }
  }
  const directMatch = DR_PROVINCES.find((p) =>
    p.municipalities.some((m) => m.toLowerCase() === loc.trim().toLowerCase())
  );
  if (directMatch) {
    return {
      province: directMatch.name,
      municipality:
        directMatch.municipalities.find((m) => m.toLowerCase() === loc.trim().toLowerCase()) ||
        directMatch.municipalities[0],
    };
  }
  return { province: 'Distrito Nacional', municipality: 'Santo Domingo de Guzmán' };
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  session,
  products,
  orders,
  favoritesCount,
  unreadMessagesCount,
  onNavigate,
  onSelectProduct,
  onUpdateProfile,
  onLogout,
}) => {
  const isProducer = session.role === 'producer';
  const parsed = parseLocationString(session.location);

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(session.name);
  const [phone, setPhone] = useState(session.phone);
  const [email, setEmail] = useState(session.email);
  const [farmName, setFarmName] = useState(session.farmName || '');
  const [province, setProvince] = useState(parsed.province);
  const [municipality, setMunicipality] = useState(parsed.municipality);
  const [hasFreight, setHasFreight] = useState<boolean>(session.hasFreight ?? false);
  const [usesThirdPartyFreight, setUsesThirdPartyFreight] = useState(
    session.usesThirdPartyFreight ?? false
  );
  const [freightNote, setFreightNote] = useState(session.freightNote || '');
  const [drivers, setDrivers] = useState<Driver[]>(session.drivers || []);
  const [avatarError, setAvatarError] = useState('');
  const [bankName, setBankName] = useState(session.transferAccount?.bankName || '');
  const [bankAccountType, setBankAccountType] = useState<'ahorro' | 'corriente'>(
    session.transferAccount?.accountType || 'ahorro'
  );
  const [bankAccountHolder, setBankAccountHolder] = useState(
    session.transferAccount?.accountHolder || ''
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    session.transferAccount?.accountNumber || ''
  );
  const [bankFieldsOpen, setBankFieldsOpen] = useState(false);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    if (isEditing) return;
    setBankName(session.transferAccount?.bankName || '');
    setBankAccountType(session.transferAccount?.accountType || 'ahorro');
    setBankAccountHolder(session.transferAccount?.accountHolder || '');
    setBankAccountNumber(session.transferAccount?.accountNumber || '');
  }, [isEditing, session.transferAccount]);

  const availableMunicipalities = getMunicipalitiesByProvince(province);

  const startEditing = () => {
    const loc = parseLocationString(session.location);
    setName(session.name);
    setPhone(session.phone);
    setEmail(session.email);
    setFarmName(session.farmName || '');
    setProvince(loc.province);
    setMunicipality(loc.municipality);
    setHasFreight(session.hasFreight ?? false);
    setUsesThirdPartyFreight(session.usesThirdPartyFreight ?? false);
    setFreightNote(session.freightNote || '');
    setDrivers(session.drivers || []);
    setBankName(session.transferAccount?.bankName || '');
    setBankAccountType(session.transferAccount?.accountType || 'ahorro');
    setBankAccountHolder(session.transferAccount?.accountHolder || '');
    setBankAccountNumber(session.transferAccount?.accountNumber || '');
    setBankFieldsOpen(false);
    setProfileError('');
    setIsEditing(true);
  };

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
      setAvatarError('Elige una imagen de hasta 8 MB.');
      event.target.value = '';
      return;
    }
    setAvatarError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 320 / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext('2d');
          if (!context) {
            setAvatarError('No se pudo procesar la imagen. Intenta con otra.');
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          onUpdateProfile({ avatarUrl: canvas.toDataURL('image/jpeg', 0.8) });
        };
        image.onerror = () => setAvatarError('No se pudo abrir la imagen. Intenta con otra.');
        image.src = reader.result;
      }
    };
    reader.onerror = () => {
      setAvatarError('No se pudo leer la imagen. Intenta de nuevo.');
      input.value = '';
    };
    reader.readAsDataURL(file);
    input.value = '';
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const formattedLocation = municipality ? `${municipality}, ${province}` : province;
    const hasBankDetails = [
      bankName,
      bankAccountHolder,
      bankAccountNumber,
    ].some((value) => value.trim());
    if (!isValidDominicanPhone(phone || session.phone)) {
      setProfileError('Ingresa un teléfono válido con el formato 000-000-0000.');
      return;
    }
    if (
      isProducer &&
      hasBankDetails &&
      (!bankName.trim() || !bankAccountHolder.trim() || !bankAccountNumber.trim())
    ) {
      setProfileError('Completa el banco, titular y número de cuenta, o deja todos esos campos vacíos.');
      return;
    }
    if (
      isProducer &&
      drivers.some(
        (driver) =>
          !driver.name.trim() ||
          !isValidDominicanPhone(driver.phone) ||
          !isValidDominicanCedula(driver.cedula || '')
      )
    ) {
      setProfileError('Completa el nombre, teléfono y cédula dominicana de cada conductor.');
      return;
    }
    setProfileError('');
    if (isProducer) {
      onUpdateProfile({
        name: name.trim() || session.name,
        phone: normalizeDominicanPhone(phone || session.phone),
        email: email.trim() || session.email,
        farmName: farmName.trim() || undefined,
        location: formattedLocation,
        hasFreight,
        usesThirdPartyFreight: hasFreight ? false : usesThirdPartyFreight,
        drivers: drivers.map((driver) => ({
          ...driver,
          phone: normalizeDominicanPhone(driver.phone),
          cedula: formatDominicanCedula(driver.cedula || ''),
          relationship: hasFreight ? 'producer' : 'third_party',
        })),
        transferAccount: hasBankDetails
          ? {
              bankName: bankName.trim(),
              accountType: bankAccountType,
              accountHolder: bankAccountHolder.trim(),
              accountNumber: bankAccountNumber.trim(),
            }
          : undefined,
        freightNote: hasFreight || usesThirdPartyFreight
          ? freightNote.trim() ||
            (usesThirdPartyFreight
              ? `Flete coordinado con transportistas externos desde ${province}`
              : `Flete propio disponible desde ${province}`)
          : 'Sin servicio de flete a domicilio (retiro en finca)',
      });
    } else {
      onUpdateProfile({
        name: name.trim() || session.name,
        phone: normalizeDominicanPhone(phone || session.phone),
        email: email.trim() || session.email,
        location: formattedLocation,
      });
    }
    setIsEditing(false);
  };

  const topSellingProducts = useMemo(() => {
    if (!isProducer) return [];
    const farmKey = (session.farmName || '').trim().toLowerCase();
    const nameKey = session.name.trim().toLowerCase();

    const orderQtyMap = new Map<string, number>();
    orders.forEach((o) => {
      o.items.forEach((it) => {
        orderQtyMap.set(it.productId, (orderQtyMap.get(it.productId) || 0) + it.quantity);
      });
    });

    const matched = products.filter((p) => {
      if (farmKey && p.farmName.toLowerCase() === farmKey) return true;
      if (nameKey && p.producerName.toLowerCase().includes(nameKey.split(' ')[0])) return true;
      return false;
    });

    return matched
      .map((p) => {
        const totalSold = (p.soldCount || 0) + (orderQtyMap.get(p.id) || 0);
        return { product: p, totalSold };
      })
      .sort((a, b) => b.totalSold - a.totalSold)
      .slice(0, 4);
  }, [isProducer, products, orders, session.farmName, session.name]);

  return (
    <div className="flex flex-col gap-4 max-w-3xl w-full mx-auto">
      {/* Cabecera de Perfil */}
      <section className="bg-pure-white rounded-2xl p-4 sm:p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4 overflow-hidden">
        <div className="flex items-center gap-3.5 min-w-0">
          <label className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-forest-green text-pure-white flex items-center justify-center font-headline font-bold text-lg sm:text-xl shrink-0 overflow-hidden cursor-pointer ring-2 ring-light-green focus-within:ring-4 focus-within:ring-leaf-green">
            {session.avatarUrl ? (
              <img src={session.avatarUrl} alt={`Perfil de ${session.name}`} className="w-full h-full object-cover" />
            ) : (
              session.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
            )}
            <span className="absolute bottom-0 right-0 h-7 w-7 rounded-full border-2 border-pure-white bg-forest-green flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </span>
            <input type="file" accept="image/*" onChange={handleAvatarChange} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Toca para cambiar imagen de perfil" />
          </label>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-lg sm:text-xl font-headline font-bold text-on-surface truncate">
                {session.name}
              </h1>
              <BadgeCheck className="w-4 h-4 sm:w-5 sm:h-5 text-leaf-green shrink-0" />
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant truncate mt-0.5">
              {isProducer && session.farmName ? `${session.farmName} · ` : ''}
              {session.location}
            </p>
            <p className="text-xs text-leaf-green font-medium mt-1 truncate">
              {isProducer ? (
                <>
                  Productor verificado
                  <span aria-hidden="true"> · </span>
                  {session.hasFreight
                    ? 'Con flete propio'
                    : session.usesThirdPartyFreight
                    ? 'Flete de tercero'
                    : 'Sin flete'}
                </>
              ) : (
                'Comprador verificado en Mano a Mano'
              )}
            </p>
          </div>
        </div>
        <p className="text-xs text-on-surface-variant -mt-2">
          Toca la foto de perfil para cambiarla.
        </p>
        {avatarError && <p role="alert" className="text-xs text-error">{avatarError}</p>}

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 pt-3 border-t border-surface-container">
          {!isEditing && (
            <button
              type="button"
              onClick={startEditing}
              className="h-10 px-3.5 rounded-xl bg-light-green/75 hover:bg-light-green text-forest-green text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>Editar perfil</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('claims')}
            className="h-10 px-3.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-warm-orange" />
            <span>Reclamaciones</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className={`h-10 px-3.5 rounded-xl bg-error-container/60 hover:bg-error-container text-xs font-semibold text-error inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              isEditing ? '' : 'col-span-2 sm:col-span-1'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </section>

      {/* Datos Personales (Comprador) o Datos Personales y de la Finca (Productor) */}
      <section className="bg-pure-white rounded-2xl p-5 md:p-6 shadow-[0_4px_12px_rgba(27,67,50,0.06)]">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-surface-container">
          <div>
            <h2 className="text-base font-headline font-bold text-on-surface">
              {isProducer ? 'Datos personales y de la finca' : 'Datos personales'}
            </h2>
            <p className="text-xs text-on-surface-variant">
              {isProducer
                ? 'Información de contacto, ubicación y disponibilidad de transporte'
                : 'Información de contacto y dirección principal de entrega'}
            </p>
          </div>
        </div>

        {isEditing ? (
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            {profileError && (
              <p role="alert" className="rounded-xl bg-error-container px-3 py-2 text-xs text-error">
                {profileError}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-on-surface">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-on-surface">
                  Número de teléfono
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={12}
                  pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
                  value={formatDominicanPhone(phone)}
                  onChange={(e) => setPhone(formatDominicanPhone(e.target.value))}
                  placeholder="000-000-0000"
                  className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green tabular-nums"
                />
              </div>

              <div className={`flex flex-col gap-1 ${isProducer ? '' : 'sm:col-span-2'}`}>
                <label className="text-xs font-semibold text-on-surface">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green"
                />
              </div>

              {isProducer && (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-on-surface">
                    Finca o parcela
                  </label>
                  <input
                    type="text"
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    placeholder="Nombre de tu finca"
                    className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-on-surface">
                  Provincia
                </label>
                <select
                  value={province}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    setProvince(nextProv);
                    const list = getMunicipalitiesByProvince(nextProv);
                    setMunicipality(list[0] || '');
                  }}
                  className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green"
                >
                  {DR_PROVINCES.map((prov) => (
                    <option key={prov.name} value={prov.name}>
                      {prov.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-on-surface">
                  Municipio / Subprovincia
                </label>
                <select
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green"
                >
                  {availableMunicipalities.map((muni) => (
                    <option key={muni} value={muni}>
                      {muni}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isProducer && (
              <div className="pt-2 border-t border-surface-container flex flex-col gap-2.5">
                <label className="text-xs font-semibold text-on-surface">
                  ¿Cómo gestionas el flete a domicilio?
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setHasFreight(true);
                      setUsesThirdPartyFreight(false);
                    }}
                    className={`h-11 rounded-xl border-2 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      hasFreight
                        ? 'border-forest-green bg-light-green/45 text-forest-green'
                        : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <Truck className="w-4 h-4" />
                    <span>Tengo flete propio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasFreight(false)}
                    className={`h-11 rounded-xl border-2 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      !hasFreight
                        ? 'border-forest-green bg-surface-container text-on-surface'
                        : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <span>No tengo flete propio</span>
                  </button>
                </div>
                {!hasFreight && (
                  <button
                    type="button"
                    onClick={() => setUsesThirdPartyFreight((current) => !current)}
                    className={`h-11 rounded-xl border-2 text-xs font-semibold cursor-pointer ${
                      usesThirdPartyFreight
                        ? 'border-forest-green bg-light-green/45 text-forest-green'
                        : 'border-outline-variant/40 bg-surface-container-low text-on-surface'
                    }`}
                  >
                    {usesThirdPartyFreight ? 'Flete de tercero agregado' : 'Agregar flete de tercero'}
                  </button>
                )}
                {(hasFreight || usesThirdPartyFreight) && (
                  <input
                    type="text"
                    value={freightNote}
                    onChange={(e) => setFreightNote(e.target.value)}
                    placeholder="Ej. Entregas al Cibao y Santo Domingo"
                    className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40 outline-none focus:border-forest-green"
                  />
                )}
                {(hasFreight || usesThirdPartyFreight) && (
                  <div className="pt-3 border-t border-surface-container flex flex-col gap-3">
                    <div>
                      <p className="text-xs font-semibold text-on-surface">Conductores y transportistas</p>
                      <p className="text-xs text-on-surface-variant">
                        La cédula solo se guarda en tu perfil privado y no se muestra a los compradores.
                      </p>
                    </div>
                    {drivers.map((driver, index) => (
                      <div key={driver.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2">
                        <input
                          type="text"
                          required
                          value={driver.name}
                          onChange={(event) => setDrivers((current) => current.map((item) => item.id === driver.id ? { ...item, name: event.target.value } : item))}
                          placeholder="Nombre del conductor"
                          aria-label={`Nombre del conductor ${index + 1}`}
                          className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                        />
                        <input
                          type="tel"
                          required
                          inputMode="numeric"
                          maxLength={12}
                          pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
                          value={formatDominicanPhone(driver.phone)}
                          onChange={(event) => setDrivers((current) => current.map((item) => item.id === driver.id ? { ...item, phone: formatDominicanPhone(event.target.value) } : item))}
                          placeholder="000-000-0000"
                          aria-label={`Teléfono del conductor ${index + 1}`}
                          className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={13}
                          pattern="([0-9]{11}|[0-9]{3}-[0-9]{7}-[0-9])"
                          autoComplete="off"
                          required
                          value={formatDominicanCedula(driver.cedula || '')}
                          onChange={(event) => setDrivers((current) => current.map((item) => item.id === driver.id ? { ...item, cedula: formatDominicanCedula(event.target.value) } : item))}
                          placeholder="000-0000000-0"
                          aria-label={`Cédula del conductor ${index + 1}`}
                          className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                        />
                        <button
                          type="button"
                          onClick={() => setDrivers((current) => current.filter((item) => item.id !== driver.id))}
                          aria-label={`Quitar conductor ${driver.name || index + 1}`}
                          className="h-10 w-10 rounded-xl bg-error-container/60 text-error flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDrivers((current) => [...current, {
                        id: crypto.randomUUID(),
                        name: '',
                        phone: '',
                        cedula: '',
                        relationship: hasFreight ? 'producer' : 'third_party',
                      }])}
                      className="self-start px-3 py-2 rounded-xl bg-light-green text-forest-green text-xs font-semibold cursor-pointer"
                    >
                      Agregar conductor
                    </button>
                  </div>
                )}
                  <div className="pt-3 border-t border-surface-container">
                    <button
                      type="button"
                      aria-expanded={bankFieldsOpen}
                      aria-controls="transfer-account-fields"
                      onClick={() => setBankFieldsOpen((open) => !open)}
                      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <span>
                        <span className="block text-xs font-semibold text-on-surface">
                          Cuenta para transferencias
                        </span>
                        <span className="block mt-1 text-xs text-on-surface-variant">
                          {session.transferAccount ? 'Cuenta configurada' : 'Opcional · agregar datos bancarios'}
                        </span>
                      </span>
                      <ChevronRight
                        className={`w-4 h-4 text-on-surface-variant transition-transform ${bankFieldsOpen ? 'rotate-90' : ''}`}
                      />
                    </button>
                    {bankFieldsOpen && (
                      <div id="transfer-account-fields" className="mt-3 flex flex-col gap-2.5">
                        <p className="text-xs text-on-surface-variant">
                          Estos datos solo se mostrarán al comprador durante el checkout si elige transferencia; no aparecen en tu perfil público.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={bankName}
                            onChange={(event) => setBankName(event.target.value)}
                            placeholder="Nombre del banco"
                            aria-label="Banco de la cuenta para transferencias"
                            className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                          />
                          <select
                            value={bankAccountType}
                            onChange={(event) => setBankAccountType(event.target.value as 'ahorro' | 'corriente')}
                            aria-label="Tipo de cuenta bancaria"
                            className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                          >
                            <option value="ahorro">Cuenta de ahorros</option>
                            <option value="corriente">Cuenta corriente</option>
                          </select>
                          <input
                            type="text"
                            value={bankAccountHolder}
                            onChange={(event) => setBankAccountHolder(event.target.value)}
                            placeholder="Titular de la cuenta"
                            aria-label="Titular de la cuenta bancaria"
                            autoComplete="off"
                            className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                          />
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={32}
                            value={bankAccountNumber}
                            onChange={(event) => setBankAccountNumber(event.target.value)}
                            placeholder="Número de cuenta"
                            aria-label="Número de cuenta para transferencias"
                            autoComplete="off"
                            className="h-10 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2.5 rounded-xl bg-surface-container text-on-surface text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-forest-green text-pure-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Guardar cambios</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="flex items-start gap-3 min-w-0 bg-surface-container-low/60 rounded-xl p-3">
                <BadgeCheck className="w-4 h-4 text-leaf-green mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-on-surface-variant">Nombre completo</dt>
                  <dd className="text-sm font-semibold text-on-surface mt-0.5 break-words">
                    {session.name}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3 min-w-0 bg-surface-container-low/60 rounded-xl p-3">
                <Phone className="w-4 h-4 text-leaf-green mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-on-surface-variant">Número de teléfono</dt>
                  <dd className="text-sm font-semibold text-on-surface mt-0.5 tabular-nums break-words">
                    {session.phone}
                  </dd>
                </div>
              </div>

              {isProducer && (
                <div className="flex items-start gap-3 min-w-0 bg-surface-container-low/60 rounded-xl p-3">
                  <Sprout className="w-4 h-4 text-leaf-green mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs text-on-surface-variant">Finca o parcela</dt>
                    <dd className="text-sm font-semibold text-on-surface mt-0.5 break-words">
                      {session.farmName || 'No registrada'}
                    </dd>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3 min-w-0 bg-surface-container-low/60 rounded-xl p-3">
                <MapPin className="w-4 h-4 text-leaf-green mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-on-surface-variant">Provincia y municipio</dt>
                  <dd className="text-sm font-semibold text-on-surface mt-0.5 break-words">
                    {session.location}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3 min-w-0 bg-surface-container-low/60 rounded-xl p-3 sm:col-span-2">
                <Mail className="w-4 h-4 text-leaf-green mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-on-surface-variant">Correo electrónico</dt>
                  <dd className="text-sm font-semibold text-on-surface mt-0.5 break-all">
                    {session.email}
                  </dd>
                </div>
              </div>
            </dl>

            {isProducer && (
              <div
                className={`rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  session.hasFreight
                    ? 'bg-light-green/40 border border-leaf-green/25'
                    : 'bg-surface-container-low border border-outline-variant/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      session.hasFreight
                        ? 'bg-forest-green text-pure-white'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    <Truck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs text-on-surface-variant">Servicio de flete</p>
                      <p className="text-sm font-headline font-bold text-on-surface">
                      {session.hasFreight
                        ? 'Sí tiene flete propio'
                        : session.usesThirdPartyFreight
                        ? 'Flete de tercero'
                        : 'No tiene flete'}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {session.hasFreight
                        ? session.freightNote || 'Disponible para envíos directos desde la finca'
                        : session.usesThirdPartyFreight
                        ? session.freightNote || 'Las entregas salen con transportistas externos'
                        : 'Los compradores retiran en la finca o puedes agregar un flete de tercero'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={startEditing}
                  className="text-xs font-semibold text-forest-green hover:underline self-start sm:self-center cursor-pointer shrink-0"
                >
                  Actualizar flete
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Buyer Quick Access Summary vs Producer Top-Selling Products */}
      {isProducer ? (
        <section className="bg-pure-white rounded-2xl p-5 md:p-6 shadow-[0_4px_12px_rgba(27,67,50,0.06)]">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-surface-container">
            <div>
              <h2 className="text-base font-headline font-bold text-on-surface flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-leaf-green" />
                <span>Productos que más vende</span>
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {session.farmName
                  ? `Cosechas con mayor demanda de ${session.farmName}`
                  : 'Cosechas destacadas asociadas a tu perfil'}
              </p>
            </div>
            {topSellingProducts.length > 0 && (
              <span className="text-xs font-semibold text-leaf-green tabular-nums">
                Top {topSellingProducts.length}
              </span>
            )}
          </div>

          {topSellingProducts.length === 0 ? (
            <div className="bg-surface-container-low rounded-xl p-6 text-center flex flex-col items-center gap-2.5">
              <Sprout className="w-8 h-8 text-leaf-green" />
              <p className="text-sm font-headline font-bold text-on-surface">
                Aún no tienes cosechas registradas en venta
              </p>
              <p className="text-xs text-on-surface-variant max-w-sm">
                Cuando publiques productos desde tu finca, aquí aparecerán los que mayor volumen de ventas acumulan.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('producer-publish')}
                className="mt-1 px-4 py-2 rounded-xl bg-primary text-pure-white text-xs font-semibold cursor-pointer"
              >
                Publicar mi primera cosecha
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {topSellingProducts.map(({ product, totalSold }, index) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onSelectProduct(product.id)}
                  className="flex items-center gap-3.5 p-3 rounded-xl bg-surface-container-low hover:bg-light-green/40 transition-colors text-left cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                    <MediaCard
                      imageUrl={product.imageUrl}
                      illustration={product.illustration}
                      alt={product.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-leaf-green tabular-nums">
                        #{index + 1} · {product.category}
                      </span>
                      <span className="text-xs font-bold text-primary tabular-nums">
                        {formatCurrencyCompact(product.price)} /{' '}
                        {product.unit === 'libra' ? 'lb' : product.unit}
                      </span>
                    </div>
                    <p className="text-sm font-headline font-bold text-on-surface truncate mt-0.5">
                      {product.name}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                      {totalSold} {product.unit} vendidas · {product.stock} disp.
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-pure-white rounded-2xl p-4 sm:p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] overflow-hidden">
          <div className="pb-3 mb-3 border-b border-surface-container">
            <h2 className="text-base font-headline font-bold text-on-surface">
              Actividad como comprador
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Accesos rápidos a tus pedidos, mensajes y favoritos
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('buyer-orders')}
              className="w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-light-green/40 transition-colors text-left flex items-center justify-between gap-3 min-w-0 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-forest-green text-pure-white flex items-center justify-center shrink-0">
                  <ReceiptText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-headline font-bold text-on-surface truncate">
                    Mis pedidos
                  </p>
                  <p className="text-xs text-on-surface-variant tabular-nums truncate">
                    {orders.length} {orders.length === 1 ? 'pedido activo' : 'pedidos'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0 sm:hidden" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-light-green/40 transition-colors text-left flex items-center justify-between gap-3 min-w-0 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-light-green text-forest-green flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-headline font-bold text-on-surface truncate">
                    Mensajes
                  </p>
                  <p className="text-xs text-on-surface-variant tabular-nums truncate">
                    {unreadMessagesCount > 0 ? `${unreadMessagesCount} nuevos` : 'Chat directo'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0 sm:hidden" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('favorites')}
              className="w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-light-green/40 transition-colors text-left flex items-center justify-between gap-3 min-w-0 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-warm-orange/15 text-warm-orange flex items-center justify-center shrink-0">
                  <Heart className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-headline font-bold text-on-surface truncate">
                    Favoritos
                  </p>
                  <p className="text-xs text-on-surface-variant tabular-nums truncate">
                    {favoritesCount} {favoritesCount === 1 ? 'guardado' : 'guardados'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0 sm:hidden" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

