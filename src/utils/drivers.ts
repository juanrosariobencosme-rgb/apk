import { Driver, Order, PublicDriver } from '../types';

export const MAX_ACTIVE_TRIPS_PER_DRIVER = 5;

export function countActiveDriverTrips(
  orders: Order[],
  driverPhone: string,
  excludeOrderId?: string
): number {
  const phone = driverPhone.trim();
  if (!phone) return 0;
  return orders.filter(
    (order) =>
      order.id !== excludeOrderId &&
      order.deliveryMethod === 'domicilio' &&
      order.status !== 'completado' &&
      order.status !== 'cancelado' &&
      order.tracking?.driverPhone === phone
  ).length;
}

export function toPublicDrivers(drivers?: Driver[]): PublicDriver[] {
  return (drivers || [])
    .filter((driver) => driver.name.trim() && driver.phone.trim())
    .map(({ id, name, phone, relationship }) => ({
      id,
      name,
      phone,
      relationship: relationship || 'producer',
    }));
}

export function isValidDominicanCedula(value: string): boolean {
  return (
    (/^\d{11}$/.test(value) || /^\d{3}-\d{7}-\d$/.test(value)) &&
    value.replace(/\D/g, '').length === 11
  );
}

export function formatDominicanCedula(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 10)}-${digits.slice(10)}`;
}
