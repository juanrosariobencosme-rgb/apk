import React from 'react';
import {
  AlertTriangle,
  Ban,
  Package,
  PlusCircle,
  ReceiptText,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { AppView, Order, Product, UserSession } from '../types';
import { formatCurrencyCompact } from '../utils/format';
import { getSalesChartData, sumCompletedSales } from '../utils/sales';

interface ProducerDashboardViewProps {
  session: UserSession;
  products: Product[];
  orders: Order[];
  pendingClaimsCount: number;
  onNavigate: (view: AppView) => void;
}

export const ProducerDashboardView: React.FC<ProducerDashboardViewProps> = ({
  session,
  products,
  orders,
  pendingClaimsCount,
  onNavigate,
}) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const monthlyRevenue = sumCompletedSales(orders, monthStart, monthEnd);
  const weeklySales = getSalesChartData(orders, 'semana', now);
  const weeklySalesTotal = weeklySales.reduce((sum, point) => sum + point.amount, 0);
  const activeProducts = products.filter((product) => !product.paused && product.stock > 0);
  const unavailableProducts = products.filter((product) => product.stock === 0 || product.paused);
  const lowStockProduct = products.find(
    (product) => product.stock > 0 && product.stock <= 15 && !product.paused
  );
  const pendingOrders = orders.filter(
    (order) => order.status === 'nuevo' || order.status === 'preparacion'
  );
  const initials = session.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest-green font-bold text-pure-white">
            {initials}
          </div>
          <div>
            <h1 className="text-xl font-headline font-bold text-on-surface">
              {session.farmName || session.name}
            </h1>
            <p className="text-sm text-on-surface-variant">
              {[session.name, session.location].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <span className="text-xs text-on-surface-variant">
          {session.hasFreight
            ? 'Flete propio'
            : session.usesThirdPartyFreight
            ? 'Flete de tercero'
            : 'Sin flete propio'}
        </span>
      </section>

      {lowStockProduct && (
        <section className="flex items-center justify-between gap-4 rounded-2xl border border-warm-orange/30 bg-tertiary-fixed/70 p-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-warm-orange" />
            <p className="text-sm text-on-surface">
              {lowStockProduct.name} · Quedan {lowStockProduct.stock} {lowStockProduct.unit}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('producer-inventory')}
            className="shrink-0 rounded-xl bg-tertiary px-4 py-2 text-xs font-semibold text-pure-white cursor-pointer"
          >
            Abrir inventario
          </button>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        <SummaryCard
          icon={<Wallet className="h-4 w-4" />}
          label="Ventas completadas este mes"
          value={formatCurrencyCompact(monthlyRevenue)}
          onClick={() => onNavigate('producer-analytics')}
        />
        <SummaryCard
          icon={<ReceiptText className="h-4 w-4" />}
          label="Pedidos pendientes"
          value={String(pendingOrders.length)}
          onClick={() => onNavigate('producer-orders')}
        />
        <SummaryCard
          icon={<Package className="h-4 w-4" />}
          label="Publicaciones activas"
          value={String(activeProducts.length)}
          onClick={() => onNavigate('producer-inventory')}
        />
        <SummaryCard
          icon={<Ban className="h-4 w-4" />}
          label="No disponibles"
          value={String(unavailableProducts.length)}
          onClick={() => onNavigate('producer-inventory')}
        />
        <SummaryCard
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Reclamaciones"
          value={String(pendingClaimsCount)}
          onClick={() => onNavigate('claims')}
        />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline font-bold text-on-surface">Ventas semanales</h2>
              <p className="text-xs text-on-surface-variant">Pedidos completados de los últimos 7 días</p>
            </div>
            <span className="text-xs font-semibold text-leaf-green">
              {formatCurrencyCompact(weeklySalesTotal)}
            </span>
          </div>
          {weeklySalesTotal > 0 ? (
            <div className="flex h-44 items-end justify-between gap-2">
              {weeklySales.map((point) => (
                <div key={point.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <div className="flex h-full w-full items-end">
                    <div
                      className="w-full rounded-t-md bg-leaf-green"
                      style={{ height: `${Math.max(point.percent, point.amount > 0 ? 4 : 0)}%` }}
                      title={formatCurrencyCompact(point.amount)}
                    />
                  </div>
                  <span className="text-[11px] text-on-surface-variant">{point.day}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-on-surface-variant">
              Aún no hay ventas completadas esta semana.
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-headline font-bold text-on-surface">Pedidos recientes</h2>
              <p className="text-xs text-on-surface-variant">Pedidos de tus compradores</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('producer-orders')}
              className="text-xs font-semibold text-leaf-green hover:underline cursor-pointer"
            >
              Ver todos
            </button>
          </div>
          {orders.length > 0 ? (
            <div className="space-y-3">
              {orders.slice(0, 3).map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onNavigate('producer-orders')}
                  className="flex w-full items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {order.buyerName}
                    </p>
                    <p className="truncate text-xs text-on-surface-variant">
                      {order.items[0]?.quantity} {order.items[0]?.unit} · {order.items[0]?.productName}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-on-surface">
                    {formatCurrencyCompact(order.total)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-on-surface-variant">
              Los pedidos aparecerán aquí cuando recibas el primero.
            </p>
          )}
        </div>
      </section>

      <section className="flex flex-col justify-between gap-4 rounded-2xl bg-forest-green p-6 text-pure-white sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-headline font-bold">Publica un producto</h2>
          <p className="mt-1 text-sm text-inverse-on-surface/85">
            Añade los datos reales de tu producto, precio y disponibilidad.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('producer-publish')}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-light-green px-5 py-3 text-sm font-bold text-forest-green hover:bg-pure-white cursor-pointer"
        >
          <PlusCircle className="h-4 w-4" />
          Publicar producto
        </button>
      </section>
    </div>
  );
};

interface SummaryCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  onClick: () => void;
}

const SummaryCard: React.FC<SummaryCardProps> = ({ icon, label, value, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-2xl bg-surface-container-lowest p-4 text-left shadow-sm cursor-pointer"
  >
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-light-green text-leaf-green">
      {icon}
    </span>
    <p className="mt-3 text-xs text-on-surface-variant">{label}</p>
    <p className="mt-1 text-lg font-bold tabular-nums text-on-surface">{value}</p>
  </button>
);
