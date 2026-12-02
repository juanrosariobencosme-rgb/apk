import React from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Truck,
} from 'lucide-react';
import { FreeRouteMap } from '../components/FreeRouteMap';
import { Order, OrderStatus, Producer } from '../types';
import { formatCurrency } from '../utils/format';
import { WhatsAppIcon } from '../components/WhatsAppIcon';

interface OrderTrackingViewProps {
  order: Order;
  producer?: Producer;
  onOpenChat: (order: Order) => void;
}

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  order,
  producer,
  onOpenChat,
}) => {
  const tracking = order.tracking;
  const producerDigits = producer?.phone.replace(/\D/g, '') || '';
  const producerWhatsappUrl = producerDigits
    ? `https://wa.me/${producerDigits.length === 10 ? `1${producerDigits}` : producerDigits}`
    : '';
  if (!tracking) {
    return (
      <div className="rounded-2xl bg-surface-container-low p-8 text-center">
        <h1 className="text-xl font-headline font-bold text-on-surface">
          Seguimiento del pedido #{order.id}
        </h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          El productor todavía no ha compartido información de ubicación para este pedido.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => onOpenChat(order)}
            aria-label="Abrir chat con el productor"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-pure-white cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            Contactar al productor
          </button>
          {producer?.phone && (
            <>
              <a href={`tel:${producer.phone}`} className="rounded-xl bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface">
                Llamar a la finca
              </a>
              <a href={producerWhatsappUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-light-green px-4 py-2 text-sm font-semibold text-forest-green">
                WhatsApp
              </a>
            </>
          )}
        </div>
      </div>
    );
  }

  const isDelivered = order.status === 'completado';
  const isInTransit = order.status === 'enviado' && tracking.progressPercent > 0;
  const hasRoute = (isInTransit || isDelivered) && tracking.progressPercent > 0;
  const liveEtaMinutes = isDelivered ? 0 : isInTransit ? tracking.etaMinutes : null;
  const arrivalTimeLabel =
    liveEtaMinutes === null
      ? 'Pendiente de salida'
      : liveEtaMinutes === 0
      ? 'Entregado'
      : new Date(Date.now() + liveEtaMinutes * 60000).toLocaleTimeString('es-DO', {
          hour: 'numeric',
          minute: '2-digit',
        });
  const updatedAtDate = new Date(tracking.updatedAt);
  const updatedAtLabel = Number.isNaN(updatedAtDate.getTime())
    ? tracking.updatedAt
    : updatedAtDate.toLocaleString('es-DO');
  const currentPosition = tracking.currentCoords;
  const driverDigits = tracking.driverPhone.replace(/\D/g, '');
  const driverWhatsappUrl = driverDigits
    ? `https://wa.me/${driverDigits.length === 10 ? `1${driverDigits}` : driverDigits}`
    : '';

  const steps: { id: OrderStatus; label: string; sub: string }[] = [
    { id: 'nuevo', label: 'Pedido confirmado', sub: 'Recibido por la finca' },
    { id: 'preparacion', label: 'Cosecha y empaque', sub: 'Seleccionado fresco del día' },
    { id: 'enviado', label: 'En camino hacia ti', sub: 'Flete en ruta activa' },
    { id: 'completado', label: 'Entregado', sub: 'Recibido en tu dirección' },
  ];

  const activeStepIdx = steps.findIndex((s) => s.id === order.status);

  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Top summary bar */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-primary bg-light-green px-2.5 py-0.5 rounded-md">
            #{order.id}
          </span>
          <span className="text-xs font-medium text-on-surface-variant">
            Actualizado {updatedAtLabel}
          </span>
        </div>
        <h1 className="text-xl font-headline font-bold text-on-surface mt-0.5">
          {isDelivered
            ? '¡Pedido entregado en tu destino!'
            : isInTransit
            ? `Llega en ${tracking.etaMinutes} min · ${arrivalTimeLabel}`
            : 'Esperando la salida del productor'}
        </h1>
      </div>

      {/* Uber-style Responsive Split: Live Map + Driver Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Interactive Google Map */}
        <div className="lg:col-span-7 relative rounded-2xl overflow-hidden shadow-[0_6px_20px_rgba(27,67,50,0.1)] bg-surface-container border border-outline-variant/30">
          {hasRoute ? (
            <div className="w-full h-[300px] sm:h-[380px] lg:h-[460px]">
              <FreeRouteMap
                origin={tracking.originCoords}
                destination={tracking.destinationCoords}
                currentPosition={currentPosition}
                originName={tracking.originName}
                destinationLabel={`${order.municipality}, ${order.province}`}
                progressPercent={tracking.progressPercent}
              />
            </div>
          ) : (
            <div className="min-h-[300px] sm:min-h-[380px] lg:min-h-[460px] p-8 flex flex-col items-center justify-center text-center">
              <Navigation className="w-10 h-10 text-outline mb-3" />
              <p className="text-sm font-semibold text-on-surface">
                El mapa aparecerá cuando el pedido esté en ruta
              </p>
              <p className="mt-1 max-w-xs text-xs text-on-surface-variant">
                El productor todavía no ha compartido una ubicación GPS para este pedido.
              </p>
            </div>
          )}

          {hasRoute && (
            <>
              <div className="absolute top-3.5 left-3.5 right-3.5 bg-pure-white/95 backdrop-blur-md rounded-xl p-3.5 shadow-lg border border-outline-variant/25 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-forest-green text-pure-white flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-leaf-green truncate">
                      {tracking.currentCheckpoint}
                    </p>
                    <p className="text-sm font-headline font-bold text-on-surface tabular-nums">
                      {isDelivered
                        ? 'Entrega completada'
                        : `${tracking.etaMinutes} min estimados · ${tracking.distanceKm} km restantes`}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-headline font-bold text-forest-green bg-light-green px-2.5 py-1 rounded-md tabular-nums shrink-0">
                  {tracking.progressPercent}%
                </span>
              </div>

              <div className="bg-pure-white p-3.5 border-t border-surface-container flex items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="h-2 w-full rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-forest-green rounded-full transition-all duration-500"
                      style={{ width: `${tracking.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-on-surface-variant mt-1.5">
                    <span className="truncate">{tracking.originLocation}</span>
                    <span className="truncate font-semibold text-on-surface">
                      {order.municipality}, {order.province}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] text-on-surface-variant whitespace-nowrap">
                  Ubicación compartida por el productor
                </span>
              </div>
            </>
          )}
        </div>

        {/* Driver Card, Timeline & Order Summary */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Driver & Vehicle Card */}
          <section className="bg-pure-white rounded-2xl p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full bg-forest-green text-pure-white flex items-center justify-center shrink-0">
                  <Truck className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant">Unidad de entrega</p>
                  <h2 className="text-sm md:text-base font-headline font-bold text-on-surface truncate">
                    {tracking.driverName || 'Sin asignar'}
                  </h2>
                  <p className="text-xs text-leaf-green font-medium truncate">
                    {tracking.vehicleLabel || 'Información de entrega pendiente'}
                  </p>
                </div>
              </div>
            </div>

            {tracking.driverPhone && (
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:${tracking.driverPhone}`}
                  aria-label={`Llamar a ${tracking.driverName || 'el conductor'}`}
                  className="h-11 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                >
                  <Phone className="w-4 h-4 text-forest-green" />
                  <span>Llamar</span>
                </a>
                <a
                  href={driverWhatsappUrl}
                  aria-label={`Contactar por WhatsApp a ${tracking.driverName || 'el conductor'}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-xl bg-light-green hover:bg-light-green/80 text-forest-green text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>
              </div>
            )}

            {producer?.phone && (
              <div className="pt-3 border-t border-surface-container">
                <p className="text-xs font-semibold text-on-surface mb-2">Contactar a la finca</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenChat(order)}
                    aria-label="Chatear con la finca"
                    className="h-10 rounded-xl bg-primary text-pure-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Chat
                  </button>
                  <a href={`tel:${producer.phone}`} className="h-10 rounded-xl bg-surface-container text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5">
                    <Phone className="w-4 h-4 text-forest-green" />
                    Llamar
                  </a>
                  <a href={producerWhatsappUrl} target="_blank" rel="noopener noreferrer" className="h-10 rounded-xl bg-light-green text-forest-green text-xs font-semibold flex items-center justify-center gap-1.5">
                    <WhatsAppIcon className="w-4 h-4" />
                    WhatsApp
                  </a>
                </div>
              </div>
            )}
          </section>

          {/* 4-Step Live Status Timeline */}
          <section className="bg-pure-white rounded-2xl p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)]">
            <h3 className="text-sm font-headline font-bold text-on-surface mb-4">
              Estado del envío en tiempo real
            </h3>
            <div className="flex flex-col gap-3.5">
              {steps.map((step, idx) => {
                const isDone = idx <= activeStepIdx;
                const isCurrent = idx === activeStepIdx;
                return (
                  <div key={step.id} className="flex items-start gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        isDone
                          ? 'bg-forest-green text-pure-white'
                          : 'bg-surface-container text-outline'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold ${
                          isCurrent
                            ? 'text-forest-green'
                            : isDone
                            ? 'text-on-surface'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="text-xs text-on-surface-variant">{step.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Destination & Items */}
          <section className="bg-pure-white rounded-2xl p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-3">
            <div className="flex items-start gap-2.5 text-xs text-on-surface-variant pb-3 border-b border-surface-container">
              <MapPin className="w-4 h-4 text-leaf-green shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-on-surface">
                  {order.buyerAddress}
                </p>
                <p>
                  {order.municipality}, {order.province}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface-variant flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-leaf-green" />
                Productos en camino
              </span>
              {order.items.map((item, idx) => (
                <div
                  key={`${order.id}-${idx}`}
                  className="flex justify-between text-xs md:text-sm tabular-nums"
                >
                  <span className="text-on-surface truncate">
                    {item.quantity} {item.unit} · {item.productName}
                  </span>
                  <span className="font-semibold text-on-surface shrink-0 ml-2">
                    {formatCurrency(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2.5 border-t border-surface-container flex items-center justify-between tabular-nums">
              <span className="text-xs text-on-surface-variant">Total del pedido</span>
              <span className="text-base font-headline font-bold text-primary">
                {formatCurrency(order.total)}
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
