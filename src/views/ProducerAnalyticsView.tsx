import React, { useState } from 'react';
import { Download, Star, Wallet } from 'lucide-react';
import { MediaCard } from '../components/MediaCard';
import { Order, Product } from '../types';
import { formatCurrencyCompact } from '../utils/format';
import {
  getCompletedOrdersInRange,
  getSalesChartData,
  SalesChartPeriod,
  sumCompletedSales,
} from '../utils/sales';

interface ProducerAnalyticsViewProps {
  products: Product[];
  orders: Order[];
  onExportSuccess: (message: string) => void;
}

type PeriodKey = 'semana' | 'mes' | 'anio' | 'personalizado';

function getPeriodStart(period: PeriodKey, now: Date): Date {
  const start = new Date(now);
  if (period === 'semana') start.setDate(start.getDate() - 6);
  if (period === 'mes') start.setDate(1);
  if (period === 'anio') start.setMonth(0, 1);
  if (period === 'personalizado') start.setDate(start.getDate() - 59);
  start.setHours(0, 0, 0, 0);
  return start;
}

export const ProducerAnalyticsView: React.FC<ProducerAnalyticsViewProps> = ({
  products,
  orders,
  onExportSuccess,
}) => {
  const [period, setPeriod] = useState<PeriodKey>('semana');
  const [chartTab, setChartTab] = useState<SalesChartPeriod>('semana');
  const [selectedPointIdx, setSelectedPointIdx] = useState(6);
  const now = new Date();
  const periodStart = getPeriodStart(period, now);
  const periodEnd = new Date(now);
  periodEnd.setDate(periodEnd.getDate() + 1);
  periodEnd.setHours(0, 0, 0, 0);
  const completedOrders = getCompletedOrdersInRange(orders, periodStart, periodEnd);
  const periodRevenue = sumCompletedSales(orders, periodStart, periodEnd);
  const chartData = getSalesChartData(orders, chartTab, now);
  const hasChartSales = chartData.some((point) => point.amount > 0);
  const reviewCount = products.reduce((sum, product) => sum + product.reviewCount, 0);
  const averageRating =
    reviewCount > 0
      ? products.reduce(
          (sum, product) => sum + product.rating * product.reviewCount,
          0
        ) / reviewCount
      : null;

  const productSales = new Map<string, { quantity: number; revenue: number }>();
  orders
    .filter((order) => order.status === 'completado')
    .forEach((order) => {
      order.items.forEach((item) => {
        const current = productSales.get(item.productId) || { quantity: 0, revenue: 0 };
        productSales.set(item.productId, {
          quantity: current.quantity + item.quantity,
          revenue: current.revenue + item.subtotal,
        });
      });
    });

  const topProducts = products
    .map((product) => {
      const sales = productSales.get(product.id);
      return sales
        ? {
            ...product,
            quantitySold: sales.quantity,
            revenue: sales.revenue,
          }
        : null;
    })
    .filter((product): product is Product & { quantitySold: number; revenue: number } =>
      Boolean(product)
    )
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 3);

  const totalTopRevenue = topProducts.reduce((sum, product) => sum + product.revenue, 0);
  const points = chartData.map((point, index) => ({
    ...point,
    x: 15 + (index * 310) / Math.max(1, chartData.length - 1),
    y: 115 - (point.percent / 100) * 90,
  }));
  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} 120 L ${points[0].x.toFixed(1)} 120 Z`;

  const handleExportCsv = () => {
    const rows = [
      ['Periodo', 'Producto', 'Unidades vendidas', 'Ingresos_RDS'],
      ...topProducts.map((product) => [
        period,
        product.name,
        String(product.quantitySold),
        String(product.revenue),
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mano-a-mano-ventas-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onExportSuccess('Reporte de ventas descargado en formato CSV.');
  };

  const selectChartTab = (nextTab: SalesChartPeriod) => {
    setChartTab(nextTab);
    setSelectedPointIdx(nextTab === 'semana' ? 6 : nextTab === 'mes' ? 3 : 11);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Ventas y estadísticas
          </h1>
          <p className="text-sm text-on-surface-variant">
            Resumen basado en los pedidos y reseñas registrados
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-pure-white cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Exportar
        </button>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'semana' as PeriodKey, label: 'Esta semana' },
          { id: 'mes' as PeriodKey, label: 'Este mes' },
          { id: 'anio' as PeriodKey, label: 'Este año' },
          { id: 'personalizado' as PeriodKey, label: 'Últimos 60 días' },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setPeriod(option.id)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
              period === option.id
                ? 'bg-primary text-pure-white'
                : 'bg-surface-container text-on-surface'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <article className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-on-surface-variant">Ingresos completados</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-light-green text-leaf-green">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-headline font-bold tabular-nums text-on-surface">
            {formatCurrencyCompact(periodRevenue)}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            {completedOrders.length} pedidos completados en el período
          </p>
        </article>
        <article className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-on-surface-variant">Calificación promedio</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tertiary-fixed text-warm-orange">
              <Star className="h-4 w-4 fill-warm-orange" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-headline font-bold tabular-nums text-on-surface">
            {averageRating === null ? 'Sin reseñas' : averageRating.toFixed(1)}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            {reviewCount} reseñas de tus productos
          </p>
        </article>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline font-bold text-on-surface">Ventas completadas</h2>
              <p className="text-xs text-on-surface-variant">
                {points[selectedPointIdx]
                  ? `${points[selectedPointIdx].day}: ${formatCurrencyCompact(points[selectedPointIdx].amount)}`
                  : 'Elige un período'}
              </p>
            </div>
            <div className="flex gap-1 rounded-lg bg-surface-container p-1">
              {([
                ['semana', 'Semana'],
                ['mes', 'Mes'],
                ['anio', 'Año'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectChartTab(id)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                    chartTab === id ? 'bg-pure-white text-on-surface' : 'text-on-surface-variant'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {hasChartSales ? (
            <div>
              <svg className="h-40 w-full overflow-visible" viewBox="0 0 340 130">
                <defs>
                  <linearGradient id="salesChartGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#1B4332" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#1B4332" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <line stroke="#efeeeb" strokeDasharray="4" x1="0" x2="340" y1="25" y2="25" />
                <line stroke="#efeeeb" strokeDasharray="4" x1="0" x2="340" y1="68" y2="68" />
                <line stroke="#efeeeb" strokeDasharray="4" x1="0" x2="340" y1="110" y2="110" />
                <path d={areaPath} fill="url(#salesChartGradient)" />
                <path d={linePath} fill="none" stroke="#1B4332" strokeWidth="3" />
                {points.map((point, index) => (
                  <circle
                    key={point.day}
                    cx={point.x}
                    cy={point.y}
                    r={selectedPointIdx === index ? 6 : 4}
                    fill={selectedPointIdx === index ? '#E07A5F' : '#012d1d'}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    onClick={() => setSelectedPointIdx(index)}
                    className="cursor-pointer"
                  />
                ))}
              </svg>
              <div className="flex justify-between border-t border-surface-container px-2 pt-2 text-xs text-on-surface-variant">
                {points.map((point, index) => (
                  <button
                    key={point.day}
                    type="button"
                    onClick={() => setSelectedPointIdx(index)}
                    className={`cursor-pointer ${selectedPointIdx === index ? 'font-bold text-primary' : ''}`}
                  >
                    {point.day}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-on-surface-variant">
              Aún no hay ventas completadas para este período.
            </p>
          )}
        </section>

        <section className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm lg:col-span-5">
          <h2 className="mb-4 font-headline font-bold text-on-surface">Productos más vendidos</h2>
          {topProducts.length > 0 ? (
            <div className="space-y-3">
              {topProducts.map((product) => (
                <article
                  key={product.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                      <MediaCard
                        imageUrl={product.imageUrl}
                        illustration={product.illustration}
                        alt={product.name}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-on-surface">
                        {product.name}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {product.quantitySold} {product.unit} vendidas
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-primary">
                      {formatCurrencyCompact(product.revenue)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {totalTopRevenue > 0
                        ? `${Math.round((product.revenue / totalTopRevenue) * 100)}%`
                        : '0%'}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-on-surface-variant">
              Los productos aparecerán aquí después de completar ventas.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
