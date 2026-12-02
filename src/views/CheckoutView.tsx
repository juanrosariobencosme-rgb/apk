import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Handshake,
  Info,
  Map as MapIcon,
  Navigation,
  PackageCheck,
  Phone,
  ReceiptText,
  Truck,
  User,
} from 'lucide-react';
import {
  DR_PROVINCES,
  getLocationCoords,
  getMunicipalitiesByProvince,
} from '../data/dominicanLocations';
import {
  CartItem,
  DeliveryMethod,
  Order,
  PaymentMethod,
  Product,
  ProducerTransferAccount,
  UserSession,
} from '../types';
import { formatCurrency } from '../utils/format';
import { MediaCard } from '../components/MediaCard';
import {
  apiFetch as fetch,
  apiUrl,
  shouldUseLocalDemoBehavior,
} from '../utils/api';
import { getDrivingDistanceKm } from '../utils/routing';
import { getWarrantyPolicyDescription } from '../utils/warranty';
import {
  DEMO_PRODUCER_ID,
  DEMO_TRANSFER_ACCOUNT,
} from '../data/demoFixtures';
import {
  formatDominicanPhone,
  isValidDominicanPhone,
  normalizeDominicanPhone,
} from '../utils/phone';

const FREIGHT_RATE_PER_KM = 75;

type RouteQuoteState =
  | { status: 'loading' }
  | { status: 'ready'; distanceKm: number }
  | { status: 'error'; message: string };

interface CheckoutViewProps {
  cart: CartItem[];
  products: Product[];
  session: UserSession;
  onBackToCart: () => void;
  onPlaceOrder: (orders: Order[]) => Promise<void>;
}

type TransferAccountState =
  | { status: 'loading' }
  | { status: 'ready'; account: ProducerTransferAccount | null }
  | { status: 'error'; message: string };

function parseSessionProvince(loc: string): { province: string; municipality: string } {
  const parts = loc.split(',').map((s) => s.trim());
  if (parts.length >= 2) {
    const maybeProv = parts[parts.length - 1];
    const maybeMuni = parts.slice(0, -1).join(', ');
    if (maybeProv === 'D.N.' || maybeProv === 'Distrito Nacional') {
      return { province: 'Distrito Nacional', municipality: 'Santo Domingo de Guzmán' };
    }
    const matched = DR_PROVINCES.find((p) => p.name.toLowerCase() === maybeProv.toLowerCase());
    if (matched) {
      const muniMatch = matched.municipalities.find(
        (m) => m.toLowerCase() === maybeMuni.toLowerCase()
      );
      return {
        province: matched.name,
        municipality: muniMatch || '',
      };
    }
  }
  return { province: '', municipality: '' };
}

function approximateDrivingDistanceKm(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(destination.lat - origin.lat);
  const longitudeDelta = toRadians(destination.lng - origin.lng);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(origin.lat)) *
      Math.cos(toRadians(destination.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const directDistance = 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  return Math.max(1, Number((directDistance * 1.3).toFixed(1)));
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  cart,
  products,
  session,
  onBackToCart,
  onPlaceOrder,
}) => {
  const defaultLoc = useMemo(() => parseSessionProvince(session.location), [session.location]);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [fullName, setFullName] = useState(session.name || '');
  const [phone, setPhone] = useState(session.phone || '');
  const [province, setProvince] = useState(defaultLoc.province);
  const [municipality, setMunicipality] = useState(defaultLoc.municipality);
  const [deliveryWindow, setDeliveryWindow] = useState<'manana' | 'tarde'>('manana');
  const municipalities = getMunicipalitiesByProvince(province);

  const handleProvinceChange = (newProv: string) => {
    setProvince(newProv);
    setMunicipality('');
  };
  const [address, setAddress] = useState('');
  const [referencePoint, setReferencePoint] = useState('');
  const [deliveryMethodByProducer, setDeliveryMethodByProducer] = useState<
    Record<string, DeliveryMethod>
  >({});
  const [routeQuotes, setRouteQuotes] = useState<Record<string, RouteQuoteState>>({});
  const [warrantyConsent, setWarrantyConsent] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('contra_entrega');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const lineItems = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        return {
          product,
          quantity: item.quantity,
          subtotal: product.price * item.quantity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, products]);

  const subtotal = lineItems.reduce((sum, item) => sum + item.subtotal, 0);
  const checkoutProducers = useMemo(() => {
    const producerMap = new Map<
      string,
      {
        id: string;
        name: string;
        farmName: string;
        hasFreight: boolean;
        hasOwnFreight: boolean;
      }
    >();
    lineItems.forEach(({ product }) => {
      const current = producerMap.get(product.producerId);
      producerMap.set(product.producerId, {
        id: product.producerId,
        name: product.producerName,
        farmName: product.farmName,
        hasFreight: (current?.hasFreight ?? true) && product.producerHasFreight === true,
        hasOwnFreight:
          (current?.hasOwnFreight ?? true) && product.producerHasOwnFreight === true,
      });
    });
    return [...producerMap.values()];
  }, [lineItems]);
  const hasDeliveryByProducer = useMemo(
    () => Object.fromEntries(checkoutProducers.map((producer) => [producer.id, producer.hasFreight])),
    [checkoutProducers]
  );
  const deliveryMethodForProducer = (producerId: string): DeliveryMethod =>
    !hasDeliveryByProducer[producerId]
      ? 'retiro'
      : deliveryMethodByProducer[producerId] || 'domicilio';
  const hasHomeDelivery = checkoutProducers.some(
    (producer) => deliveryMethodForProducer(producer.id) === 'domicilio'
  );
  const canPayOnDelivery = checkoutProducers.length > 0 && checkoutProducers.every(
    (producer) =>
      producer.hasOwnFreight &&
      deliveryMethodForProducer(producer.id) === 'domicilio'
  );
  const hasWarrantyPolicies = lineItems.some(({ product }) => Boolean(product.warrantyPolicy));
  const deliveryCostByProducer = useMemo(
    () =>
      Object.fromEntries(
        checkoutProducers.map((producer) => {
          const route = routeQuotes[producer.id];
          const billableDistanceKm =
            route?.status === 'ready'
              ? Math.round(route.distanceKm * 100) / 100
              : 0;
          const cost =
            producer.hasFreight &&
            deliveryMethodForProducer(producer.id) === 'domicilio' &&
            route?.status === 'ready'
              ? Math.round(billableDistanceKm * FREIGHT_RATE_PER_KM)
              : 0;
          return [producer.id, cost];
        })
      ),
    [checkoutProducers, deliveryMethodByProducer, routeQuotes, hasDeliveryByProducer]
  );
  const deliveryCost = Object.values(deliveryCostByProducer).reduce(
    (sum, cost) => sum + cost,
    0
  );
  const warrantyFeeByProducer = useMemo(
    () =>
      Object.fromEntries(
        checkoutProducers.map((producer) => {
          const fee = lineItems
            .filter(
              ({ product }) =>
                product.producerId === producer.id &&
                product.warrantyPolicy === 'protection_fee_7_percent'
            )
            .reduce((sum, item) => sum + item.subtotal * 0.07, 0);
          return [producer.id, Math.round(fee)];
        })
      ),
    [checkoutProducers, lineItems]
  );
  const warrantyFee = Object.values(warrantyFeeByProducer).reduce(
    (sum, fee) => sum + fee,
    0
  );
  const total = subtotal + deliveryCost + warrantyFee;
  const [transferAccounts, setTransferAccounts] = useState<
    Record<string, TransferAccountState>
  >({});

  useEffect(() => {
    setDeliveryMethodByProducer((current) =>
      Object.fromEntries(
        checkoutProducers.map((producer) => [
          producer.id,
          producer.hasFreight
            ? current[producer.id] || 'domicilio'
            : 'retiro',
        ])
      )
    );
  }, [checkoutProducers]);

  useEffect(() => {
    if (canPayOnDelivery || paymentMethod !== 'contra_entrega') return;
    setPaymentMethod('transferencia');
  }, [canPayOnDelivery, paymentMethod]);

  useEffect(() => {
    const controller = new AbortController();
    const producersNeedingRoutes = checkoutProducers.filter(
      (producer) =>
        producer.hasFreight &&
        deliveryMethodForProducer(producer.id) === 'domicilio'
    );

    if (producersNeedingRoutes.length === 0) {
      setRouteQuotes({});
      return () => controller.abort();
    }

    setRouteQuotes((current) => ({
      ...current,
      ...Object.fromEntries(
        producersNeedingRoutes.map((producer) => [producer.id, { status: 'loading' }])
      ),
    }));

    Promise.all(
      producersNeedingRoutes.map(async (producer) => {
        const product = lineItems.find(
          (item) => item.product.producerId === producer.id
        )?.product;
        if (!product) {
          return [producer.id, {
            status: 'error',
            message: 'No se encontró el origen de esta finca.',
          }] as const;
        }
        try {
          const origin = getLocationCoords(
            product.province,
            product.location.split(',')[0]?.trim()
          );
          const destination = getLocationCoords(province, municipality);
          const distanceKm = shouldUseLocalDemoBehavior(session.backendToken)
            ? approximateDrivingDistanceKm(origin, destination)
            : await getDrivingDistanceKm(origin, destination, controller.signal);
          return [producer.id, { status: 'ready', distanceKm }] as const;
        } catch (error: unknown) {
          return [producer.id, {
            status: 'error',
            message: error instanceof Error
              ? error.message
              : 'No se pudo calcular la distancia del flete.',
          }] as const;
        }
      })
    ).then((entries) => {
      if (!controller.signal.aborted) {
        setRouteQuotes(Object.fromEntries(entries));
      }
    });

    return () => controller.abort();
  }, [
    checkoutProducers,
    deliveryMethodByProducer,
    lineItems,
    municipality,
    province,
    session.backendToken,
    hasDeliveryByProducer,
  ]);

  useEffect(() => {
    if (paymentMethod !== 'transferencia') {
      setTransferAccounts({});
      return;
    }

    if (shouldUseLocalDemoBehavior(session.backendToken)) {
      setTransferAccounts(Object.fromEntries(
        checkoutProducers.map((producer) => [
          producer.id,
          {
            status: 'ready',
            account: producer.id === DEMO_PRODUCER_ID
              ? DEMO_TRANSFER_ACCOUNT
              : null,
          },
        ])
      ));
      return;
    }

    const controller = new AbortController();
    setTransferAccounts(Object.fromEntries(
      checkoutProducers.map((producer) => [producer.id, { status: 'loading' }])
    ));

    Promise.all(checkoutProducers.map(async (producer) => {
      try {
        const response = await fetch(
          apiUrl(`/api/producers/${encodeURIComponent(producer.id)}/transfer-account`),
          { signal: controller.signal }
        );
        if (!response.ok) {
          throw new Error('No se pudieron cargar los datos bancarios.');
        }
        const result = await response.json() as { account: ProducerTransferAccount | null };
        return [producer.id, { status: 'ready', account: result.account }] as const;
      } catch (error: unknown) {
        return [
          producer.id,
          {
            status: 'error',
            message: error instanceof Error
              ? error.message
              : 'No se pudieron cargar los datos bancarios.',
          },
        ] as const;
      }
    })).then((entries) => {
      if (!controller.signal.aborted) {
        setTransferAccounts(Object.fromEntries(entries));
      }
    });

    return () => controller.abort();
  }, [paymentMethod, checkoutProducers, session.backendToken]);

  const steps = [
    { num: 1, label: 'Entrega' },
    { num: 2, label: 'Método' },
    { num: 3, label: 'Pago' },
    { num: 4, label: 'Resumen' },
  ] as const;

  const nextButtonLabel = isSubmitting
    ? 'Confirmando pedido...'
    : step === 1
      ? 'Continuar al método'
      : step === 2
      ? 'Continuar al pago'
      : step === 3
      ? 'Revisar resumen'
      : 'Confirmar pedido';

  const paymentLabels: Record<PaymentMethod, string> = {
    contra_entrega: 'Pago contra entrega en efectivo',
    transferencia: 'Transferencia bancaria (datos por coordinar)',
    tarjeta: 'Tarjeta (cobro por coordinar)',
    credito: 'Pago a crédito (acordado con el productor)',
  };
  const paymentOptions = [
    {
      value: 'contra_entrega' as const,
      label: 'Pago contra entrega',
      description: 'Paga en efectivo al recibir tu pedido.',
      icon: Handshake,
    },
    {
      value: 'transferencia' as const,
      label: 'Transferencia bancaria',
      description: 'El productor te compartirá sus datos bancarios para completar el pago.',
      icon: Building2,
    },
    {
      value: 'tarjeta' as const,
      label: 'Tarjeta',
      description: 'Coordina el cobro con el productor. La app no procesa pagos ni verifica la titularidad de la tarjeta.',
      icon: CreditCard,
    },
    {
      value: 'credito' as const,
      label: 'A crédito',
      description: 'Sujeto a la aprobación y condiciones acordadas directamente con el productor.',
      icon: CreditCard,
    },
  ].filter((option) => option.value !== 'contra_entrega' || canPayOnDelivery);
  const transferAccountDetails = checkoutProducers.map((producer) => {
    const state = transferAccounts[producer.id];
    return (
      <div key={producer.id} className="rounded-xl bg-surface-container-low p-3.5">
        <p className="text-sm font-semibold text-on-surface">{producer.farmName}</p>
        {state?.status === 'loading' || !state ? (
          <p className="mt-1 text-xs text-on-surface-variant">Cargando datos bancarios…</p>
        ) : state.status === 'error' ? (
          <p role="alert" className="mt-1 text-xs text-error">{state.message}</p>
        ) : state.account ? (
          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div><dt className="text-on-surface-variant">Banco</dt><dd className="font-semibold text-on-surface">{state.account.bankName}</dd></div>
            <div><dt className="text-on-surface-variant">Tipo de cuenta</dt><dd className="font-semibold text-on-surface">{state.account.accountType === 'ahorro' ? 'Ahorros' : 'Corriente'}</dd></div>
            <div><dt className="text-on-surface-variant">Titular</dt><dd className="font-semibold text-on-surface">{state.account.accountHolder}</dd></div>
            <div><dt className="text-on-surface-variant">Número de cuenta</dt><dd className="font-semibold text-on-surface select-all">{state.account.accountNumber}</dd></div>
          </dl>
        ) : (
          <p className="mt-1 text-xs text-error">
            El productor todavía no ha registrado una cuenta. Elige otro método de pago o comunícate con la finca.
          </p>
        )}
      </div>
    );
  });

  const handleNext = async () => {
    if (isSubmitting) return;
    if (step === 1) {
      if (
        !fullName.trim() ||
        !phone.trim() ||
        (hasHomeDelivery && !address.trim()) ||
        !province ||
        !municipality
      ) {
        setFormError(
          hasHomeDelivery
            ? 'Completa tu nombre, teléfono, dirección, provincia y municipio para continuar.'
            : 'Completa tu nombre, teléfono, provincia y municipio para continuar.'
        );
        return;
      }
      if (!isValidDominicanPhone(phone)) {
        setFormError('Ingresa un teléfono válido con el formato 000-000-0000.');
        return;
      }
      setFormError(null);
      setStep(2);
      return;
    }
    if (step === 2) {
      const routeError = checkoutProducers.find((producer) => {
        if (deliveryMethodForProducer(producer.id) !== 'domicilio') return false;
        return routeQuotes[producer.id]?.status !== 'ready';
      });
      if (routeError) {
        const quote = routeQuotes[routeError.id];
        setFormError(
          quote?.status === 'error'
            ? quote.message
            : 'Espera a que se calcule la distancia de cada finca para continuar.'
        );
        return;
      }
      setFormError(null);
      setStep(3);
      return;
    }
    if (step === 3) {
      setStep(4);
      return;
    }
    if (
      paymentMethod === 'transferencia' &&
      checkoutProducers.some((producer) => {
        const state = transferAccounts[producer.id];
        return state?.status !== 'ready' || !state.account;
      })
    ) {
      setFormError('No puedes confirmar una transferencia hasta que carguen las cuentas bancarias de todos los productores.');
      setStep(3);
      return;
    }
    if (hasWarrantyPolicies && !warrantyConsent) {
      setFormError('Debes aceptar las condiciones de garantía de los productos para continuar.');
      setStep(3);
      return;
    }

    const unavailableItem = cart.find((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return (
        !product ||
        product.paused ||
        product.stock <= 5 ||
        item.quantity > product.stock
      );
    });
    if (unavailableItem) {
      setFormError(
        'Hay un producto pausado o con existencias insuficientes. Vuelve al carrito para ajustar tu pedido.'
      );
      return;
    }

    const initials = fullName
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    if (lineItems.length === 0) {
      setFormError('No hay productos válidos para crear el pedido.');
      return;
    }
    const destCoords = getLocationCoords(province, municipality);
    const now = new Date().toISOString();
    const newOrders: Order[] = checkoutProducers.map((producer) => {
      const producerItems = lineItems.filter(
        ({ product }) => product.producerId === producer.id
      );
      const firstProduct = producerItems[0].product;
      const orderId = `MM-${crypto.randomUUID().toUpperCase()}`;
      const producerSubtotal = producerItems.reduce(
        (sum, item) => sum + item.subtotal,
        0
      );
      const routeQuote = routeQuotes[producer.id];
      const originCoords = getLocationCoords(
        firstProduct.province,
        firstProduct.location.split(',')[0]?.trim()
      );

      return {
        id: orderId,
        createdAt: now,
        createdAtLabel: 'Ahora mismo',
        status: 'nuevo',
        producerId: producer.id,
        buyerName: fullName.trim(),
        buyerEmail: session.email,
        buyerAvatarUrl: session.avatarUrl,
        buyerInitials: initials,
        buyerPhone: normalizeDominicanPhone(phone),
        buyerAddress:
          deliveryMethodForProducer(producer.id) === 'domicilio'
            ? address.trim()
            : `Retiro coordinado en ${producer.farmName}`,
        province,
        municipality,
        referencePoint: referencePoint.trim(),
        deliveryMethod: deliveryMethodForProducer(producer.id),
        paymentMethod,
        deliveryCost: deliveryCostByProducer[producer.id] || 0,
        deliveryDistanceKm:
          routeQuote?.status === 'ready'
            ? Number(routeQuote.distanceKm.toFixed(2))
            : 0,
        freightRatePerKm:
          deliveryMethodForProducer(producer.id) === 'domicilio'
            ? FREIGHT_RATE_PER_KM
            : 0,
        subtotal: producerSubtotal,
        warrantyFee: warrantyFeeByProducer[producer.id] || 0,
        total:
          producerSubtotal +
          (deliveryCostByProducer[producer.id] || 0) +
          (warrantyFeeByProducer[producer.id] || 0),
        producerAvatarUrl: firstProduct.producerAvatarUrl,
        warrantyConsentAcceptedAt: hasWarrantyPolicies ? now : undefined,
        estimatedDelivery: 'Pendiente de confirmación del productor',
        tracking: {
          orderId,
          producerId: producer.id,
          originName: firstProduct.farmName,
          originLocation: firstProduct.location,
          originCoords,
          destinationCoords:
            deliveryMethodForProducer(producer.id) === 'domicilio'
              ? destCoords
              : originCoords,
          currentCoords: originCoords,
          progressPercent: 0,
          etaMinutes: 0,
          distanceKm: 0,
          driverName: '',
          driverPhone: '',
          vehicleLabel: 'Pendiente de confirmación',
          currentCheckpoint: 'Esperando confirmación del productor',
          updatedAt: now,
        },
        items: producerItems.map(({ product, quantity, subtotal: itemSub }) => ({
          productId: product.id,
          productName: product.name,
          producerName: product.producerName,
          quantity,
          unit: product.unit,
          unitPrice: product.price,
          subtotal: itemSub,
          imageUrl: product.imageUrl,
          illustration: product.illustration,
          warrantyPolicy: product.warrantyPolicy,
          warrantyCustomTerms: product.warrantyCustomTerms,
        })),
      };
    });

    setIsSubmitting(true);
    setFormError(null);
    try {
      await onPlaceOrder(newOrders);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'No se pudo confirmar el pedido. Comprueba tu conexión e inténtalo de nuevo.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-2xl w-full mx-auto">

      {/* Stepper */}
      <div className="flex items-center justify-between px-2">
        {steps.map((s, idx) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <React.Fragment key={s.num}>
              <button
                type="button"
                onClick={() => {
                  if (s.num < step) setStep(s.num);
                }}
                className="flex flex-col items-center gap-1 cursor-pointer"
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-headline font-bold transition-colors tabular-nums ${
                    isCurrent
                      ? 'bg-forest-green text-pure-white shadow-sm'
                      : isDone
                      ? 'bg-light-green text-forest-green'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {isDone ? <Check className="w-4 h-4" /> : s.num}
                </div>
                <span
                  className={`text-xs ${
                    isCurrent
                      ? 'text-forest-green font-semibold'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {s.label}
                </span>
              </button>
              {idx < steps.length - 1 && (
                <div
                  className={`h-0.5 flex-1 mx-2 -mt-4 ${
                    step > s.num ? 'bg-leaf-green' : 'bg-surface-container-high'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {formError && (
        <div className="bg-error-container text-on-error-container px-4 py-3 rounded-xl text-sm font-medium">
          {formError}
        </div>
      )}

      {/* Step 1: Entrega */}
      {step === 1 && (
        <section className="bg-surface-container-lowest p-5 rounded-2xl shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-forest-green" />
            <h2 className="font-headline font-bold text-base text-forest-green">
              Información de Destino
            </h2>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">
              Nombre completo
            </label>
            <div className="flex items-center bg-surface-container-low rounded-xl px-3.5 h-12 gap-2.5">
              <User className="w-4 h-4 text-outline shrink-0" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Tu nombre completo"
                className="bg-transparent w-full outline-none text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">
              Teléfono de contacto
            </label>
            <div className="flex items-center bg-surface-container-low rounded-xl px-3.5 h-12 gap-2.5">
              <Phone className="w-4 h-4 text-outline shrink-0" />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={12}
                pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
                value={formatDominicanPhone(phone)}
                onChange={(e) => setPhone(formatDominicanPhone(e.target.value))}
                placeholder="000-000-0000"
                className="bg-transparent w-full outline-none text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Provincia
              </label>
              <div className="flex items-center bg-surface-container-low rounded-xl px-3.5 h-12 gap-2.5">
                <MapIcon className="w-4 h-4 text-outline shrink-0" />
                <select
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="bg-transparent w-full outline-none text-sm text-on-surface"
                >
                  <option value="">Selecciona una provincia</option>
                  {DR_PROVINCES.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Municipio / Subprovincia
              </label>
              <div className="flex items-center bg-surface-container-low rounded-xl px-3.5 h-12 gap-2.5">
                <Building2 className="w-4 h-4 text-outline shrink-0" />
                <select
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  className="bg-transparent w-full outline-none text-sm text-on-surface"
                  disabled={!province}
                >
                  <option value="">Selecciona un municipio</option>
                  {municipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">
              Dirección exacta {hasHomeDelivery ? '' : '(opcional si retiras en finca)'}
            </label>
            <div className="flex items-center bg-surface-container-low rounded-xl px-3.5 h-12 gap-2.5">
              <Navigation className="w-4 h-4 text-outline shrink-0" />
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle, número, edificio..."
                className="bg-transparent w-full outline-none text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">
              Punto de referencia {hasHomeDelivery ? '' : '(opcional si retiras en finca)'}
            </label>
            <input
              type="text"
              value={referencePoint}
              onChange={(e) => setReferencePoint(e.target.value)}
              placeholder="Ej. Al lado del colmado"
              className="bg-surface-container-low rounded-xl px-3.5 h-12 outline-none text-sm text-on-surface"
            />
          </div>
        </section>
      )}

      {/* Step 2: Método de entrega */}
      {step === 2 && (
        <section className="bg-surface-container-lowest p-5 rounded-2xl shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-forest-green" />
            <h2 className="font-headline font-bold text-base text-forest-green">
              ¿Cómo deseas recibirlo?
            </h2>
          </div>

          {checkoutProducers.map((producer) => {
            const selectedMethod = deliveryMethodForProducer(producer.id);
            const route = routeQuotes[producer.id];
            const cost = deliveryCostByProducer[producer.id] || 0;
            return (
              <div
                key={producer.id}
                className="rounded-2xl border border-outline-variant/30 p-4 flex flex-col gap-3"
              >
                <h3 className="font-headline font-bold text-sm text-on-surface">
                  {producer.farmName}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className={`flex items-start gap-3 p-3.5 rounded-xl border ${
                    producer.hasFreight
                      ? `cursor-pointer ${selectedMethod === 'domicilio' ? 'bg-light-green/30 border-leaf-green' : 'bg-surface-container-low border-transparent'}`
                      : 'cursor-not-allowed border-outline-variant/30 bg-surface-container-low opacity-60'
                  }`}>
                    <input
                      type="radio"
                      name={`delivery_method_${producer.id}`}
                      checked={selectedMethod === 'domicilio'}
                      disabled={!producer.hasFreight}
                      onChange={() => setDeliveryMethodByProducer((current) => ({
                        ...current,
                        [producer.id]: 'domicilio',
                      }))}
                      className="mt-1 accent-forest-green"
                    />
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold text-sm text-on-surface">A domicilio</span>
                      <span className="text-xs text-on-surface-variant">
                        {!producer.hasFreight
                          ? 'No disponible: esta finca no ofrece servicio de flete.'
                          : route?.status === 'ready'
                            ? `Aprox. ${route.distanceKm.toFixed(1)} km · ${formatCurrency(cost)} (RD$${FREIGHT_RATE_PER_KM}/km)`
                            : route?.status === 'error'
                              ? route.message
                              : 'Calculando ruta por carretera…'}
                      </span>
                    </span>
                  </label>
                  <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer ${
                    selectedMethod === 'retiro'
                      ? 'bg-light-green/30 border-leaf-green'
                      : 'bg-surface-container-low border-transparent'
                  }`}>
                    <input
                      type="radio"
                      name={`delivery_method_${producer.id}`}
                      checked={selectedMethod === 'retiro'}
                      onChange={() => setDeliveryMethodByProducer((current) => ({
                        ...current,
                        [producer.id]: 'retiro',
                      }))}
                      className="mt-1 accent-forest-green"
                    />
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold text-sm text-on-surface">Retiro en finca</span>
                      <span className="text-xs text-on-surface-variant">Sin costo de flete.</span>
                    </span>
                  </label>
                </div>
              </div>
            );
          })}

          {hasHomeDelivery && (
            <div className="pt-2 border-t border-surface-container flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">
                Horario preferido de entrega
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeliveryWindow('manana')}
                  className={`h-10 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    deliveryWindow === 'manana'
                      ? 'border-forest-green bg-light-green/45 text-forest-green'
                      : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant'
                  }`}
                >
                  Mañana (8 AM – 12 PM)
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryWindow('tarde')}
                  className={`h-10 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    deliveryWindow === 'tarde'
                      ? 'border-forest-green bg-light-green/45 text-forest-green'
                      : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant'
                  }`}
                >
                  Tarde (2 PM – 6 PM)
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Step 3: Pago */}
      {step === 3 && (
        <section className="bg-surface-container-lowest p-5 rounded-2xl shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-forest-green" />
            <h2 className="font-headline font-bold text-base text-forest-green">
              Selecciona tu pago
            </h2>
          </div>

          {paymentOptions.map(({ value, label, description, icon: Icon }) => (
            <label
              key={value}
              className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer ${
                paymentMethod === value
                  ? 'bg-light-green/30 border-leaf-green'
                  : 'bg-surface-container-low border-transparent'
              }`}
            >
              <input
                type="radio"
                name="payment_method"
                checked={paymentMethod === value}
                  onChange={() => {
                    setPaymentMethod(value);
                    setFormError(null);
                  }}
                className="mt-1 accent-forest-green"
              />
              <Icon className="w-5 h-5 text-forest-green shrink-0" />
              <div className="flex flex-col">
                <span className="font-headline font-bold text-sm text-on-surface">{label}</span>
                <span className="text-xs text-on-surface-variant">{description}</span>
              </div>
            </label>
          ))}
          {paymentMethod === 'transferencia' && (
            <div className="flex flex-col gap-2">
              {transferAccountDetails}
            </div>
          )}
          {!canPayOnDelivery && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
              El pago contra entrega solo está disponible cuando todas las fincas tienen flete propio y elegiste entrega a domicilio.
            </p>
          )}
          {hasWarrantyPolicies && (
            <div className="rounded-xl border border-outline-variant/30 p-4 flex flex-col gap-3">
              <h3 className="font-semibold text-sm text-on-surface">Garantías de las fincas</h3>
              {lineItems.filter(({ product }) => product.warrantyPolicy).map(({ product }) => (
                <p key={product.id} className="text-sm text-on-surface-variant">
                  <span className="font-semibold text-on-surface">{product.name} · {product.farmName}: </span>
                  {getWarrantyPolicyDescription(product.warrantyPolicy, product.warrantyCustomTerms)}
                </p>
              ))}
              <label className="flex items-start gap-3 rounded-xl bg-surface-container-low p-3 text-sm text-on-surface">
                <input
                  type="checkbox"
                  checked={warrantyConsent}
                  onChange={(event) => setWarrantyConsent(event.target.checked)}
                  className="mt-1 h-5 w-5 accent-forest-green"
                />
                <span>
                  He leído y acepto las condiciones de garantía indicadas para estos productos. Los reclamos se revisan con la finca; la app no ejecuta reembolsos automáticos.
                </span>
              </label>
            </div>
          )}
          <p className="text-xs text-on-surface-variant">
            La selección registra tu método preferido en el pedido. La app no captura datos de tarjeta ni ejecuta transferencias o financiamiento automático.
          </p>
        </section>
      )}

      {/* Step 4: Resumen */}
      {step === 4 && (
        <section className="bg-surface-container-lowest p-5 rounded-2xl shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-forest-green" />
            <h2 className="font-headline font-bold text-base text-forest-green">
              Resumen del Pedido
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            {lineItems.map(({ product, quantity, subtotal: itemSub }) => (
              <div
                key={product.id}
                className="flex items-center justify-between py-2.5 px-3 bg-surface-container-low rounded-xl gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
                    <MediaCard
                      imageUrl={product.imageUrl}
                      illustration={product.illustration}
                      alt={product.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-headline font-bold text-on-surface truncate">
                      {product.name} ({quantity} {product.unit})
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">
                      Prod. {product.producerName} · {product.province}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-headline font-bold text-forest-green tabular-nums shrink-0">
                  {formatCurrency(itemSub)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 pt-3 border-t border-surface-container-high text-sm tabular-nums">
            <div className="flex justify-between text-on-surface-variant">
              <span>Subtotal productos</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-on-surface-variant">
              <span>Flete por finca</span>
              <span>{deliveryCost === 0 ? 'Gratis' : formatCurrency(deliveryCost)}</span>
            </div>
            {checkoutProducers.map((producer) => {
              const route = routeQuotes[producer.id];
              return (
                <div key={producer.id} className="flex justify-between gap-3 text-xs text-on-surface-variant">
                  <span className="truncate">
                    {producer.farmName} · {deliveryMethodForProducer(producer.id) === 'domicilio'
                      ? route?.status === 'ready'
                        ? `aprox. ${route.distanceKm.toFixed(1)} km`
                        : 'ruta pendiente'
                      : 'retiro en finca'}
                  </span>
                  <span className="shrink-0">
                    {formatCurrency(deliveryCostByProducer[producer.id] || 0)}
                  </span>
                </div>
              );
            })}
            {warrantyFee > 0 && (
              <div className="flex justify-between text-on-surface-variant">
                <span>Protección seleccionada por la finca</span>
                <span>{formatCurrency(warrantyFee)}</span>
              </div>
            )}
            <p className="text-xs text-on-surface-variant">
              La distancia es una estimación por carretera entre los centros de los municipios. Se crearán pedidos separados por finca.
            </p>
            <div className="flex justify-between text-lg font-headline font-bold text-forest-green pt-1">
              <span>Total a pagar</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>

          <div className="bg-light-green/40 p-3.5 rounded-xl flex items-start gap-2.5 text-xs text-on-surface">
            <Info className="w-4 h-4 text-forest-green shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Entrega y pago seleccionados</p>
              <p className="text-on-surface-variant mt-0.5">
                {fullName} · {municipality}, {province} · {paymentLabels[paymentMethod]}
              </p>
            </div>
            {paymentMethod === 'transferencia' && (
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-on-surface">Datos para transferir</h3>
                {transferAccountDetails}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Responsive Sticky Bottom Action Bar */}
      <div className="sticky bottom-0 -mx-3.5 sm:mx-0 sm:rounded-2xl bg-surface/95 backdrop-blur-md p-4 pb-safe border-t sm:border border-outline-variant/30 flex items-center justify-between gap-3 z-30">
        <button
          type="button"
          onClick={() => (step === 1 ? onBackToCart() : setStep((s) => (s - 1) as 1 | 2 | 3))}
          className="px-4 py-3 rounded-xl bg-surface-container text-on-surface font-headline text-sm font-semibold flex items-center gap-1.5 hover:bg-surface-container-high transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{step === 1 ? 'Carrito' : 'Atrás'}</span>
        </button>

        <button
          type="button"
          onClick={handleNext}
          disabled={isSubmitting}
          className={`flex-1 py-3 px-5 rounded-xl text-pure-white font-headline text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
            step === 4
              ? 'bg-warm-orange hover:opacity-95'
              : 'bg-forest-green hover:bg-primary'
          }`}
        >
          <span>{nextButtonLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
