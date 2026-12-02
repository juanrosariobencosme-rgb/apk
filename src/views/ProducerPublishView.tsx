import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  ChevronDown,
  FileEdit,
  Leaf,
  LocateFixed,
  MapPin,
  Package,
  Sprout,
  Tag,
  X,
} from 'lucide-react';
import { DR_PROVINCES, getMunicipalitiesByProvince } from '../data/dominicanLocations';
import { getProductVarieties } from '../data/productVarieties';
import {
  IllustrationKind,
  Product,
  ProductCategory,
  UserSession,
} from '../types';
import { toPublicDrivers } from '../utils/drivers';
import { getDiscountedPrice } from '../utils/offers';
import { formatCurrency } from '../utils/format';

interface ProducerPublishViewProps {
  session: UserSession;
  onCancel: () => void;
  onPublishProduct: (product: Product) => Promise<void>;
  onSaveDraft: (message: string) => void;
}

export const ProducerPublishView: React.FC<ProducerPublishViewProps> = ({
  session,
  onCancel,
  onPublishProduct,
  onSaveDraft,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory | ''>('');
  const [variety, setVariety] = useState('');
  const [customVariety, setCustomVariety] = useState('');
  const [price, setPrice] = useState('');
  const [offerEnabled, setOfferEnabled] = useState(false);
  const [discountPercent, setDiscountPercent] = useState('');
  const [unit, setUnit] = useState('');
  const [stock, setStock] = useState('');
  const [province, setProvince] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [description, setDescription] = useState('');
  const municipalities = getMunicipalitiesByProvince(province);

  const handleProvinceChange = (newProv: string) => {
    setProvince(newProv);
    setMunicipality('');
  };
  const [availability, setAvailability] = useState<'inmediata' | 'programada'>('inmediata');
  const [organic, setOrganic] = useState(false);
  const [selectedImage, setSelectedImage] = useState('');
  const [illustration, setIllustration] = useState<IllustrationKind>('farm');
  const [imageError, setImageError] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const varietyOptions = getProductVarieties(name);
  const selectedVariety = variety === '__other__' ? customVariety.trim() : variety;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
      setImageError('Elige una imagen de hasta 8 MB.');
      e.target.value = '';
      return;
    }
    setImageError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const image = new Image();
        image.onload = () => {
          const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext('2d');
          if (!context) {
            setImageError('No se pudo procesar la foto seleccionada.');
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const compressedImage = canvas.toDataURL('image/jpeg', 0.68);
          if (compressedImage.length > 1_800_000) {
            setImageError('La imagen comprimida todavía es demasiado grande. Prueba con otra foto.');
            return;
          }
          setSelectedImage(compressedImage);
        };
        image.onerror = () => setImageError('No se pudo abrir la imagen seleccionada.');
        image.src = reader.result;
      }
    };
    reader.onerror = () => setImageError('No se pudo leer la imagen seleccionada.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    const parsedPrice = Number(price);
    const parsedStock = Number(stock);
    const parsedDiscount = Number(discountPercent);
    if (!category || !selectedVariety || !Number.isFinite(parsedPrice) || parsedPrice <= 0 ||
      !Number.isFinite(parsedStock) || parsedStock <= 0 || !province || !municipality || !unit ||
      !selectedImage) {
      setPublishError('Completa los campos obligatorios y agrega una foto para publicar.');
      return;
    }
    if (
      offerEnabled &&
      (!Number.isInteger(parsedDiscount) || parsedDiscount < 1 || parsedDiscount > 99)
    ) {
      setPublishError('El descuento debe ser un número entero entre 1 % y 99 %.');
      return;
    }
    setPublishError('');

    const newProduct: Product = {
      id: `product-${crypto.randomUUID()}`,
      name: name.trim(),
      varietyNote: selectedVariety,
      category,
      price: offerEnabled ? getDiscountedPrice(parsedPrice, parsedDiscount) : parsedPrice,
      originalPrice: offerEnabled ? parsedPrice : undefined,
      discountPercent: offerEnabled ? parsedDiscount : undefined,
      unit,
      stock: parsedStock,
      maxStock: parsedStock,
      producerId: `producer:${session.email.trim().toLowerCase()}`,
      producerName: session.name,
      producerPhone: session.phone,
      producerAvatarUrl: session.avatarUrl,
      producerDrivers: toPublicDrivers(session.drivers),
      producerHasFreight: Boolean(session.hasFreight || session.usesThirdPartyFreight),
      producerHasOwnFreight: session.hasFreight === true,
      producerFreightNote: session.freightNote,
      farmName: session.farmName || session.name,
      location: `${municipality}, ${province}`,
      province,
      rating: 0,
      reviewCount: 0,
      organic,
      featured: false,
      description: description.trim(),
      imageUrl: selectedImage || undefined,
      illustration,
      availability,
      publishedAgo: 'Ahora mismo',
      reviews: [],
    };

    setIsPublishing(true);
    try {
      await onPublishProduct(newProduct);
    } catch (error: unknown) {
      setPublishError(
        error instanceof Error ? error.message : 'No se pudo guardar el producto en el catálogo.'
      );
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-2xl w-full mx-auto">

      {/* Intro Banner */}
      <div className="bg-surface-container-low p-4 rounded-2xl flex items-center gap-3.5 shadow-xs">
        <div className="w-11 h-11 rounded-full bg-primary-fixed flex items-center justify-center text-primary shrink-0">
          <Leaf className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-sm font-headline font-bold text-on-surface">
            ¡Comparte tu cosecha!
          </h2>
          <p className="text-xs text-on-surface-variant">
            Llega directo a compradores locales en la República Dominicana.
          </p>
        </div>
      </div>

      <form
        id="publish-product-form"
        onSubmit={handleSubmit}
        className="flex flex-col gap-4"
      >
        {publishError && (
          <p role="alert" className="rounded-xl bg-error-container px-4 py-3 text-sm text-error">
            {publishError}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface flex items-center justify-between">
            <span>Nombre del producto</span>
            <span className="text-xs text-primary font-medium">Requerido</span>
          </label>
          <div className="relative flex items-center">
            <Sprout className="w-4 h-4 text-outline absolute left-3.5" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setVariety('');
                setCustomVariety('');
              }}
              placeholder="Ej. Camarones Jumbo de Samaná, Chillo o Pulpo"
              className="w-full h-12 pl-10 pr-4 bg-surface-container-low rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">Categoría</label>
          <div className="relative flex items-center">
            <Tag className="w-4 h-4 text-outline absolute left-3.5" />
            <select
              value={category}
              onChange={(e) => {
                const nextCategory = e.target.value as ProductCategory | '';
                setCategory(nextCategory);
                setOrganic(false);
                setIllustration(nextCategory === 'Mariscos' ? 'seafood' : 'farm');
              }}
              required
              className="w-full h-12 pl-10 pr-10 bg-surface-container-low rounded-xl text-sm text-on-surface appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="">Selecciona una categoría</option>
              <option value="Mariscos">Pescados y mariscos</option>
              <option value="Tubérculos">Tubérculos y Raíces</option>
              <option value="Frutas">Frutas</option>
              <option value="Vegetales">Vegetales</option>
              <option value="Granos">Granos y Cereales</option>
              <option value="Lácteos">Quesos y Lácteos</option>
              <option value="Huevos">Huevos de Campo</option>
              <option value="Ganado">Ganado</option>
            </select>
            <ChevronDown className="w-4 h-4 text-outline absolute right-3.5 pointer-events-none" />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">
            Variedad o tipo del producto
          </label>
          <select
            value={variety}
            onChange={(e) => {
              setVariety(e.target.value);
              setCustomVariety('');
            }}
            required
            disabled={!name.trim()}
            className="w-full h-12 px-4 bg-surface-container-low rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
          >
            <option value="">
              {name.trim() ? 'Selecciona una variedad' : 'Primero escribe el nombre del producto'}
            </option>
            {varietyOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
            <option value="__other__">Otra variedad / no aparece</option>
          </select>
          {variety === '__other__' && (
            <input
              type="text"
              required
              value={customVariety}
              onChange={(e) => setCustomVariety(e.target.value)}
              placeholder="Escribe la variedad"
              className="w-full h-12 px-4 bg-surface-container-low rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          )}
          <p className="text-xs text-on-surface-variant">
            Las opciones se ajustan al nombre que escribas. Si no encuentras tu variedad, selecciónala como otra y escríbela.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-on-surface">
              Precio normal (RD$)
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-xs font-semibold text-outline">
                RD$
              </span>
              <input
                type="number"
                min={1}
                step="0.5"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="25.00"
                className="w-full h-12 pl-12 pr-4 bg-surface-container-low rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
              />
            </div>
          </div>

          <section className="rounded-xl border border-outline-variant/40 bg-surface-container-low p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={offerEnabled}
                onChange={(event) => setOfferEnabled(event.target.checked)}
                className="mt-1 h-4 w-4 accent-leaf-green"
              />
              <span>
                <span className="block text-sm font-semibold text-on-surface">
                  Publicar este producto con oferta
                </span>
                <span className="mt-1 block text-xs text-on-surface-variant">
                  La oferta aparecerá en Inicio y el comprador pagará el precio rebajado.
                </span>
              </span>
            </label>
            {offerEnabled && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 sm:items-end">
                <div>
                  <label htmlFor="discount-percent" className="mb-1.5 block text-sm font-semibold text-on-surface">
                    Descuento (%)
                  </label>
                  <input
                    id="discount-percent"
                    type="number"
                    min={1}
                    max={99}
                    step={1}
                    required
                    value={discountPercent}
                    onChange={(event) => setDiscountPercent(event.target.value)}
                    placeholder="Ej. 15"
                    className="h-12 w-full rounded-xl bg-surface-container px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
                <p className="text-sm text-on-surface-variant">
                  {Number.isFinite(Number(price)) && Number(price) > 0 &&
                  Number.isInteger(Number(discountPercent)) &&
                  Number(discountPercent) >= 1 &&
                  Number(discountPercent) <= 99
                    ? `Precio de oferta: ${formatCurrency(getDiscountedPrice(Number(price), Number(discountPercent)))}`
                    : 'El descuento debe estar entre 1 % y 99 %.'}
                </p>
              </div>
            )}
          </section>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-on-surface">Unidad</label>
            <div className="relative flex items-center">
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
                className="w-full h-12 px-4 pr-10 bg-surface-container-low rounded-xl text-sm text-on-surface appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="">Selecciona una unidad</option>
                <option value="libra">por libra</option>
                <option value="quintal">por quintal</option>
                <option value="tonelada">por tonelada</option>
                <option value="unidad">por unidad</option>
                <option value="saco">por saco</option>
                <option value="caja">por caja</option>
                <option value="docena">por docena</option>
                <option value="racimo">por racimo</option>
                <option value="kilo">por kilo</option>
                <option value="cartón">por cartón</option>
              </select>
              <ChevronDown className="w-4 h-4 text-outline absolute right-3.5 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">
            Cantidad disponible ({unit})
          </label>
          <div className="relative flex items-center">
            <Package className="w-4 h-4 text-outline absolute left-3.5" />
            <input
              type="number"
              min={1}
              required
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder={`Ej. 50 ${unit}`}
              className="w-full h-12 pl-10 pr-4 bg-surface-container-low rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-on-surface">
              Provincia de la cosecha
            </label>
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-outline absolute left-3.5 pointer-events-none" />
              <select
                value={province}
                onChange={(e) => handleProvinceChange(e.target.value)}
                required
                className="w-full h-12 pl-10 pr-10 bg-surface-container-low rounded-xl text-sm text-on-surface appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="">Selecciona una provincia</option>
                {DR_PROVINCES.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-outline absolute right-3.5 pointer-events-none" />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-on-surface">
              Municipio / Subprovincia
            </label>
            <div className="relative flex items-center">
              <LocateFixed className="w-4 h-4 text-leaf-green absolute left-3.5 pointer-events-none" />
              <select
                value={municipality}
                onChange={(e) => setMunicipality(e.target.value)}
                required
                className="w-full h-12 pl-10 pr-10 bg-surface-container-low rounded-xl text-sm text-on-surface appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="">Selecciona un municipio</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-outline absolute right-3.5 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-on-surface">
            Descripción detallada
          </label>
          <div className="relative flex">
            <FileEdit className="w-4 h-4 text-outline absolute left-3.5 top-3.5" />
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={category === 'Mariscos'
                ? 'Indica la especie, si proviene del mar o río, su estado y cómo se entrega. No publiques filetes ni carne procesada en esta categoría.'
                : 'Describe el producto, su calidad, origen y forma de entrega.'}
              className="w-full pl-10 pr-4 py-3 bg-surface-container-low rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>
        </div>

        {/* Photos Section */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-on-surface">
            Fotografías de la cosecha
          </label>
          {imageError && <p role="alert" className="text-sm text-error">{imageError}</p>}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="grid grid-cols-3 gap-3">
            {selectedImage ? (
              <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-container-high shadow-xs">
                <img
                  src={selectedImage}
                  alt="Vista previa de cosecha"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage('');
                    setImageError('');
                  }}
                  aria-label="Quitar foto"
                  className="absolute top-1.5 right-1.5 w-6 h-6 bg-inverse-surface/80 text-pure-white rounded-full flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="aspect-square rounded-xl bg-surface-container-low flex items-center justify-center text-xs text-on-surface-variant p-2 text-center">
                Sin foto seleccionada
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="aspect-square rounded-xl bg-surface-container-low border-2 border-dashed border-outline-variant flex flex-col items-center justify-center gap-1.5 text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
            >
              <Camera className="w-6 h-6 text-primary" />
              <span className="text-xs font-medium">Subir foto</span>
            </button>

          </div>
        </div>

        {/* Organic toggle + Availability */}
        <label className="flex items-center justify-between p-3.5 rounded-xl bg-surface-container-low cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              Cultivo orgánico certificado / natural
            </p>
            <p className="text-xs text-on-surface-variant">
              Destaca tu cosecha para compradores orgánicos
            </p>
          </div>
          <input
            type="checkbox"
            checked={organic}
            onChange={(e) => setOrganic(e.target.checked)}
            className="w-5 h-5 accent-primary rounded"
          />
        </label>

        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-on-surface">
            Disponibilidad
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label
              className={`flex items-center gap-3 p-3.5 rounded-xl cursor-pointer border ${
                availability === 'inmediata'
                  ? 'bg-light-green/30 border-leaf-green'
                  : 'bg-surface-container-low border-transparent'
              }`}
            >
              <input
                type="radio"
                name="availability"
                checked={availability === 'inmediata'}
                onChange={() => setAvailability('inmediata')}
                className="accent-primary"
              />
              <div>
                <p className="text-sm font-semibold text-on-surface">Inmediata</p>
                <p className="text-xs text-on-surface-variant">Listo para despachar</p>
              </div>
            </label>

            <label
              className={`flex items-center gap-3 p-3.5 rounded-xl cursor-pointer border ${
                availability === 'programada'
                  ? 'bg-light-green/30 border-leaf-green'
                  : 'bg-surface-container-low border-transparent'
              }`}
            >
              <input
                type="radio"
                name="availability"
                checked={availability === 'programada'}
                onChange={() => setAvailability('programada')}
                className="accent-primary"
              />
              <div>
                <p className="text-sm font-semibold text-on-surface">Programada</p>
                <p className="text-xs text-on-surface-variant">Próximos días</p>
              </div>
            </label>
          </div>
        </div>

        {/* Responsive Sticky Bottom Bar */}
        <div className="sticky bottom-0 -mx-3.5 sm:mx-0 sm:rounded-2xl bg-surface/95 backdrop-blur-xl p-4 border-t sm:border border-outline-variant/30 flex items-center gap-3 z-30 pb-safe mt-2">
          <button
            type="button"
            onClick={() => onSaveDraft('Borrador guardado exitosamente en tu finca.')}
            className="flex-1 h-12 rounded-xl bg-surface-container text-on-surface text-sm font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            Guardar borrador
          </button>
          <button
            type="submit"
            disabled={isPublishing}
            className="flex-1 h-12 rounded-xl bg-primary text-pure-white text-sm font-semibold shadow-sm hover:bg-primary-container transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{isPublishing ? 'Publicando…' : 'Publicar producto'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
