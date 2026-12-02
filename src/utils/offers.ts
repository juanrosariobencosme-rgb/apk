interface ProductPricing {
  price?: number;
  originalPrice?: number;
  discountPercent?: number;
}

export function getDiscountedPrice(originalPrice: number, discountPercent: number): number {
  return Number((originalPrice * (100 - discountPercent) / 100).toFixed(2));
}

export function hasValidOffer(
  product: ProductPricing
): product is ProductPricing & Required<Pick<
  ProductPricing,
  'price' | 'originalPrice' | 'discountPercent'
>> {
  const { price, originalPrice, discountPercent } = product;
  return (
    typeof price === 'number' &&
    Number.isFinite(price) &&
    typeof originalPrice === 'number' &&
    Number.isFinite(originalPrice) &&
    typeof discountPercent === 'number' &&
    Number.isInteger(discountPercent) &&
    discountPercent >= 1 &&
    discountPercent <= 99 &&
    originalPrice > price &&
    Math.abs(price - getDiscountedPrice(originalPrice, discountPercent)) < 0.01
  );
}

export function hasValidProductPricing(product: ProductPricing): boolean {
  if (product.originalPrice === undefined && product.discountPercent === undefined) {
    return true;
  }
  return hasValidOffer(product);
}
