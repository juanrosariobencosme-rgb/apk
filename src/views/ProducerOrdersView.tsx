import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  CheckCircle2,
  Eye,
  FileText,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Search,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { Driver, Order, OrderStatus, PaymentMethod } from '../types';
import { formatCurrencyCompact } from '../utils/format';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import { countActiveDriverTrips, MAX_ACTIVE_TRIPS_PER_DRIVER } from '../utils/drivers';

interface ProducerOrdersViewProps {
  orders: Order[];
  drivers?: Driver[];
  onAdvanceOrderStatus: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
  onChatWithBuyer: (order: Order) => void;
  onTrackOrder: (orderId: string) => void;
  onUpdateTracking: (orderId: string, tracking: NonNullable<Order['tracking']>) => Promise<void>;
  onGoToProfile: () => void;
  onViewInvoice?: (order: Order) => void;
}

const TABS: { id: OrderStatus; label: string }[] = [
  { id: 'nuevo', label: 'Nuevos' },
  { id: 'preparacion', label: 'En preparación' },
  { id: 'enviado', label: 'Enviados' },
  { id: 'completado', label: 'Completados' },
  { id: 'cancelado', label: 'Cancelados' },
];

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  contra_entrega: 'Contra entrega',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  credito: 'A crédito',
};

const DRIVER_WAIT_CHECKPOINT = 'Pedido en espera de un conductor disponible';

function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? `1${digits}` : digits}`;
}

export const ProducerOrdersView: React.FC<ProducerOrdersViewProps> = ({
  orders,
  drivers = [],
  onAdvanceOrderStatus,
  onChatWithBuyer,
  onTrackOrder,
  onUpdateTracking,
  onGoToProfile,
  onViewInvoice,
}) => {
  const [activeTab, setActiveTab] = useState<OrderStatus>('nuevo');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [sharingOrderId, setSharingOrderId] = useState<string | null>(null);
  const [locationError, setLocationError] = useState('');
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [orderActionError, setOrderActionError] = useState('');
  const [actionErrorOrderId, setActionErrorOrderId] = useState<string | null>(null);
  const stopWatchingRef = useRef<(() => void) | null>(null);
  const lastLocationSentAtRef = useRef(0);
  const latestOrdersRef = useRef(orders);
  latestOrdersRef.current = orders;

  useEffect(() => {
    if (!sharingOrderId) return;
    setLocationError('');
    let cancelled = false;
    const handleCoordinates = (latitude: number, longitude: number) => {
        const now = Date.now();
        if (now - lastLocationSentAtRef.current < 5000) return;
        lastLocationSentAtRef.current = now;
        const order = latestOrdersRef.current.find(
          (entry) => entry.id === sharingOrderId
        );
        if (!order?.tracking) return;

        const currentCoords = { lat: latitude, lng: longitude };
        const distanceBetween = (
          first: { lat: number; lng: number },
          second: { lat: number; lng: number }
        ) => {
          const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
          const latitudeDelta = toRadians(second.lat - first.lat);
          const longitudeDelta = toRadians(second.lng - first.lng);
          const value =
            Math.sin(latitudeDelta / 2) ** 2 +
            Math.cos(toRadians(first.lat)) *
              Math.cos(toRadians(second.lat)) *
              Math.sin(longitudeDelta / 2) ** 2;
          return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
        };
        const fullDistance = distanceBetween(
          order.tracking.originCoords,
          order.tracking.destinationCoords
        );
        const remainingDistance = distanceBetween(
          currentCoords,
          order.tracking.destinationCoords
        );
        const progressPercent =
          fullDistance > 0
            ? Math.max(
                order.tracking.progressPercent,
                Math.min(
                  99,
                  Math.round(((fullDistance - remainingDistance) / fullDistance) * 100)
                )
              )
            : order.tracking.progressPercent;
        const updatedAt = new Date().toLocaleTimeString('es-DO', {
          hour: 'numeric',
          minute: '2-digit',
        });

        void onUpdateTracking(order.id, {
          ...order.tracking,
          currentCoords,
          progressPercent,
          distanceKm: Number(remainingDistance.toFixed(1)),
          etaMinutes: Math.max(2, Math.round((remainingDistance / 35) * 60)),
          currentCheckpoint: 'Ubicación GPS compartida por el productor',
          updatedAt,
        }).catch((error: unknown) => {
          setLocationError(
            error instanceof Error
              ? error.message
              : 'No se pudo guardar la ubicación compartida.'
          );
        });
    };
    const showLocationError = (message?: string) => {
      setLocationError(
        message || 'No se pudo obtener la ubicación GPS. Comprueba la señal y vuelve a intentarlo.'
      );
      setSharingOrderId(null);
    };

    const startWatching = async () => {
      const options = {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      };

      if (Capacitor.isNativePlatform()) {
        const permissions = await Geolocation.checkPermissions();
        const granted =
          permissions.location === 'granted' ||
          permissions.coarseLocation === 'granted';
        const finalPermissions = granted
          ? permissions
          : await Geolocation.requestPermissions({ permissions: ['location'] });
        if (
          finalPermissions.location !== 'granted' &&
          finalPermissions.coarseLocation !== 'granted'
        ) {
          showLocationError('Permite el acceso a la ubicación para compartir el recorrido.');
          return;
        }

        const watchId = await Geolocation.watchPosition(
          options,
          (position, error) => {
            if (error) {
              showLocationError(error.message);
              return;
            }
            if (position) {
              handleCoordinates(
                position.coords.latitude,
                position.coords.longitude
              );
            }
          }
        );
        const stopWatching = () => {
          void Geolocation.clearWatch({ id: watchId });
        };
        if (cancelled) {
          stopWatching();
        } else {
          stopWatchingRef.current = stopWatching;
        }
        return;
      }

      if (!navigator.geolocation) {
        showLocationError('Este dispositivo no permite compartir ubicación GPS.');
        return;
      }

      const watchId = navigator.geolocation.watchPosition(
        ({ coords }) => handleCoordinates(coords.latitude, coords.longitude),
        (error) =>
          showLocationError(
            error.code === error.PERMISSION_DENIED
              ? 'Permite el acceso a la ubicación para compartir el recorrido.'
              : undefined
          ),
        options
      );
      const stopWatching = () => navigator.geolocation.clearWatch(watchId);
      if (cancelled) {
        stopWatching();
      } else {
        stopWatchingRef.current = stopWatching;
      }
    };

    startWatching().catch((error: unknown) => {
      showLocationError(
        error instanceof Error
          ? error.message
          : 'No se pudo activar el GPS en este dispositivo.'
      );
    });

    return () => {
      cancelled = true;
      stopWatchingRef.current?.();
      stopWatchingRef.current = null;
    };
  }, [sharingOrderId, onUpdateTracking]);

  const counts = useMemo(() => {
    return {
      nuevo: orders.filter((o) => o.status === 'nuevo').length,
      preparacion: orders.filter((o) => o.status === 'preparacion').length,
      enviado: orders.filter((o) => o.status === 'enviado').length,
      completado: orders.filter((o) => o.status === 'completado').length,
      cancelado: orders.filter((o) => o.status === 'cancelado').length,
    };
  }, [orders]);

  const activeTotal = counts.nuevo + counts.preparacion + counts.enviado;
  const registeredDrivers = drivers.filter((driver) => driver.name.trim() && driver.phone.trim());
  const getAssignedDriver = (order: Order) =>
    registeredDrivers.find((driver) => driver.phone === order.tracking?.driverPhone);

  const getDriverTripCount = (order: Order, driverPhone: string) =>
    countActiveDriverTrips(orders, driverPhone, order.id);

  const hasAvailableDriver = (order: Order) =>
    registeredDrivers.some(
      (driver) => getDriverTripCount(order, driver.phone) < MAX_ACTIVE_TRIPS_PER_DRIVER
    );

  const isAssignedDriverOverCapacity = (order: Order) =>
    Boolean(
      order.tracking?.driverPhone &&
      getDriverTripCount(order, order.tracking.driverPhone) >= MAX_ACTIVE_TRIPS_PER_DRIVER
    );

  const assignDriver = async (order: Order, phone: string) => {
    if (!order.tracking || order.status !== 'nuevo') return;
    if (order.tracking.driverPhone) {
      setOrderActionError('El conductor asignado no se puede cambiar.');
      setActionErrorOrderId(order.id);
      return;
    }
    const driver = registeredDrivers.find((entry) => entry.phone === phone);
    if (!driver) return;
    if (getDriverTripCount(order, driver.phone) >= MAX_ACTIVE_TRIPS_PER_DRIVER) {
      setOrderActionError(
        `Este conductor ya tiene ${MAX_ACTIVE_TRIPS_PER_DRIVER} viajes activos. Selecciona uno que todavía no llegue al límite.`
      );
      setActionErrorOrderId(order.id);
      return;
    }
    setPendingOrderId(order.id);
    setOrderActionError('');
    setActionErrorOrderId(null);
    try {
      await onUpdateTracking(order.id, {
        ...order.tracking,
        driverName: driver?.name || '',
        driverPhone: driver?.phone || '',
        driverRelationship: driver?.relationship || 'producer',
        vehicleLabel: driver
          ? driver.relationship === 'third_party'
            ? 'Transportista externo'
            : 'Conductor de la finca'
          : 'Conductor pendiente de confirmar',
        currentCheckpoint: driver
          ? `Conductor asignado: ${driver.name}`
          : 'Esperando asignación de conductor',
        updatedAt: new Date().toISOString(),
      });
    } catch (error: unknown) {
      setOrderActionError(error instanceof Error ? error.message : 'No se pudo asignar el conductor.');
      setActionErrorOrderId(order.id);
    } finally {
      setPendingOrderId(null);
    }
  };

  const putOrderOnDriverWait = async (order: Order) => {
    if (!order.tracking || order.status !== 'nuevo' || order.tracking.driverPhone) return;
    setPendingOrderId(order.id);
    setOrderActionError('');
    setActionErrorOrderId(null);
    try {
      await onUpdateTracking(order.id, {
        ...order.tracking,
        driverName: '',
        driverPhone: '',
        currentCheckpoint: DRIVER_WAIT_CHECKPOINT,
        updatedAt: new Date().toISOString(),
      });
    } catch (error: unknown) {
      setOrderActionError(
        error instanceof Error ? error.message : 'No se pudo poner el pedido en espera.'
      );
      setActionErrorOrderId(order.id);
    } finally {
      setPendingOrderId(null);
    }
  };

  const advanceOrder = async (orderId: string, nextStatus: OrderStatus) => {
    setPendingOrderId(orderId);
    setOrderActionError('');
    setActionErrorOrderId(null);
    try {
      await onAdvanceOrderStatus(orderId, nextStatus);
    } catch (error: unknown) {
      setOrderActionError(error instanceof Error ? error.message : 'No se pudo actualizar el pedido.');
      setActionErrorOrderId(orderId);
    } finally {
      setPendingOrderId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === activeTab)
      .filter((o) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          o.buyerName.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q) ||
          o.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      });
  }, [orders, activeTab, search]);

  const getNextAction = (status: OrderStatus): { label: string; next: OrderStatus } | null => {
    if (status === 'nuevo') return { label: 'Aceptar pedido', next: 'preparacion' };
    if (status === 'preparacion') return { label: 'Marcar enviado', next: 'enviado' };
    if (status === 'enviado') return { label: 'Completar entrega', next: 'completado' };
    return null;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Active Counter */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Pedidos Recibidos
          </h1>
          <p className="text-xs md:text-sm text-on-surface-variant">
            Gestiona y da seguimiento a las ventas de tu finca
          </p>
        </div>
        <span className="text-xs font-semibold text-leaf-green tabular-nums shrink-0">
          {activeTotal} pedidos activos
        </span>
      </div>

      {/* Horizontal Status Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = counts[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full font-headline text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-primary text-pure-white shadow-xs'
                  : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-variant'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                  isActive
                    ? tab.id === 'nuevo'
                      ? 'bg-warm-orange text-pure-white'
                      : 'bg-pure-white/20 text-pure-white'
                    : 'bg-surface-variant text-on-surface'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick Search */}
      {locationError && (
        <p role="alert" className="rounded-xl bg-error-container px-3.5 py-2.5 text-xs text-on-error-container">
          {locationError}
        </p>
      )}
      <div className="relative">
        <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por comprador o # de pedido..."
          className="w-full h-11 pl-10 pr-4 rounded-xl bg-surface-container-low text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-surface-container-low rounded-2xl p-10 text-center text-sm text-on-surface-variant">
          No hay pedidos en esta etapa actualmente.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredOrders.map((order) => {
            const nextAction = getNextAction(order.status);
            return (
              <article
                key={order.id}
                className="bg-pure-white rounded-2xl p-4 md:p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col justify-between gap-4"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-surface-container">
                  <div>
                    <span className="font-mono font-bold text-sm text-primary">
                      #{order.id}
                    </span>
                    <p className="text-xs text-on-surface-variant">
                      {order.createdAtLabel}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      order.status === 'nuevo'
                        ? 'bg-light-green text-leaf-green'
                        : order.status === 'preparacion'
                        ? 'bg-secondary-fixed text-on-secondary-fixed'
                        : order.status === 'enviado'
                        ? 'bg-warm-orange/15 text-warm-orange'
                        : order.status === 'cancelado'
                        ? 'bg-error-container text-error'
                        : 'bg-surface-container-high text-on-surface'
                    }`}
                  >
                    {TABS.find((t) => t.id === order.status)?.label}
                  </span>
                </div>

                {/* Buyer Box */}
                <div className="flex items-center justify-between bg-surface-container-low p-3 rounded-xl gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {order.buyerAvatarUrl ? (
                      <img
                        src={order.buyerAvatarUrl}
                        alt={`Perfil de ${order.buyerName}`}
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-headline font-bold text-xs shrink-0">
                        {order.buyerInitials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-headline font-bold text-on-surface truncate">
                        {order.buyerName}
                      </p>
                      <p className="text-xs text-on-surface-variant flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-leaf-green shrink-0" />
                        <span className="truncate">{order.buyerAddress}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onChatWithBuyer(order)}
                      aria-label={`Chatear con ${order.buyerName}`}
                      className="w-9 h-9 rounded-full bg-light-green text-forest-green flex items-center justify-center hover:bg-secondary-container transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <a
                      href={`tel:${order.buyerPhone}`}
                      aria-label={`Llamar a ${order.buyerName}`}
                      className="w-9 h-9 rounded-full bg-primary text-pure-white flex items-center justify-center hover:bg-primary-container transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    <a
                      href={whatsappUrl(order.buyerPhone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Escribir por WhatsApp a ${order.buyerName}`}
                      className="w-9 h-9 rounded-full bg-light-green text-forest-green flex items-center justify-center hover:bg-secondary-container transition-colors"
                    >
                      <WhatsAppIcon className="w-4 h-4" />
                    </a>
                  </div>
                </div>

                {order.deliveryMethod === 'domicilio' &&
                  order.status !== 'cancelado' &&
                  order.status !== 'completado' && (
                  <section className="rounded-xl border border-leaf-green/25 bg-light-green/35 p-3.5 flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-forest-green" />
                      <h3 className="text-sm font-semibold text-forest-green">
                        Conductor de este pedido
                      </h3>
                    </div>
                    {order.status !== 'nuevo' ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-on-surface">
                            {getAssignedDriver(order)?.name || order.tracking?.driverName || 'Sin asignar'}
                          </span>
                          <span className="text-sm text-on-surface-variant">
                            {getAssignedDriver(order)?.phone || order.tracking?.driverPhone || ''}
                          </span>
                          {getAssignedDriver(order)?.cedula && (
                            <span className="text-xs text-on-surface-variant">
                              Cédula: {getAssignedDriver(order)?.cedula}
                            </span>
                          )}
                          <span className="text-xs text-on-surface-variant">
                            La asignación queda bloqueada después de aceptar el pedido.
                          </span>
                        </div>
                    ) : order.tracking?.driverPhone ? (
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-on-surface">
                          {getAssignedDriver(order)?.name || order.tracking.driverName || 'Conductor asignado'}
                        </span>
                        <span className="text-sm text-on-surface-variant">
                          {getAssignedDriver(order)?.phone || order.tracking.driverPhone}
                        </span>
                        <span className="text-xs text-on-surface-variant">
                          La asignación no se puede cambiar.
                        </span>
                      </div>
                    ) : order.tracking && registeredDrivers.length > 0 ? (
                      <>
                        <p className="text-xs text-on-surface-variant">
                          {order.tracking.currentCheckpoint === DRIVER_WAIT_CHECKPOINT
                            ? 'Este pedido está en espera de un conductor.'
                            : 'Este pedido todavía no tiene conductor asignado.'}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          Cada conductor puede recibir hasta {MAX_ACTIVE_TRIPS_PER_DRIVER} viajes activos. Solo puedes elegir los que no llegaron a ese límite.
                        </p>
                        <label className="flex flex-col gap-1 text-xs font-semibold text-on-surface">
                          Selecciona un conductor disponible
                          <select
                            value=""
                            disabled={pendingOrderId === order.id}
                            onChange={(event) => void assignDriver(order, event.target.value)}
                            className="h-11 px-3 rounded-xl bg-pure-white text-sm font-normal border border-outline-variant/40"
                          >
                            <option value="">Selecciona un conductor</option>
                            {registeredDrivers.map((driver) => {
                              const trips = getDriverTripCount(order, driver.phone);
                              const atLimit = trips >= MAX_ACTIVE_TRIPS_PER_DRIVER;
                              return (
                                <option
                                  key={driver.id}
                                  value={driver.phone}
                                  disabled={atLimit}
                                >
                                  {driver.name} · {trips}/{MAX_ACTIVE_TRIPS_PER_DRIVER} viajes
                                  {driver.relationship === 'third_party' ? ' · Flete de tercero' : ''}
                                  {atLimit ? ' · límite alcanzado' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </label>
                        {!hasAvailableDriver(order) && (
                          <div className="flex flex-col gap-2">
                            <p className="text-xs text-amber-900">
                              Todos tus conductores tienen {MAX_ACTIVE_TRIPS_PER_DRIVER} viajes activos. Pon este pedido en espera hasta que haya uno disponible.
                            </p>
                            <button
                              type="button"
                              disabled={pendingOrderId === order.id}
                              onClick={() => void putOrderOnDriverWait(order)}
                              className="self-start rounded-lg bg-forest-green px-3 py-2 text-xs font-semibold text-pure-white cursor-pointer disabled:opacity-50"
                            >
                              {pendingOrderId === order.id ? 'Guardando…' : 'Poner en espera de un conductor'}
                            </button>
                          </div>
                        )}
                      </>
                    ) : registeredDrivers.length === 0 ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <p className="text-xs text-on-surface-variant">
                          No tienes conductores registrados para asignar este pedido.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={pendingOrderId === order.id}
                            onClick={() => void putOrderOnDriverWait(order)}
                            className="self-start rounded-lg bg-forest-green px-3 py-2 text-xs font-semibold text-pure-white cursor-pointer disabled:opacity-50"
                          >
                            {pendingOrderId === order.id ? 'Guardando…' : 'Poner en espera de un conductor'}
                          </button>
                          <button
                            type="button"
                            onClick={onGoToProfile}
                            className="self-start rounded-lg bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface cursor-pointer"
                          >
                            Registrar conductor
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-error">
                        No se puede asignar el conductor porque este pedido no tiene datos de seguimiento.
                      </p>
                    )}
                  </section>
                )}

                {/* Items */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Productos solicitados:
                  </span>
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.id}-item-${idx}`}
                      className="flex justify-between items-center text-sm text-on-surface tabular-nums"
                    >
                      <span className="truncate pr-2">
                        {item.quantity} {item.unit} de {item.productName}
                      </span>
                      <span className="font-semibold shrink-0">
                        {formatCurrencyCompact(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Delivery & Total */}
                <div className="flex items-center justify-between pt-3 border-t border-surface-container">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                      {order.deliveryMethod === 'domicilio' ? (
                        <>
                          <Truck className="w-4 h-4 text-leaf-green" />
                          <span>Envío a domicilio</span>
                        </>
                      ) : (
                        <>
                          <Store className="w-4 h-4 text-warm-orange" />
                          <span>Retiro en finca</span>
                        </>
                      )}
                    </div>
                    {onViewInvoice && (
                      <button
                        type="button"
                        onClick={() => onViewInvoice(order)}
                        className="px-2 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Ver y descargar factura oficial"
                      >
                        <FileText className="w-3.5 h-3.5 text-forest-green" />
                        <span>Factura</span>
                      </button>
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-xs text-on-surface-variant block">Total</span>
                    <span className="text-lg font-headline font-bold text-primary">
                      {formatCurrencyCompact(order.total)}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Método de pago: <span className="font-semibold text-on-surface">{PAYMENT_LABELS[order.paymentMethod]}</span>
                  {order.paymentMethod === 'transferencia' || order.paymentMethod === 'tarjeta'
                    ? ' · Coordinar el cobro con el comprador'
                    : ''}
                </p>

                {/* Actions */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="h-10 rounded-xl bg-surface-container text-on-surface text-xs font-semibold flex items-center justify-center gap-1 hover:bg-surface-variant transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Detalles</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTrackOrder(order.id)}
                    className="h-10 rounded-xl bg-light-green/75 text-forest-green text-xs font-semibold flex items-center justify-center gap-1 hover:bg-light-green transition-colors cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Ruta</span>
                  </button>

                  {nextAction ? (
                    <button
                      type="button"
                      disabled={
                        pendingOrderId === order.id ||
                        (nextAction.next === 'preparacion' &&
                          order.deliveryMethod === 'domicilio' &&
                          (
                            (!getAssignedDriver(order) && !order.tracking?.driverPhone) ||
                            isAssignedDriverOverCapacity(order)
                          ))
                      }
                      onClick={() => void advanceOrder(order.id, nextAction.next)}
                      className="h-11 rounded-xl bg-primary text-pure-white text-sm font-semibold flex items-center justify-center gap-1 hover:bg-primary-container transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{pendingOrderId === order.id ? 'Guardando…' : order.status === 'nuevo' ? 'Aceptar' : order.status === 'preparacion' ? 'Enviar' : 'Completar'}</span>
                    </button>
                  ) : (
                    <div className="h-10 rounded-xl bg-light-green/60 text-leaf-green text-xs font-semibold flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{order.status === 'cancelado' ? 'Cancelado' : 'Listo'}</span>
                    </div>
                  )}
                </div>
                {orderActionError && actionErrorOrderId === order.id && (
                  <p role="alert" className="text-sm text-error">{orderActionError}</p>
                )}
                {order.status === 'enviado' && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocationError('');
                      setSharingOrderId((current) =>
                        current === order.id ? null : order.id
                      );
                    }}
                    className={`h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      sharingOrderId === order.id
                        ? 'bg-warm-orange/15 text-warm-orange'
                        : 'bg-surface-container text-forest-green hover:bg-light-green'
                    }`}
                  >
                    <LocateFixed className="w-4 h-4" />
                    {sharingOrderId === order.id
                      ? 'Dejar de compartir ubicación'
                      : 'Compartir ubicación GPS'}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Order Details Modal / Bottom Sheet */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-pure-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="w-10 h-1.5 bg-outline-variant/50 rounded-full mx-auto -mt-1 sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-sm font-bold text-primary">
                  #{selectedOrder.id}
                </span>
                <h2 className="text-lg font-headline font-bold text-on-surface">
                  Detalle del Pedido
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-surface-container-low p-3.5 rounded-xl text-sm space-y-1">
              <p className="font-bold text-on-surface">{selectedOrder.buyerName}</p>
              <p className="text-xs text-on-surface-variant">
                Tel: {selectedOrder.buyerPhone}
              </p>
              <p className="text-xs text-on-surface-variant">
                {selectedOrder.buyerAddress} · {selectedOrder.municipality},{' '}
                {selectedOrder.province}
              </p>
              <p className="text-xs text-on-surface-variant">
                Pago: {PAYMENT_LABELS[selectedOrder.paymentMethod]}
              </p>
              {selectedOrder.referencePoint && (
                <p className="text-xs text-leaf-green">
                  Ref: {selectedOrder.referencePoint}
                </p>
              )}
            </div>

            <div className="space-y-2 text-sm tabular-nums">
              {selectedOrder.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {it.quantity} {it.unit} · {it.productName}
                  </span>
                  <span className="font-semibold">
                    {formatCurrencyCompact(it.subtotal)}
                  </span>
                </div>
              ))}
              <div className="h-px bg-surface-container my-2" />
              <div className="flex justify-between font-headline font-bold text-base text-primary">
                <span>Total</span>
                <span>{formatCurrencyCompact(selectedOrder.total)}</span>
              </div>
            </div>

            {onViewInvoice && (
              <button
                type="button"
                onClick={() => onViewInvoice(selectedOrder)}
                className="w-full h-11 rounded-xl bg-forest-green hover:bg-forest-green/90 text-pure-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
              >
                <FileText className="w-4 h-4" />
                <span>Ver y Descargar Factura Oficial</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="w-full h-11 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-sm font-semibold cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
