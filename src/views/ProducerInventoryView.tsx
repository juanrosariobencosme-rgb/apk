import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Edit3,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Product } from '../types';
import { formatCurrencyCompact } from '../utils/format';
import { MediaCard } from '../components/MediaCard';

interface ProducerInventoryViewProps {
  products: Product[];
  onUpdateStock: (productId: string, newStock: number) => void;
  onUpdatePrice: (productId: string, newPrice: number) => void;
  onTogglePause: (productId: string) => void;
  onDeleteProduct: (productId: string) => void;
  onGoToPublish: () => void;
}

type InventoryFilter = 'todos' | 'activos' | 'bajo_stock' | 'agotados';

export const ProducerInventoryView: React.FC<ProducerInventoryViewProps> = ({
  products,
  onUpdateStock,
  onUpdatePrice,
  onTogglePause,
  onDeleteProduct,
  onGoToPublish,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InventoryFilter>('todos');
  const [modalState, setModalState] = useState<{
    type: 'stock' | 'price';
    product: Product;
    value: string;
  } | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  const activeCount = products.filter((p) => !p.paused && p.stock > 15).length;
  const lowStockCount = products.filter((p) => !p.paused && p.stock > 0 && p.stock <= 15).length;
  const outCount = products.filter((p) => p.stock === 0 || p.paused).length;

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (filter === 'activos') return !p.paused && p.stock > 0;
        if (filter === 'bajo_stock') return !p.paused && p.stock > 0 && p.stock <= 15;
        if (filter === 'agotados') return p.stock === 0 || p.paused;
        return true;
      })
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.varietyNote.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      });
  }, [products, filter, search]);

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState) return;
    const numericVal = Math.max(0, Number(modalState.value));
    if (Number.isNaN(numericVal)) return;

    if (modalState.type === 'stock') {
      onUpdateStock(modalState.product.id, Math.round(numericVal));
    } else {
      onUpdatePrice(modalState.product.id, Math.max(1, numericVal));
    }
    setModalState(null);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header + CTA */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Inventario de Cosechas
          </h1>
          <p className="text-xs md:text-sm text-on-surface-variant">
            Administra existencias, precios y disponibilidad de tu finca
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToPublish}
          className="flex items-center gap-1.5 bg-primary text-pure-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm hover:bg-primary-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Cosecha</span>
        </button>
      </div>

      {/* 3 Stats Grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-surface-container-low p-3.5 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-on-surface-variant">Activos</span>
            <CheckCircle2 className="w-4 h-4 text-leaf-green" />
          </div>
          <div>
            <span className="text-xl font-headline font-bold text-on-surface tabular-nums">
              {activeCount + lowStockCount}
            </span>
            <p className="text-[11px] text-on-surface-variant">En venta</p>
          </div>
        </div>

        <div className="bg-surface-container-low p-3.5 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-on-surface-variant">Bajo Stock</span>
            <AlertTriangle className="w-4 h-4 text-amber-700" />
          </div>
          <div>
            <span className="text-xl font-headline font-bold text-amber-800 tabular-nums">
              {lowStockCount}
            </span>
            <p className="text-[11px] text-amber-700/90 tabular-nums">&le; 15 unidades</p>
          </div>
        </div>

        <div className="bg-surface-container-low p-3.5 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-on-surface-variant">Agotados</span>
            <Ban className="w-4 h-4 text-error" />
          </div>
          <div>
            <span className="text-xl font-headline font-bold text-error tabular-nums">
              {outCount}
            </span>
            <p className="text-[11px] text-on-surface-variant">Pausados</p>
          </div>
        </div>
      </div>

      {/* Search & Filter Chips */}
      <div className="flex flex-col gap-3">
        <div className="relative flex items-center flex-1">
          <Search className="w-4 h-4 text-outline absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o variedad..."
            className="w-full h-11 bg-surface-container-low text-sm text-on-surface placeholder:text-outline pl-10 pr-4 rounded-xl outline-none focus:ring-2 focus:ring-forest-green/40"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: 'todos' as InventoryFilter, label: `Todos (${products.length})` },
            { id: 'activos' as InventoryFilter, label: `Activos (${activeCount + lowStockCount})` },
            { id: 'bajo_stock' as InventoryFilter, label: `Bajo stock (${lowStockCount})` },
            { id: 'agotados' as InventoryFilter, label: `Agotados (${outCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                filter === tab.id
                  ? 'bg-primary text-pure-white shadow-xs'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filteredProducts.map((item) => {
          const isOut = item.stock === 0 || item.paused;
          const isLow = !isOut && item.stock <= 15;
          const pct = Math.min(100, Math.round((item.stock / Math.max(1, item.maxStock)) * 100));

          return (
            <article
              key={item.id}
              className={`bg-surface-container-lowest p-4 rounded-2xl shadow-[0_4px_14px_rgba(27,67,50,0.05)] flex flex-col justify-between gap-4 border ${
                isLow
                  ? 'border-amber-300 bg-amber-50/20'
                  : 'border-outline-variant/20'
              } ${item.paused && item.stock > 0 ? 'opacity-70' : ''}`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 shadow-xs">
                  <MediaCard
                    imageUrl={item.imageUrl}
                    illustration={item.illustration}
                    alt={item.name}
                    grayscale={isOut}
                    className="w-full h-full"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold mb-1 ${
                          isOut
                            ? 'bg-error-container text-error'
                            : isLow
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-light-green text-leaf-green'
                        }`}
                      >
                        {isOut ? 'Agotado / Pausado' : item.category}
                      </span>
                      <h2 className="text-base font-headline font-bold text-on-surface truncate">
                        {item.name}
                      </h2>
                    </div>

                    <span className="text-sm font-headline font-bold text-primary whitespace-nowrap tabular-nums">
                      {formatCurrencyCompact(item.price)}{' '}
                      <span className="text-xs font-normal text-on-surface-variant">
                        / {item.unit === 'libra' ? 'lb' : item.unit === 'unidad' ? 'un' : item.unit}
                      </span>
                    </span>
                  </div>

                  <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                    {item.varietyNote}
                  </p>

                  {/* Stock Progress */}
                  <div className="mt-3">
                    <div className="flex justify-between items-center text-xs mb-1 tabular-nums">
                      <span
                        className={
                          isOut
                            ? 'text-error font-medium'
                            : isLow
                            ? 'text-amber-700 font-medium inline-flex items-center gap-1'
                            : 'text-on-surface-variant'
                        }
                      >
                        {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                        {isOut
                          ? 'Sin stock disponible:'
                          : isLow
                          ? 'Bajo stock:'
                          : 'Stock disponible:'}
                      </span>
                      <span
                        className={`font-headline font-bold ${
                          isOut
                            ? 'text-error'
                            : isLow
                            ? 'text-amber-700'
                            : 'text-leaf-green'
                        }`}
                      >
                        {item.stock} {item.unit}
                      </span>
                    </div>
                    <div className="w-full bg-surface-container h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isOut ? 'bg-error' : isLow ? 'bg-amber-500' : 'bg-leaf-green'
                        }`}
                        style={{ width: `${isOut ? 0 : Math.max(8, pct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
                <span
                  className={`text-xs ${
                    isOut
                      ? 'text-error font-medium'
                      : isLow
                      ? 'text-amber-700 font-medium'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {isOut
                    ? 'Pausado automáticamente'
                    : isLow
                    ? '¡Quedan pocas unidades!'
                    : `Publicado · ${item.publishedAgo}`}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setModalState({
                        type: 'stock',
                        product: item,
                        value: String(item.stock),
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                      isOut
                        ? 'bg-primary text-pure-white'
                        : isLow
                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                        : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>{isOut ? 'Reponer' : 'Stock'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setModalState({
                        type: 'price',
                        product: item,
                        value: String(item.price),
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Precio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTogglePause(item.id)}
                    title={item.paused ? 'Reanudar publicación' : 'Pausar publicación'}
                    aria-label={item.paused ? 'Reanudar publicación' : 'Pausar publicación'}
                    className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {item.paused ? (
                      <PlayCircle className="w-4 h-4 text-leaf-green" />
                    ) : (
                      <PauseCircle className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingProduct(item)}
                    title="Eliminar producto"
                    aria-label={`Eliminar ${item.name} del inventario`}
                    className="w-8 h-8 rounded-lg bg-error-container/70 hover:bg-error-container text-error flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Stock / Price Edit Modal */}
      {modalState && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalState(null)}
        >
          <form
            onSubmit={handleSaveModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-headline font-bold text-on-surface">
                {modalState.type === 'stock'
                  ? `Stock: ${modalState.product.name}`
                  : `Precio: ${modalState.product.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-on-surface-variant">
              {modalState.type === 'stock'
                ? `Actualiza las unidades disponibles actualmente en tu finca (${modalState.product.unit}).`
                : `Establece el nuevo precio por ${modalState.product.unit} en pesos dominicanos (RD$).`}
            </p>

            <div>
              <label className="text-xs font-semibold text-on-surface-variant block mb-1.5">
                {modalState.type === 'stock' ? 'Nueva cantidad en stock' : 'Precio en RD$'}
              </label>
              <input
                type="number"
                min={modalState.type === 'price' ? 1 : 0}
                required
                value={modalState.value}
                onChange={(e) =>
                  setModalState((prev) =>
                    prev ? { ...prev, value: e.target.value } : null
                  )
                }
                className="w-full h-12 bg-surface-container-low text-on-surface px-4 rounded-xl font-headline font-bold text-base outline-none focus:ring-2 focus:ring-forest-green tabular-nums"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 h-11 rounded-xl bg-primary text-pure-white text-sm font-semibold shadow-sm cursor-pointer"
              >
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingProduct && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
          onClick={() => setDeletingProduct(null)}
        >
          <div
            className="bg-surface-container-lowest w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-error-container text-error flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 id="delete-product-title" className="text-lg font-headline font-bold text-on-surface">
                  Eliminar producto
                </h2>
                <p className="mt-1 text-sm text-on-surface-variant">
                  ¿Seguro que deseas eliminar “{deletingProduct.name}” del inventario? Esta acción no se puede deshacer.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProduct(deletingProduct.id);
                  setDeletingProduct(null);
                }}
                className="flex-1 h-11 rounded-xl bg-error text-pure-white text-sm font-semibold cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
