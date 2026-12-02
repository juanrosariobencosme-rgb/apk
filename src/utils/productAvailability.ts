import { Product } from '../types';

export const MINIMUM_ORDERABLE_STOCK = 5;

export function isProductAvailableForPurchase(
  product: Pick<Product, 'paused' | 'stock'>
): boolean {
  return !product.paused && product.stock > MINIMUM_ORDERABLE_STOCK;
}
