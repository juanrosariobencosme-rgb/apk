import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Heart,
  MapPin,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { DR_PROVINCES, getMunicipalitiesByProvince } from '../data/dominicanLocations';
import { Producer, Product, ProductCategory } from '../types';
import { formatCurrency } from '../utils/format';
import { isProductAvailableForPurchase } from '../utils/productAvailability';
import { hasValidOffer } from '../utils/offers';
import { MediaCard } from '../components/MediaCard';

interface ExploreCatalogViewProps {
  products: Product[];
  producers?: Producer[];
  favorites: string[];
  initialCategory?: ProductCategory | 'Todos';
  initialSearch?: string;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (productId: string, qty?: number) => void;
  onSelectProduct: (productId: string) => void;
}

type SortOption = 'popular' | 'price_asc' | 'price_desc' | 'newest';

const CATEGORIES: { value: ProductCategory; label: string }[] = [
  { value: 'Mariscos', label: 'Pescados y mariscos' },
  { value: 'Tubérculos', label: 'Tubérculos y raíces' },
  { value: 'Frutas', label: 'Frutas' },
  { value: 'Vegetales', label: 'Vegetales' },
  { value: 'Granos', label: 'Granos y cereales' },
  { value: 'Lácteos', label: 'Lácteos' },
  { value: 'Huevos', label: 'Huevos' },
  { value: 'Ganado', label: 'Ganado' },
];

export const ExploreCatalogView: React.FC<ExploreCatalogViewProps> = ({
  products,
  producers = [],
  favorites,
  initialCategory = 'Todos',
  initialSearch = '',
  onToggleFavorite,
  onAddToCart,
  onSelectProduct,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategories, setSelectedCategories] = useState<ProductCategory[]>(
    initialCategory === 'Todos' ? [] : [initialCategory]
  );
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedProvince, setSelectedProvince] = useState<string>('Todas');
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('Todos');
  const [organicOnly, setOrganicOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number>(500);
  const [addedId, setAddedId] = useState<string | null>(null);

  const provinces = useMemo(
    () => ['Todas', ...DR_PROVINCES.map((p) => p.name)],
    []
  );

  const municipalities = useMemo(() => {
    if (selectedProvince === 'Todas') return ['Todos'];
    return ['Todos', ...getMunicipalitiesByProvince(selectedProvince)];
  }, [selectedProvince]);

  const activeFiltersCount =
    selectedCategories.length +
    (selectedProvince !== 'Todas' ? 1 : 0) +
    (selectedMunicipality !== 'Todos' ? 1 : 0) +
    (organicOnly ? 1 : 0) +
    (maxPrice < 500 ? 1 : 0);

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => p.paused || p.stock > 0)
      .filter(
        (p) =>
          selectedCategories.length === 0 || selectedCategories.includes(p.category)
      )
      .filter((p) =>
        selectedProvince === 'Todas' ? true : p.province === selectedProvince
      )
      .filter((p) =>
        selectedMunicipality === 'Todos'
          ? true
          : p.location.toLowerCase().includes(selectedMunicipality.toLowerCase())
      )
      .filter((p) => (organicOnly ? p.organic : true))
      .filter((p) => p.price <= maxPrice)
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.varietyNote.toLowerCase().includes(q) ||
          p.producerName.toLowerCase().includes(q) ||
          p.farmName.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'newest') return a.publishedAgo.localeCompare(b.publishedAgo);
        return b.rating * b.reviewCount - a.rating * a.reviewCount;
      });
  }, [
    products,
    selectedCategories,
    selectedProvince,
    selectedMunicipality,
    organicOnly,
    maxPrice,
    search,
    sortBy,
  ]);

  const handleQuickAdd = (productId: string) => {
    onAddToCart(productId, 1);
    setAddedId(productId);
    setTimeout(() => {
      setAddedId((cur) => (cur === productId ? null : cur));
    }, 1200);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Search & Filter Trigger */}
      <div className="flex items-center gap-3">
        <div className="flex-1 flex items-center bg-surface-container-high rounded-xl px-4 h-12">
          <Search className="w-5 h-5 text-outline mr-2.5 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar pescados enteros, camarones, frutas, granos..."
            className="bg-transparent w-full text-sm md:text-base text-on-surface placeholder:text-outline focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="p-1 text-outline hover:text-on-surface cursor-pointer"
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label="Filtros avanzados"
          className="relative h-12 px-4 rounded-xl bg-leaf-green text-pure-white flex items-center justify-center gap-2 shadow-sm hover:bg-primary active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-xs font-semibold">Filtros</span>
          {activeFiltersCount > 0 && (
            <span className="w-5 h-5 bg-warm-orange text-pure-white text-xs font-bold rounded-full flex items-center justify-center tabular-nums">
              {activeFiltersCount}
            </span>
          )}
        </button>
      </div>

      {/* Sorting & Count Bar */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-on-surface-variant">
          Mostrando{' '}
          <strong className="text-on-surface tabular-nums">
            {filteredProducts.length}
          </strong>{' '}
          productos disponibles
        </p>

        <div className="relative">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Ordenar productos"
            className="appearance-none bg-surface-container-high text-on-surface text-sm font-medium py-2 pl-3.5 pr-9 rounded-xl focus:outline-none cursor-pointer"
          >
            <option value="popular">Más populares</option>
            <option value="price_asc">Precio: menor a mayor</option>
            <option value="price_desc">Precio: mayor a menor</option>
            <option value="newest">Novedades</option>
          </select>
          <ChevronDown className="w-4 h-4 text-outline absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Product Grid or Empty State */}
      {filteredProducts.length === 0 ? (
        <div className="bg-surface-container-low rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <p className="text-base font-headline font-bold text-on-surface">
            No encontramos productos con esos filtros
          </p>
          <p className="text-sm text-on-surface-variant max-w-md">
            Prueba cambiando las categorías, el municipio o la provincia.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategories([]);
              setSelectedProvince('Todas');
              setSelectedMunicipality('Todos');
              setOrganicOnly(false);
              setMaxPrice(500);
            }}
            className="px-4 py-2 rounded-xl bg-primary text-pure-white text-sm font-semibold cursor-pointer"
          >
            Restablecer filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredProducts.map((product) => {
            const isFav = favorites.includes(product.id);
            const justAdded = addedId === product.id;
            const isAvailable = isProductAvailableForPurchase(product);
            const producer = producers.find((entry) => entry.id === product.producerId);
            const unavailableLabel = product.paused
              ? 'Publicación en actualización'
              : product.stock === 0
              ? 'Agotado'
              : 'Stock muy bajo';

            return (
              <article
                key={product.id}
                className={`bg-pure-white rounded-2xl overflow-hidden shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col justify-between transition-all ${
                  isAvailable ? 'hover:-translate-y-0.5 hover:shadow-md' : 'opacity-70'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product.id)}
                    className="w-full h-full block cursor-pointer"
                  >
                    <MediaCard
                      imageUrl={product.imageUrl}
                      illustration={product.illustration}
                      alt={product.name}
                      grayscale={!isAvailable}
                      className="w-full h-full"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product.id)}
                    aria-label={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                    className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-pure-white/90 backdrop-blur-sm flex items-center justify-center shadow-sm active:scale-90 transition-transform cursor-pointer ${
                      isFav ? 'text-warm-orange' : 'text-outline'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-warm-orange' : ''}`} />
                  </button>
                  <div
                    className={`absolute bottom-2.5 left-2.5 backdrop-blur-sm text-[11px] px-2 py-0.5 rounded-md font-medium ${
                      isAvailable
                        ? 'bg-primary/85 text-pure-white'
                        : 'bg-surface-container-high text-on-surface'
                    }`}
                  >
                    {isAvailable
                      ? `${product.stock} ${product.unit} disp.`
                      : unavailableLabel}
                  </div>
                </div>

                <div className="p-3.5 flex flex-col flex-1 justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1 text-outline text-xs mb-1">
                      <MapPin className="w-3.5 h-3.5 text-leaf-green shrink-0" />
                      <span className="truncate">{product.location}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product.id)}
                      className="text-left w-full cursor-pointer"
                    >
                      <h3 className="text-sm md:text-base font-headline font-bold text-on-surface line-clamp-1 hover:text-leaf-green transition-colors">
                        {product.name}
                      </h3>
                    </button>
                    <p className="text-xs text-leaf-green mt-0.5 truncate">
                      {product.varietyNote}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 min-w-0">
                      {producer?.avatarUrl ? (
                        <img
                          src={producer.avatarUrl}
                          alt=""
                          className="w-5 h-5 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-light-green text-forest-green text-[9px] font-bold flex items-center justify-center shrink-0">
                          {product.producerName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
                        </span>
                      )}
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {product.farmName} · {product.producerName}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2.5 tabular-nums">
                      <div>
                        <span className="text-sm md:text-base text-leaf-green font-headline font-bold">
                          {formatCurrency(product.price)}{' '}
                          <span className="text-xs font-normal text-on-surface-variant">
                            /{product.unit}
                          </span>
                        </span>
                        {hasValidOffer(product) && (
                          <p className="text-xs text-outline">
                            <span className="line-through">{formatCurrency(product.originalPrice!)}</span>
                            <span className="ml-1 font-semibold text-warm-orange">-{product.discountPercent}%</span>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 text-xs">
                        <Star className="w-3.5 h-3.5 text-warm-orange fill-warm-orange" />
                        <span className="font-semibold text-on-surface">{product.rating}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleQuickAdd(product.id)}
                      disabled={!isAvailable}
                      className={`w-full h-10 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                        !isAvailable
                          ? 'bg-surface-container-high text-on-surface-variant cursor-not-allowed'
                          : `text-pure-white cursor-pointer ${
                        justAdded
                          ? 'bg-primary'
                          : 'bg-leaf-green hover:bg-primary active:scale-95'
                            }`
                      }`}
                    >
                      {!isAvailable ? (
                        <span>No disponible ahora</span>
                      ) : justAdded ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>¡Agregado!</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="w-4 h-4" />
                          <span>Agregar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Advanced Filters Modal / Bottom Sheet */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros avanzados"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="bg-pure-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-outline-variant/50 rounded-full mx-auto -mt-1 sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-headline font-bold text-on-surface">
                Filtrar cosechas
              </h2>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-on-surface">
                Productos que buscas
              </p>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-outline-variant/40 divide-y divide-outline-variant/30">
                {CATEGORIES.map(({ value, label }) => (
                  <label
                    key={value}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm text-on-surface cursor-pointer hover:bg-surface-container-low"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(value)}
                      onChange={(event) => {
                        setSelectedCategories((current) =>
                          event.target.checked
                            ? [...current, value]
                            : current.filter((category) => category !== value)
                        );
                      }}
                      className="w-4 h-4 accent-leaf-green"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-on-surface-variant">
                Puedes marcar más de una categoría.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-semibold text-on-surface block">
                Provincia de origen
              </label>
              <select
                value={selectedProvince}
                onChange={(e) => {
                  setSelectedProvince(e.target.value);
                  setSelectedMunicipality('Todos');
                }}
                className="w-full h-11 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            {selectedProvince !== 'Todas' && (
              <div className="space-y-2">
                <label className="text-sm font-semibold text-on-surface block">
                  Municipio / Subprovincia
                </label>
                <select
                  value={selectedMunicipality}
                  onChange={(e) => setSelectedMunicipality(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/40"
                >
                  {municipalities.map((mun) => (
                    <option key={mun} value={mun}>
                      {mun}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label className="font-semibold text-on-surface">Precio máximo</label>
                <span className="font-bold text-leaf-green tabular-nums">
                  {formatCurrency(maxPrice, 0)}
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={500}
                step={10}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-leaf-green"
              />
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-xl bg-surface-container-low cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-on-surface">Solo cultivo orgánico</p>
                <p className="text-xs text-on-surface-variant">
                  Sin pesticidas ni fertilizantes sintéticos
                </p>
              </div>
              <input
                type="checkbox"
                checked={organicOnly}
                onChange={(e) => setOrganicOnly(e.target.checked)}
                className="w-5 h-5 accent-leaf-green rounded"
              />
            </label>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategories([]);
                  setSelectedProvince('Todas');
                  setSelectedMunicipality('Todos');
                  setOrganicOnly(false);
                  setMaxPrice(500);
                }}
                className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-sm font-semibold cursor-pointer"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="flex-1 h-11 rounded-xl bg-primary text-pure-white text-sm font-semibold cursor-pointer"
              >
                Aplicar ({filteredProducts.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
