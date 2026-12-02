import React, { useMemo } from 'react';
import {
  ArrowRight,
  MapPin,
  Minus,
  Plus,
  ShoppingBasket,
  Trash2,
  Truck,
} from 'lucide-react';
import { CartItem, Product } from '../types';
import { formatCurrency } from '../utils/format';
import { MediaCard } from '../components/MediaCard';

interface CartViewProps {
  cart: CartItem[];
  products: Product[];
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onCheckout: () => void;
  onExplore: () => void;
  onSelectProduct: (productId: string) => void;
}

export const CartView: React.FC<CartViewProps> = ({
  cart,
  products,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onCheckout,
  onExplore,
  onSelectProduct,
}) => {
  const grouped = useMemo(() => {
    const map = new Map<
      string,
      {
        producerId: string;
        producerName: string;
        province: string;
        initials: string;
        items: { product: Product; quantity: number }[];
      }
    >();

    cart.forEach((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return;
      const existing = map.get(product.producerId);
      const initials = product.producerName
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

      if (existing) {
        existing.items.push({ product, quantity: item.quantity });
      } else {
        map.set(product.producerId, {
          producerId: product.producerId,
          producerName: product.producerName,
          province: product.province,
          initials,
          items: [{ product, quantity: item.quantity }],
        });
      }
    });

    return Array.from(map.values());
  }, [cart, products]);

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const product = products.find((p) => p.id === item.productId);
      return sum + (product ? product.price * item.quantity : 0);
    }, 0);
  }, [cart, products]);

  const deliveryCost = subtotal > 0 ? 100 : 0;
  const total = subtotal + deliveryCost;

  if (grouped.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center max-w-md mx-auto">
        <div className="w-20 h-20 rounded-full bg-light-green flex items-center justify-center text-leaf-green mb-4">
          <ShoppingBasket className="w-10 h-10" />
        </div>
        <h1 className="text-xl font-headline font-bold text-on-surface mb-2">
          Tu carrito está vacío
        </h1>
        <p className="text-sm text-on-surface-variant mb-6">
          Explora la cosecha fresca de nuestros productores locales y añade productos a tu carrito.
        </p>
        <button
          type="button"
          onClick={onExplore}
          className="px-6 py-3 rounded-xl bg-forest-green text-pure-white text-sm font-semibold shadow-sm hover:bg-primary transition-colors cursor-pointer"
        >
          Explorar mercado
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Mi Carrito
          </h1>
          <span className="text-xs font-semibold text-leaf-green tabular-nums">
            {grouped.length} {grouped.length === 1 ? 'productor' : 'productores'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClearCart}
          className="text-on-surface-variant hover:text-error transition-colors flex items-center gap-1.5 text-sm font-medium cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          <span>Vaciar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Producer Groups */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {grouped.map((group) => (
            <section
              key={group.producerId}
              className="bg-pure-white rounded-2xl p-4 md:p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-leaf-green font-headline font-bold text-sm">
                    {group.initials}
                  </div>
                  <div>
                    <h2 className="text-base font-headline font-bold text-on-surface">
                      {group.producerName}
                    </h2>
                    <p className="text-xs text-on-surface-variant flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-leaf-green" />
                      {group.province}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-leaf-green">
                  Envío directo
                </span>
              </div>

              <div className="flex flex-col gap-3">
                {group.items.map(({ product, quantity }) => (
                  <div
                    key={product.id}
                    className="flex gap-3.5 items-center bg-surface-container-low p-3 rounded-xl"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product.id)}
                      className="w-16 h-16 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                    >
                      <MediaCard
                        imageUrl={product.imageUrl}
                        illustration={product.illustration}
                        alt={product.name}
                        className="w-full h-full"
                      />
                    </button>

                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="text-left w-full cursor-pointer"
                      >
                        <h3 className="text-sm font-semibold text-on-surface truncate hover:text-leaf-green">
                          {product.name}
                        </h3>
                      </button>
                      <p className="text-xs text-on-surface-variant tabular-nums">
                        {quantity} {product.unit} · {formatCurrency(product.price)}/
                        {product.unit}
                      </p>

                      <div className="flex items-center justify-between mt-2.5 gap-3">
                        <div className="flex items-center bg-pure-white rounded-lg shadow-xs">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, -1)}
                            aria-label="Restar unidad"
                            className="w-8 h-8 flex items-center justify-center text-on-surface hover:text-leaf-green cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-semibold text-on-surface tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, 1)}
                            aria-label="Sumar unidad"
                            className="w-8 h-8 flex items-center justify-center text-on-surface hover:text-leaf-green cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm md:text-base font-headline font-bold text-leaf-green tabular-nums">
                          {formatCurrency(product.price * quantity)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(product.id)}
                      aria-label={`Eliminar ${product.name}`}
                      className="text-on-surface-variant hover:text-error p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-pure-white rounded-2xl p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4">
          <h2 className="text-base font-headline font-bold text-on-surface">
            Resumen del pedido
          </h2>

          <div className="flex flex-col gap-2.5 text-sm tabular-nums">
            <div className="flex justify-between text-on-surface-variant">
              <span>Subtotal</span>
              <span className="font-semibold text-on-surface">
                {formatCurrency(subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-on-surface-variant">
              <span className="flex items-center gap-1.5">
                Costo de entrega
                <Truck className="w-4 h-4 text-leaf-green" />
              </span>
              <span className="font-semibold text-on-surface">
                {formatCurrency(deliveryCost)}
              </span>
            </div>
            <div className="h-px bg-surface-variant my-1" />
            <div className="flex justify-between text-base font-headline font-bold text-on-surface">
              <span>Total a pagar</span>
              <span className="text-leaf-green">{formatCurrency(total)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onCheckout}
            className="w-full h-12 rounded-xl bg-warm-orange text-pure-white font-headline text-sm font-bold flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(224,122,95,0.28)] hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span>Continuar compra</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </aside>
      </div>
    </div>
  );
};
