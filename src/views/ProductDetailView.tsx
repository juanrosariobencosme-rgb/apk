import React, { useEffect, useState } from 'react';
import {
  Heart,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
} from 'lucide-react';
import { Producer, Product } from '../types';
import { formatCurrency } from '../utils/format';
import { hasValidOffer } from '../utils/offers';
import { isProductAvailableForPurchase } from '../utils/productAvailability';
import { MediaCard } from '../components/MediaCard';
import { getWarrantyPolicyDescription } from '../utils/warranty';

interface ProductDetailViewProps {
  product: Product;
  producer?: Producer;
  relatedProducts: Product[];
  isFavorite: boolean;
  onBack: () => void;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (productId: string, qty: number) => void;
  onSelectProduct: (productId: string) => void;
  onOpenProducer: (producer: Producer) => void;
  onOpenChat: (producer: Producer, product: Product) => void;
  onAddReview: (productId: string, review: { rating: number; comment: string }) => void;
  onShare: (message: string) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  producer,
  relatedProducts,
  isFavorite,
  onBack,
  onToggleFavorite,
  onAddToCart,
  onSelectProduct,
  onOpenProducer,
  onOpenChat,
  onAddReview,
  onShare,
}) => {
  const [qty, setQty] = useState(Math.min(5, Math.max(1, product.stock)));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  useEffect(() => {
    setQty(Math.min(5, Math.max(1, product.stock)));
    setReviewOpen(false);
    setReviewComment('');
    setReviewRating(5);
  }, [product.id, product.stock]);

  const handleNativeShare = async () => {
    const shareTitle = `${product.name} — Mano a Mano`;
    const shareText = `Compra ${product.name} (${formatCurrency(product.price)} / ${product.unit}) directo de ${product.farmName} en Mano a Mano.`;
    const shareUrl = `${window.location.origin}/?product=${encodeURIComponent(product.id)}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      } catch {
        // User cancelled or WebView declined share, fallback to clipboard
      }
    }

    try {
      await navigator.clipboard?.writeText(`${shareText} ${shareUrl}`);
      onShare(`Enlace de ${product.name} copiado para compartir`);
    } catch {
      onShare(`Enlace listo: ${product.name} · ${product.farmName}`);
    }
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    onAddReview(product.id, {
      rating: reviewRating,
      comment: reviewComment.trim(),
    });
    setReviewComment('');
    setReviewRating(5);
    setReviewOpen(false);
  };

  const maxOrderable = Math.max(1, product.stock);
  const totalEstimated = qty * product.price;
  const isAvailable = isProductAvailableForPurchase(product);
  const unavailableMessage = product.paused
    ? 'Publicación en actualización. Vuelve pronto para comprar.'
    : product.stock === 0
    ? 'Producto agotado temporalmente.'
    : 'Existencias muy bajas. La compra está pausada temporalmente.';

  const handleQtyChange = (delta: number) => {
    setQty((prev) => Math.min(maxOrderable, Math.max(1, prev + delta)));
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Responsive Product Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden shadow-md bg-surface-container">
            <MediaCard
              imageUrl={product.imageUrl}
              illustration={product.illustration}
              alt={product.name}
              className="w-full h-full"
            />
            <div className="absolute top-3.5 left-3.5 bg-primary/90 backdrop-blur-md text-pure-white px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-xs font-medium tabular-nums">
              <Package className="w-3.5 h-3.5" />
              <span>
                {product.stock} {product.unit} disp.
              </span>
            </div>
            {/* Quick actions overlay */}
            <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleNativeShare}
                className="w-9 h-9 rounded-full bg-pure-white/90 flex items-center justify-center text-on-surface shadow-sm cursor-pointer"
                aria-label="Compartir"
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                className={`w-9 h-9 rounded-full bg-pure-white/90 flex items-center justify-center shadow-sm cursor-pointer ${
                  isFavorite ? 'text-warm-orange' : 'text-on-surface'
                }`}
                aria-label="Favorito"
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-warm-orange' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Purchase Module */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-leaf-green">
              {product.category} · {product.varietyNote}
              {product.organic ? ' · Orgánico' : ''}
            </span>
            <h1 className="text-2xl font-headline font-bold text-on-surface">
              {product.name}
            </h1>
            <div className="flex items-baseline gap-2 mt-1 tabular-nums">
              <span className="text-2xl font-headline font-bold text-leaf-green">
                {formatCurrency(product.price)}
              </span>
              <span className="text-sm text-on-surface-variant">/ {product.unit}</span>
              {hasValidOffer(product) && (
                <span className="text-sm text-outline line-through ml-1">
                  {formatCurrency(product.originalPrice)}
                </span>
              )}
              {hasValidOffer(product) && (
                <span className="rounded-md bg-warm-orange/15 px-2 py-1 text-xs font-bold text-warm-orange">
                  -{product.discountPercent}%
                </span>
              )}
            </div>
          </div>

          {/* Producer Card */}
          <div className="bg-surface-container-low rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {producer?.avatarUrl ? (
                <img
                  src={producer.avatarUrl}
                  alt={producer.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-primary text-pure-white font-headline font-bold flex items-center justify-center shrink-0">
                  {producer?.initials || 'MM'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-headline font-bold text-on-surface truncate">
                  {product.farmName}
                </p>
                <p className="text-xs text-on-surface-variant truncate">
                  Prod. {product.producerName}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mt-0.5 tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-leaf-green shrink-0" />
                  <span className="truncate">{product.location}</span>
                  <span aria-hidden="true">·</span>
                  <Star className="w-3.5 h-3.5 text-warm-orange fill-warm-orange shrink-0" />
                  <span className="font-semibold text-on-surface">{product.rating}</span>
                  <span>({product.reviewCount})</span>
                </div>
              </div>
            </div>
            {producer && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenChat(producer, product)}
                  className="px-3 py-1.5 rounded-lg bg-forest-green text-pure-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chatear</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProducer(producer)}
                  className="text-leaf-green text-xs font-bold hover:underline cursor-pointer"
                >
                  Ver perfil
                </button>
              </div>
            )}
          </div>

          <section className="rounded-2xl border border-leaf-green/25 bg-light-green/25 p-4 flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-forest-green" />
            <div>
              <h2 className="text-sm font-semibold text-forest-green">Garantía de la finca</h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                {getWarrantyPolicyDescription(product.warrantyPolicy, product.warrantyCustomTerms)}
              </p>
            </div>
          </section>

          {/* Interactive Quantity Selector */}
          <div className={`rounded-2xl p-4 flex flex-col gap-3 ${
            isAvailable ? 'bg-surface-container-low' : 'bg-surface-container-high'
          }`}>
            {!isAvailable && (
              <p className="text-xs font-semibold text-on-surface-variant">
                {unavailableMessage}
              </p>
            )}
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-headline font-bold text-on-surface">
                  Cantidad a ordenar
                </p>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  Máximo {product.stock} {product.unit} disponibles
                </p>
              </div>
              <div className="flex items-center gap-2 bg-surface rounded-xl p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => handleQtyChange(-1)}
                  disabled={!isAvailable || qty <= 1}
                  aria-label="Disminuir cantidad"
                  className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={maxOrderable}
                  step={1}
                  value={qty}
                  disabled={!isAvailable}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value)) {
                      setQty(Math.min(maxOrderable, Math.max(1, Math.floor(value))));
                    }
                  }}
                  aria-label={`Cantidad de ${product.unit} a ordenar`}
                  className="w-16 bg-transparent text-sm font-headline font-bold text-on-surface text-center tabular-nums outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleQtyChange(1)}
                  disabled={!isAvailable || qty >= maxOrderable}
                  aria-label="Aumentar cantidad"
                  className="w-9 h-9 rounded-lg bg-primary text-pure-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-outline-variant/40 tabular-nums">
              <span className="text-sm text-on-surface-variant">Total estimado:</span>
              <span className="text-xl font-headline font-bold text-leaf-green">
                {formatCurrency(totalEstimated)}
              </span>
            </div>
          </div>

          {/* Description */}
          <div className="pt-1">
            <h2 className="text-sm font-headline font-bold text-on-surface mb-1">
              Descripción detallada
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              {product.description}
            </p>
          </div>
        </div>
      </div>

      {/* Buyer Reviews */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-headline font-bold text-on-surface">
              Reseñas de compradores
            </h2>
            <span className="text-xs font-semibold text-leaf-green tabular-nums">
              ({product.reviewCount})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setReviewOpen((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-light-green text-forest-green hover:bg-secondary-container text-xs font-semibold transition-colors cursor-pointer"
          >
            {reviewOpen ? 'Cancelar' : 'Escribir reseña'}
          </button>
        </div>

        {reviewOpen && (
          <form
            onSubmit={handleSubmitReview}
            className="bg-pure-white rounded-2xl p-4 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-3 border border-outline-variant/25"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">
                Tu calificación
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => setReviewRating(starVal)}
                    aria-label={`Calificar con ${starVal} estrellas`}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        starVal <= reviewRating
                          ? 'text-warm-orange fill-warm-orange'
                          : 'text-outline-variant'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="¿Qué tal estuvo la frescura, calidad y entrega del producto?"
              className="w-full p-3 rounded-xl bg-surface-container-low text-sm text-on-surface placeholder:text-outline border border-outline-variant/30 focus:border-forest-green outline-none resize-none"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!reviewComment.trim()}
                className="h-10 px-4 rounded-xl bg-forest-green hover:bg-primary disabled:opacity-40 text-pure-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Publicar reseña</span>
              </button>
            </div>
          </form>
        )}

        {product.reviews.length === 0 ? (
          <div className="bg-surface-container-low rounded-xl p-4 text-sm text-on-surface-variant">
            Aún no hay comentarios escritos para este lote. Productor verificado con calificación promedio de {product.rating} estrellas.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {product.reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-surface-container-low rounded-xl p-4 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-on-surface">
                      {rev.author}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      · {rev.dateLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="w-3.5 h-3.5 text-warm-orange fill-warm-orange"
                      />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-on-surface-variant">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Related Products */}
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-headline font-bold text-on-surface">
          Productos relacionados
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {relatedProducts.map((rel) => (
            <button
              key={rel.id}
              type="button"
              onClick={() => onSelectProduct(rel.id)}
              className="bg-surface-container-low rounded-xl p-3 flex flex-col gap-2 text-left hover:bg-light-green/40 transition-colors cursor-pointer"
            >
              <div className="w-full aspect-[4/3] rounded-lg overflow-hidden">
                <MediaCard
                  imageUrl={rel.imageUrl}
                  illustration={rel.illustration}
                  alt={rel.name}
                  className="w-full h-full"
                />
              </div>
              <span className="text-sm font-semibold text-on-surface truncate">
                {rel.name}
              </span>
              <span className="text-xs font-bold text-leaf-green tabular-nums">
                {formatCurrency(rel.price)} / {rel.unit}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Responsive Sticky Bottom Purchase Bar */}
      <div className="sticky bottom-0 -mx-3.5 sm:-mx-6 z-30 bg-surface/95 backdrop-blur-xl px-3.5 sm:px-6 py-3 pb-safe border-t border-outline-variant/30 flex items-center justify-between gap-4 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className="flex flex-col tabular-nums">
          <span className="text-xs text-on-surface-variant">Total acumulado</span>
          <span className="text-lg font-headline font-bold text-leaf-green">
            {formatCurrency(totalEstimated)}
          </span>
        </div>
        <button
          type="button"
          disabled={!isAvailable}
          onClick={() => onAddToCart(product.id, qty)}
          className="bg-primary hover:bg-primary-container disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:cursor-not-allowed text-pure-white font-headline text-sm font-semibold px-5 py-3 rounded-xl flex items-center gap-2 shadow-md active:scale-95 transition-transform cursor-pointer"
        >
          <ShoppingCart className="w-4 h-4" />
          <span>{isAvailable ? 'Agregar al carrito' : 'No disponible'}</span>
        </button>
      </div>
    </div>
  );
};
