import { Order } from '../types';

export type SalesChartPeriod = 'semana' | 'mes' | 'anio';

export interface SalesChartPoint {
  day: string;
  amount: number;
  percent: number;
}

export function getCompletedOrdersInRange(
  orders: Order[],
  start: Date,
  end: Date
): Order[] {
  return orders.filter((order) => {
    if (order.status !== 'completado' || !order.createdAt) return false;
    const createdAt = new Date(order.createdAt);
    return !Number.isNaN(createdAt.getTime()) && createdAt >= start && createdAt < end;
  });
}

export function sumCompletedSales(orders: Order[], start: Date, end: Date): number {
  return getCompletedOrdersInRange(orders, start, end).reduce(
    (total, order) => total + order.subtotal,
    0
  );
}

export function getSalesChartData(
  orders: Order[],
  period: SalesChartPeriod,
  today = new Date()
): SalesChartPoint[] {
  const startOfToday = new Date(today);
  startOfToday.setHours(0, 0, 0, 0);

  const buckets: { day: string; start: Date; end: Date }[] = [];
  if (period === 'semana') {
    for (let offset = 6; offset >= 0; offset--) {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - offset);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      buckets.push({
        day: new Intl.DateTimeFormat('es-DO', { weekday: 'short' }).format(start),
        start,
        end,
      });
    }
  } else if (period === 'mes') {
    const year = today.getFullYear();
    const month = today.getMonth();
    for (let week = 0; week < 4; week++) {
      const start = new Date(year, month, week * 7 + 1);
      const end =
        week === 3
          ? new Date(year, month + 1, 1)
          : new Date(year, month, week * 7 + 8);
      buckets.push({ day: `Sem ${week + 1}`, start, end });
    }
  } else {
    for (let month = 0; month < 12; month++) {
      const start = new Date(today.getFullYear(), month, 1);
      const end = new Date(today.getFullYear(), month + 1, 1);
      buckets.push({
        day: new Intl.DateTimeFormat('es-DO', { month: 'short' }).format(start),
        start,
        end,
      });
    }
  }

  const amounts = buckets.map(({ start, end }) =>
    sumCompletedSales(orders, start, end)
  );
  const maximum = Math.max(...amounts);
  return buckets.map(({ day }, index) => ({
    day,
    amount: amounts[index],
    percent: maximum > 0 ? (amounts[index] / maximum) * 100 : 0,
  }));
}
