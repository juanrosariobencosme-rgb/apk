import {
  ChatThread,
  Claim,
  Driver,
  Order,
  Product,
  ProducerTransferAccount,
  UserSession,
} from '../types';

export const DEMO_BUYER_EMAIL = 'comprador@mano.test';
export const DEMO_BUYER_PASSWORD = 'Comprador-Local-2026!';
export const DEMO_PRODUCER_EMAIL = 'productor@mano.test';
export const DEMO_PRODUCER_PASSWORD = 'Productor-Local-2026!';
export const DEMO_PRODUCER_ID = `producer:${DEMO_PRODUCER_EMAIL}`;
export const DEMO_FIXTURE_VERSION = 3;

export const DEMO_DRIVERS: Driver[] = [
  {
    id: 'demo-driver-carlos',
    name: 'Carlos Méndez',
    phone: '8095550301',
    cedula: '000-0000001-1',
    relationship: 'producer',
    vehicle: 'Camioneta de la finca',
  },
  {
    id: 'demo-driver-rosa',
    name: 'Rosa Núñez',
    phone: '8095550302',
    cedula: '000-0000002-2',
    relationship: 'third_party',
    vehicle: 'Flete externo',
  },
];

export const DEMO_TRANSFER_ACCOUNT: ProducerTransferAccount = {
  bankName: 'Banco de demostración',
  accountType: 'ahorro',
  accountHolder: 'Finca La Esperanza (DEMO)',
  accountNumber: '0000000000',
};

export const DEMO_BUYER_SESSION: UserSession = {
  isAuthenticated: false,
  role: 'buyer',
  name: 'Comprador de prueba',
  email: DEMO_BUYER_EMAIL,
  phone: '8095550202',
  location: 'Santiago de los Caballeros, Santiago',
};

export const DEMO_PRODUCER_SESSION: UserSession = {
  isAuthenticated: false,
  role: 'producer',
  name: 'Productor de prueba',
  email: DEMO_PRODUCER_EMAIL,
  phone: '8095550201',
  location: 'Licey al Medio, Santiago',
  farmName: 'Finca La Esperanza',
  hasFreight: true,
  usesThirdPartyFreight: false,
  freightNote: 'Entrega de demostración en Santiago.',
  drivers: DEMO_DRIVERS,
  transferAccount: DEMO_TRANSFER_ACCOUNT,
};

const demoReview = {
  id: 'sample-review-1',
  author: 'Comprador de prueba',
  dateLabel: 'Muestra',
  rating: 5,
  comment: 'Producto fresco y entrega coordinada.',
};

const demoPublicDrivers: NonNullable<Product['producerDrivers']> =
  DEMO_DRIVERS.map(({ id, name, phone, relationship }) => ({
    id,
    name,
    phone,
    relationship,
  }));

export const DEMO_PRODUCTS: Product[] = [
  {
    id: 'sample-yuca-santiago',
    name: 'Yuca fresca',
    varietyNote: 'Yuca blanca',
    category: 'Tubérculos',
    price: 65,
    unit: 'libra',
    stock: 92,
    maxStock: 100,
    producerId: DEMO_PRODUCER_ID,
    producerName: 'Productor de prueba',
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerDrivers: demoPublicDrivers,
    producerHasFreight: true,
    producerHasOwnFreight: true,
    producerFreightNote: DEMO_PRODUCER_SESSION.freightNote,
    farmName: 'Finca La Esperanza',
    location: 'Licey al Medio, Santiago',
    province: 'Santiago',
    rating: 4.8,
    reviewCount: 12,
    organic: true,
    featured: true,
    tagLabel: 'Producto de muestra',
    description: 'Yuca fresca de demostración, cosechada en Licey al Medio.',
    illustration: 'yuca',
    availability: 'inmediata',
    publishedAgo: 'Muestra',
    reviews: [demoReview],
  },
  {
    id: 'sample-platano-santiago',
    name: 'Plátano verde',
    varietyNote: 'Plátano criollo',
    category: 'Frutas',
    price: 30,
    unit: 'unidad',
    stock: 75,
    maxStock: 100,
    producerId: DEMO_PRODUCER_ID,
    producerName: 'Productor de prueba',
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerDrivers: demoPublicDrivers,
    producerHasFreight: true,
    producerHasOwnFreight: true,
    producerFreightNote: DEMO_PRODUCER_SESSION.freightNote,
    farmName: 'Finca La Esperanza',
    location: 'Licey al Medio, Santiago',
    province: 'Santiago',
    rating: 4.7,
    reviewCount: 8,
    organic: false,
    tagLabel: 'Producto de muestra',
    description: 'Plátano criollo seleccionado para la demostración.',
    illustration: 'plantains',
    availability: 'inmediata',
    publishedAgo: 'Muestra',
    reviews: [],
  },
  {
    id: 'sample-tomate-santiago',
    name: 'Tomate de ensalada',
    varietyNote: 'Tomate de campo',
    category: 'Vegetales',
    price: 85,
    unit: 'libra',
    stock: 42,
    maxStock: 50,
    producerId: DEMO_PRODUCER_ID,
    producerName: 'Productor de prueba',
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerDrivers: demoPublicDrivers,
    producerHasFreight: true,
    producerHasOwnFreight: true,
    producerFreightNote: DEMO_PRODUCER_SESSION.freightNote,
    farmName: 'Finca La Esperanza',
    location: 'Licey al Medio, Santiago',
    province: 'Santiago',
    rating: 4.9,
    reviewCount: 16,
    organic: true,
    tagLabel: 'Producto de muestra',
    description: 'Tomates de campo para mostrar el catálogo de la finca.',
    illustration: 'tomatoes',
    availability: 'inmediata',
    publishedAgo: 'Muestra',
    reviews: [],
  },
  {
    id: 'sample-aguacate-santiago',
    name: 'Aguacate criollo',
    varietyNote: 'Aguacate de temporada',
    category: 'Frutas',
    price: 45,
    unit: 'unidad',
    stock: 60,
    maxStock: 70,
    producerId: DEMO_PRODUCER_ID,
    producerName: 'Productor de prueba',
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerDrivers: demoPublicDrivers,
    producerHasFreight: true,
    producerHasOwnFreight: true,
    producerFreightNote: DEMO_PRODUCER_SESSION.freightNote,
    farmName: 'Finca La Esperanza',
    location: 'Licey al Medio, Santiago',
    province: 'Santiago',
    rating: 4.6,
    reviewCount: 5,
    organic: false,
    tagLabel: 'Producto de muestra',
    description: 'Aguacates incluidos como datos ficticios de demostración.',
    illustration: 'avocados',
    availability: 'programada',
    publishedAgo: 'Muestra',
    reviews: [],
  },
  {
    id: 'sample-huevos-santiago',
    name: 'Huevos de campo',
    varietyNote: 'Cartón de 30 unidades',
    category: 'Huevos',
    price: 250,
    unit: 'cartón',
    stock: 0,
    maxStock: 20,
    producerId: DEMO_PRODUCER_ID,
    producerName: 'Productor de prueba',
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerDrivers: demoPublicDrivers,
    producerHasFreight: true,
    producerHasOwnFreight: true,
    producerFreightNote: DEMO_PRODUCER_SESSION.freightNote,
    farmName: 'Finca La Esperanza',
    location: 'Licey al Medio, Santiago',
    province: 'Santiago',
    rating: 4.5,
    reviewCount: 3,
    organic: true,
    paused: false,
    tagLabel: 'Agotado · Muestra',
    description: 'Producto agotado para mostrar el estado de inventario.',
    illustration: 'eggs',
    availability: 'inmediata',
    publishedAgo: 'Muestra',
    reviews: [],
  },
  {
    id: 'sample-mango-oferta-santiago',
    name: 'Mangos de temporada',
    varietyNote: 'Mango criollo',
    category: 'Frutas',
    price: 68,
    originalPrice: 80,
    discountPercent: 15,
    unit: 'libra',
    stock: 35,
    maxStock: 40,
    producerId: DEMO_PRODUCER_ID,
    producerName: 'Productor de prueba',
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerDrivers: demoPublicDrivers,
    producerHasFreight: true,
    producerHasOwnFreight: true,
    producerFreightNote: DEMO_PRODUCER_SESSION.freightNote,
    farmName: 'Finca La Esperanza',
    location: 'Licey al Medio, Santiago',
    province: 'Santiago',
    rating: 4.8,
    reviewCount: 6,
    organic: true,
    tagLabel: 'Oferta de muestra',
    description: 'Mangos frescos de temporada con descuento de demostración.',
    illustration: 'mango',
    availability: 'inmediata',
    publishedAgo: 'Muestra',
    reviews: [],
  },
];

const orderCreatedAt = new Date().toISOString();
const sampleCoordinates = {
  origin: { lat: 19.4517, lng: -70.697 },
  destination: { lat: 19.45, lng: -70.68 },
};

function sampleTracking(
  driverIndex: number | null,
  progressPercent: number,
  currentCheckpoint: string
): NonNullable<Order['tracking']> {
  const driver = driverIndex === null ? undefined : DEMO_DRIVERS[driverIndex];
  return {
    orderId: '',
    producerId: DEMO_PRODUCER_ID,
    originName: 'Finca La Esperanza',
    originLocation: 'Licey al Medio, Santiago',
    originCoords: sampleCoordinates.origin,
    destinationCoords: sampleCoordinates.destination,
    currentCoords: sampleCoordinates.origin,
    progressPercent,
    etaMinutes: progressPercent === 100 ? 0 : 35,
    distanceKm: progressPercent === 100 ? 0 : 6.5,
    driverName: driver?.name || '',
    driverPhone: driver?.phone || '',
    driverRelationship: driver?.relationship,
    vehicleLabel: driver?.vehicle || '',
    currentCheckpoint,
    updatedAt: orderCreatedAt,
  };
}

function sampleOrder(
  id: string,
  status: Order['status'],
  product: Product,
  quantity: number,
  deliveryCost: number,
  driverIndex: number | null,
  checkpoint: string,
  estimatedDelivery: string
): Order {
  const itemSubtotal = product.price * quantity;
  const tracking = sampleTracking(
    driverIndex,
    status === 'nuevo' ? 0 : status === 'preparacion' ? 35 : 100,
    checkpoint
  );
  tracking.orderId = id;

  const item = {
    productId: product.id,
    productName: product.name,
    producerName: product.producerName,
    quantity,
    unit: product.unit,
    unitPrice: product.price,
    subtotal: itemSubtotal,
    illustration: product.illustration,
  };

  return {
    id,
    createdAt: orderCreatedAt,
    createdAtLabel: 'Hoy · Pedido de muestra',
    status,
    producerId: DEMO_PRODUCER_ID,
    buyerName: DEMO_BUYER_SESSION.name,
    buyerEmail: DEMO_BUYER_EMAIL,
    buyerInitials: 'CP',
    buyerPhone: DEMO_BUYER_SESSION.phone,
    buyerAddress: 'Calle de demostración, Santiago',
    province: 'Santiago',
    municipality: 'Santiago de los Caballeros',
    referencePoint: 'Datos ficticios para demostración',
    deliveryMethod: 'domicilio',
    paymentMethod: 'contra_entrega',
    deliveryCost,
    deliveryDistanceKm: 6.5,
    freightRatePerKm: 30,
    subtotal: itemSubtotal,
    total: itemSubtotal + deliveryCost,
    estimatedDelivery,
    items: [item],
    tracking,
  };
}

export const DEMO_ORDERS: Order[] = [
  sampleOrder(
    'SAMPLE-MM-1001',
    'nuevo',
    DEMO_PRODUCTS[0],
    5,
    200,
    null,
    'Pedido en espera de un conductor disponible',
    'Hoy, entre 10:00 a. m. y 12:00 p. m.'
  ),
  sampleOrder(
    'SAMPLE-MM-1002',
    'preparacion',
    DEMO_PRODUCTS[1],
    20,
    250,
    0,
    'Preparando cosecha fresca en finca',
    'En preparación'
  ),
  sampleOrder(
    'SAMPLE-MM-1003',
    'completado',
    DEMO_PRODUCTS[2],
    5,
    200,
    1,
    'Entregado en destino',
    'Pedido entregado'
  ),
];

const sampleThreadId = 'sample-chat-comprador-productor';

export const DEMO_THREADS: ChatThread[] = [
  {
    id: sampleThreadId,
    producerId: DEMO_PRODUCER_ID,
    producerName: DEMO_PRODUCER_SESSION.name,
    farmName: DEMO_PRODUCER_SESSION.farmName || DEMO_PRODUCER_SESSION.name,
    producerPhone: DEMO_PRODUCER_SESSION.phone,
    producerProvince: 'Santiago',
    producerInitials: 'PP',
    buyerName: DEMO_BUYER_SESSION.name,
    buyerEmail: DEMO_BUYER_EMAIL,
    buyerLocation: DEMO_BUYER_SESSION.location,
    productId: DEMO_PRODUCTS[0].id,
    productName: DEMO_PRODUCTS[0].name,
    orderId: DEMO_ORDERS[0].id,
    unreadCount: 1,
    unreadForBuyer: 1,
    unreadForProducer: 0,
    messages: [
      {
        id: 'sample-message-1',
        threadId: sampleThreadId,
        senderRole: 'buyer',
        senderName: DEMO_BUYER_SESSION.name,
        text: 'Hola, ¿puedo recibir la yuca esta mañana?',
        timestamp: '9:15 a. m.',
      },
      {
        id: 'sample-message-2',
        threadId: sampleThreadId,
        senderRole: 'producer',
        senderName: DEMO_PRODUCER_SESSION.name,
        text: '¡Claro! El pedido está en preparación.',
        timestamp: '9:20 a. m.',
      },
    ],
  },
];

export const DEMO_CLAIMS: Claim[] = [
  {
    id: 'SAMPLE-CLAIM-1001',
    orderId: DEMO_ORDERS[2].id,
    producerId: DEMO_PRODUCER_ID,
    buyerEmail: DEMO_BUYER_EMAIL,
    buyerName: DEMO_BUYER_SESSION.name,
    authorName: DEMO_BUYER_SESSION.name,
    subject: 'Revisión de producto de muestra',
    description: 'Reclamación ficticia para mostrar el flujo de soporte.',
    evidence: [],
    status: 'pendiente',
    createdAt: 'Hoy · Muestra',
  },
];
