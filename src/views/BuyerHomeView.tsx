import React, { useState } from 'react';
import { ArrowRight, Heart, Plus, Search, SlidersHorizontal, Star } from 'lucide-react';
import { Producer, Product, ProductCategory, UserSession } from '../types';
import { formatCurrencyCompact } from '../utils/format';
import { isProductAvailableForPurchase } from '../utils/productAvailability';
import { hasValidOffer } from '../utils/offers';
import { MediaCard } from '../components/MediaCard';

interface BuyerHomeViewProps {
  session: UserSession;
  products: Product[];
  producers: Producer[];
  favorites: string[];
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (productId: string, qty?: number) => void;
  onSelectProduct: (productId: string) => void;
  onNavigateExplore: (category?: ProductCategory | 'Todos', search?: string) => void;
  onOpenProducer: (producer: Producer) => void;
}

export const BuyerHomeView: React.FC<BuyerHomeViewProps> = ({
  session,
  products,
  producers,
  favorites,
  onToggleFavorite,
  onAddToCart,
  onSelectProduct,
  onNavigateExplore,
  onOpenProducer,
}) => {
  const [search, setSearch] = useState('');
  const featuredProducts = products
    .filter((product) => product.featured && (product.paused || product.stock > 0))
    .slice(0, 4);
  const offerProducts = products
    .filter((product) => hasValidOffer(product) && isProductAvailableForPurchase(product))
    .slice(0, 4);
  const greetingName = session.name.trim().split(/\s+/)[0];

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    onNavigateExplore('Todos', search.trim());
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <div>
          <p className="text-xs text-on-surface-variant">De Mano en Mano</p>
          <h1 className="text-2xl font-headline font-bold text-on-background tracking-tight">
            {greetingName ? `Hola, ${greetingName}` : 'Bienvenido'}
          </h1>
        </div>
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative flex items-center flex-1">
            <Search className="w-4 h-4 text-outline absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar pescados enteros, frutas, granos..."
              className="w-full h-11 pl-10 pr-3 bg-surface-container-low rounded-xl text-sm text-on-surface placeholder:text-outline border border-outline-variant/40 focus:outline-none focus:ring-2 focus:ring-leaf-green/40"
            />
          </div>
          <button
            type="button"
            onClick={() => onNavigateExplore('Todos', search.trim())}
            aria-label="Abrir filtros"
            className="w-11 h-11 rounded-xl bg-leaf-green text-pure-white flex items-center justify-center hover:bg-primary transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </form>
      </section>

      <section className="rounded-2xl bg-gradient-to-br from-forest-green via-primary to-leaf-green p-6 text-pure-white">
        <p className="text-xs font-semibold tracking-wide text-secondary-fixed">
          Compra local
        </p>
        <h2 className="mt-1 max-w-lg text-xl font-headline font-bold leading-tight">
          Productos publicados directamente por sus productores
        </h2>
        <button
          type="button"
          onClick={() => onNavigateExplore('Todos')}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-pure-white px-4 py-2 text-xs font-semibold text-primary hover:bg-light-green cursor-pointer"
        >
          Explorar productos
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      <section aria-labelledby="featured-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="featured-heading" className="text-lg font-headline font-bold text-on-background">
            Productos destacados
          </h2>
          <button
            type="button"
            onClick={() => onNavigateExplore('Todos')}
            className="text-sm font-medium text-leaf-green hover:underline cursor-pointer"
          >
            Ver catálogo
          </button>
        </div>
        {featuredProducts.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {featuredProducts.map((product) => {
              const isAvailable = isProductAvailableForPurchase(product);
              const isFavorite = favorites.includes(product.id);
              return (
                <article
                  key={product.id}
                  className={`flex flex-col overflow-hidden rounded-2xl bg-surface-container-lowest shadow-sm ${
                    isAvailable ? '' : 'opacity-70'
                  }`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product.id)}
                      className="block h-full w-full cursor-pointer"
                      aria-label={`Ver ${product.name}`}
                    >
                      <MediaCard
                        imageUrl={product.imageUrl}
                        illustration={product.illustration}
                        alt={product.name}
                        grayscale={!isAvailable}
                        className="h-full w-full"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(product.id)}
                      aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                      className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-pure-white/90 ${
                        isFavorite ? 'text-warm-orange' : 'text-leaf-green'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isFavorite ? 'fill-warm-orange' : ''}`} />
                    </button>
                    {!isAvailable && (
                      <span className="absolute bottom-2 left-2 rounded-md bg-surface-container-high px-2 py-1 text-[10px] font-semibold text-on-surface">
                        {product.paused ? 'Actualizando' : 'No disponible'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div>
                      <p className="truncate text-xs text-on-surface-variant">
                        {product.producerName} · {product.province}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="mt-0.5 w-full cursor-pointer text-left"
                      >
                        <h3 className="line-clamp-1 text-sm font-headline font-bold text-on-background">
                          {product.name}
                        </h3>
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-headline font-bold text-leaf-green">
                        {formatCurrencyCompact(product.price)}
                        <span className="text-xs font-normal text-on-surface-variant">
                          {' '}/ {product.unit}
                        </span>
                      </span>
                      {product.reviewCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs">
                          <Star className="h-3.5 w-3.5 fill-warm-orange text-warm-orange" />
                          {product.rating}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onAddToCart(product.id, 1)}
                        disabled={!isAvailable}
                        aria-label={`Agregar ${product.name} al carrito`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-leaf-green text-pure-white hover:bg-primary disabled:cursor-not-allowed disabled:bg-surface-container-high disabled:text-on-surface-variant"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface-container-low p-6 text-center">
            <p className="text-sm font-semibold text-on-surface">Aún no hay publicaciones</p>
            <p className="mt-1 text-sm text-on-surface-variant">
              Los productos reales aparecerán aquí cuando un productor los publique.
            </p>
          </div>
        )}
      </section>

      <section aria-labelledby="offers-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="offers-heading" className="text-lg font-headline font-bold text-on-background">
            Ofertas
          </h2>
          <button
            type="button"
            onClick={() => onNavigateExplore('Todos')}
            className="text-sm font-medium text-leaf-green hover:underline cursor-pointer"
          >
            Ver catálogo
          </button>
        </div>
        {offerProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {offerProducts.map((product) => {
              const isFavorite = favorites.includes(product.id);
              return (
                <article key={product.id} className="flex flex-col overflow-hidden rounded-2xl bg-surface-container-lowest shadow-sm">
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product.id)}
                      aria-label={`Ver oferta de ${product.name}`}
                      className="block h-full w-full cursor-pointer"
                    >
                      <MediaCard
                        imageUrl={product.imageUrl}
                        illustration={product.illustration}
                        alt={product.name}
                        className="h-full w-full"
                      />
                    </button>
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-warm-orange px-2 py-1 text-[10px] font-bold text-pure-white">
                      -{product.discountPercent}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(product.id)}
                      aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                      className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-pure-white/90 ${
                        isFavorite ? 'text-warm-orange' : 'text-leaf-green'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isFavorite ? 'fill-warm-orange' : ''}`} />
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div>
                      <p className="truncate text-xs text-on-surface-variant">
                        {product.producerName} · {product.province}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="mt-0.5 w-full cursor-pointer text-left"
                      >
                        <h3 className="line-clamp-1 text-sm font-headline font-bold text-on-background">
                          {product.name}
                        </h3>
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-headline font-bold text-leaf-green">
                          {formatCurrencyCompact(product.price)}
                          <span className="text-xs font-normal text-on-surface-variant">
                            {' '}/ {product.unit}
                          </span>
                        </p>
                        <p className="text-xs text-outline line-through">
                          {formatCurrencyCompact(product.originalPrice || product.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddToCart(product.id, 1)}
                        aria-label={`Agregar ${product.name} al carrito`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-leaf-green text-pure-white hover:bg-primary"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface-container-low p-5 text-sm text-on-surface-variant">
            No hay ofertas activas en este momento.
          </div>
        )}
      </section>

      {producers.length > 0 && (
        <section aria-labelledby="producers-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="producers-heading" className="text-lg font-headline font-bold text-on-background">
              Productores
            </h2>
            <button
              type="button"
              onClick={() => onNavigateExplore('Todos')}
              className="text-sm font-medium text-leaf-green hover:underline cursor-pointer"
            >
              Ver catálogo
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {producers.slice(0, 4).map((producer) => (
              <article
                key={producer.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-surface-container-lowest p-4 shadow-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {producer.avatarUrl ? (
                    <img
                      src={producer.avatarUrl}
                      alt={`Perfil de ${producer.name}`}
                      className="h-11 w-11 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-green font-bold text-forest-green">
                      {producer.initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-on-surface">
                      {producer.farmName}
                    </h3>
                    <p className="truncate text-xs text-on-surface-variant">
                      {producer.name} · {producer.province}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProducer(producer)}
                  className="shrink-0 rounded-xl bg-light-green px-3 py-2 text-xs font-semibold text-leaf-green hover:bg-leaf-green hover:text-pure-white cursor-pointer"
                >
                  Ver perfil
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
