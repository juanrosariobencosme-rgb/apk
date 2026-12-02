import React from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Leaf,
  Navigation,
  ReceiptText,
  Store,
  Truck,
} from 'lucide-react';
import { Order } from '../types';
import { formatCurrency } from '../utils/format';
import { MediaCard } from '../components/MediaCard';

interface OrderSuccessViewProps {
  order: Order;
  orderCount?: number;
  totalAmount?: number;
  onTrackOrder: (orderId: string) => void;
  onViewOrders: () => void;
  onContinueShopping: () => void;
  onViewInvoice?: (order: Order) => void;
}

export const OrderSuccessView: React.FC<OrderSuccessViewProps> = ({
  order,
  orderCount = 1,
  totalAmount,
  onTrackOrder,
  onViewOrders,
  onContinueShopping,
  onViewInvoice,
}) => {
  const paymentText =
    order.paymentMethod === 'tarjeta'
      ? 'Tarjeta (cobro por coordinar con el productor)'
      : order.paymentMethod === 'transferencia'
      ? 'Transferencia bancaria (datos por coordinar)'
      : order.paymentMethod === 'credito'
      ? 'Pago a crédito acordado con el productor'
      : 'Pago contra entrega';

  return (
    <div className="max-w-lg mx-auto flex flex-col items-center py-4 md:py-8 gap-6">
      {/* Celebratory Checkmark */}
      <div className="relative flex items-center justify-center mt-2">
        <div className="w-24 h-24 rounded-full bg-light-green/70 flex items-center justify-center">
          <div className="w-18 h-18 rounded-full bg-forest-green flex items-center justify-center shadow-lg">
            <CheckCircle2 className="w-10 h-10 text-pure-white" />
          </div>
        </div>
      </div>

      {/* Main Message & Order ID */}
      <div className="flex flex-col items-center text-center gap-1.5">
        <span className="font-mono text-xs font-semibold tracking-wider text-on-primary-fixed bg-primary-fixed px-3 py-1 rounded-md">
          #{order.id}
        </span>
        <h1 className="text-2xl font-headline font-bold text-forest-green mt-1">
          {orderCount > 1
            ? '¡Tus pedidos han sido realizados!'
            : '¡Tu pedido ha sido realizado!'}
        </h1>
        <p className="text-sm text-on-surface-variant max-w-sm">
          {orderCount > 1
            ? `Se crearon ${orderCount} pedidos independientes, uno por cada finca. Puedes consultar cada uno en Mis pedidos.`
            : 'Tu compra está en buenas manos. El agricultor local ya está preparando tu cosecha fresca.'}
        </p>
      </div>

      {/* Summary Card */}
      <div className="w-full bg-surface-container-low rounded-2xl p-5 shadow-[0_4px_16px_rgba(27,67,50,0.05)] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-light-green flex items-center justify-center text-forest-green shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-headline font-bold text-on-surface">
                Entrega estimada
              </p>
              <p className="text-xs text-on-surface-variant">
                {order.estimatedDelivery}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-forest-green bg-light-green px-2.5 py-1 rounded-md">
            En preparación
          </span>
        </div>

        <div className="h-px bg-surface-container-high" />

        <div className="flex flex-col gap-3">
          <span className="text-xs font-semibold text-on-surface-variant">
            {orderCount > 1 ? 'Resumen del primer pedido' : 'Resumen de productos'}
          </span>
          {order.items.map((item) => (
            <div
              key={item.productId}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
                  <MediaCard
                    imageUrl={item.imageUrl}
                    illustration={item.illustration}
                    alt={item.productName}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {item.productName} ({item.quantity} {item.unit})
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Prod. por {item.producerName}
                  </p>
                </div>
              </div>
              <span className="text-sm font-semibold text-on-surface tabular-nums shrink-0">
                {formatCurrency(item.subtotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="h-px bg-surface-container-high" />

        <div className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span>Método de pago</span>
            <span className="text-on-surface font-medium inline-flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-forest-green" />
              {paymentText}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1 tabular-nums">
            <span className="font-headline font-bold text-on-surface">
              {orderCount > 1 ? 'Total de la compra' : 'Total del pedido'}
            </span>
            <span className="text-lg font-headline font-bold text-forest-green">
              {formatCurrency(totalAmount ?? order.total)}
            </span>
          </div>
        </div>
      </div>

      {/* Fair Trade Guarantee */}
      <div className="w-full bg-light-green/60 rounded-2xl p-4 flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-full bg-forest-green flex items-center justify-center text-pure-white shrink-0">
          <Leaf className="w-5 h-5" />
        </div>
        <p className="text-xs md:text-sm text-forest-green leading-relaxed">
          Cada compra apoya directamente a las familias agricultoras de la República Dominicana, asegurando comercio justo y frescura en tu mesa.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="w-full flex flex-col gap-3">
        <button
          type="button"
          onClick={() => onTrackOrder(order.id)}
          className="w-full h-12 bg-forest-green text-pure-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-primary transition-colors cursor-pointer"
        >
          <Navigation className="w-4 h-4" />
          <span>Seguir pedido en vivo</span>
        </button>

        {onViewInvoice && (
          <button
            type="button"
            onClick={() => onViewInvoice(order)}
            className="w-full h-11 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl text-sm font-semibold flex items-center justify-center gap-2 border border-outline-variant/30 transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4 text-forest-green" />
            <span>Descargar Factura</span>
          </button>
        )}

        <div className="w-full flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onViewOrders}
            className="flex-1 h-11 bg-light-green text-forest-green rounded-xl text-sm font-semibold flex items-center justify-center gap-2 hover:bg-secondary-container transition-colors cursor-pointer"
          >
            <ReceiptText className="w-4 h-4" />
            <span>Ver mis pedidos</span>
          </button>
          <button
            type="button"
            onClick={onContinueShopping}
            className="flex-1 h-11 bg-surface-container-high text-on-surface rounded-xl text-sm font-semibold flex items-center justify-center gap-2 hover:bg-surface-variant transition-colors cursor-pointer"
          >
            <Store className="w-4 h-4" />
            <span>Seguir comprando</span>
          </button>
        </div>
      </div>
    </div>
  );
};
